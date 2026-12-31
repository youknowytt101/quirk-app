/**
 * 【本版新增】聊天状态（参考版没有聊天；docs/CHAT_PLAN.md C6）：会话列表、各会话消息、底栏未读角标，和实时事件的合并。
 * 数据都经 repositories.chat（GraphQL + /chat/stream）。页面只读这里的状态、调这里的动作。
 *
 * - 实时：startChatSync() 订阅（主栈挂载时调，登出时 stopChatSync() 清空）。每次连上（connection open）都重拉会话列表、角标、当前会话第一页，
 *   因为服务端断线补漏只补一个会话；撤回 / 已读这类没有 seq 的也只能靠重拉。断着的时候当前会话每 5 秒轮询；另外每 5 分钟静默重拉列表兜底
 *   （Redis 断线时跨进程事件会丢，客户端不知道）。
 * - 发送：乐观消息（id `local:<clientId>`，status sending）先进列表；成功按 clientId 换成服务端消息；失败标 failed，可 retry。
 *   同一个 clientId 重发服务端返回原消息，不会存两条。
 * - 去重：同一条消息可能先由发送结果、后由实时事件到（或反过来），按 id / clientId 合并。
 * - 正在输入（11-23 定要，在线状态不做）：notifyTyping 节流发送；收到的 6 秒过期，对方消息到了立刻清。
 * - C9：发送带引用 / 提及（SendExtras）、编辑、表情回应（乐观切换，失败回滚）、转发、跳到某条消息（ensureMessageLoaded 往前翻页找）。
 *   回应 / 编辑的实时事件都是 message.updated，整条替换。
 * - 进不去的会话（closedConversations）：只认服务端单查会话报 NOT_FOUND（拉黑 / 被踢 / 退群）。不在会话列表里不算数——列表不含没发过消息的私信、
 *   删过的聊天和第一页以后的会话（2026-12-24 用这个判断，新开的空私信被误报成拉黑）。
 * - generation：登出 / 换号时加一，在路上的结果属于上一个账号，丢弃。
 */
import { currentAppActivity, onAppActivityChange } from '@quirk/core/appState';

import { repositories } from '..';
import {
  CHAT_JUMP_MAX_PAGES,
  CHAT_TYPING_THROTTLE_MS,
  CHAT_TYPING_TTL_MS,
  ChatError,
  type ChatConversation,
  type ChatMessage,
  type ChatRealtimeEvent,
  type ChatReplyRef,
  type ChatRole,
} from '../models/chat';
import { createStore } from '@quirk/core/createStore';
import { refreshCredits } from '../queries/creditQueries';
import { useSessionStore } from './session';

const POLL_WHEN_DISCONNECTED_MS = 5_000;
const SAFETY_REFRESH_MS = 5 * 60_000;

export type ChatThreadState = {
  /** 新到旧（index 0 是最新），乐观消息在最前 */
  items: ChatMessage[];
  nextCursor: string | null;
  loaded: boolean;
  loadingOlder: boolean;
  error: boolean;
};

type ChatState = {
  conversations: ChatConversation[];
  conversationsCursor: string | null;
  conversationsLoaded: boolean;
  conversationsError: boolean;
  threads: Record<string, ChatThreadState>;
  unreadTotal: number;
  connected: boolean;
  /** 正开着的聊天页（它的新消息不加未读，并自动标已读） */
  activeConversationId: string | null;
  /** 拉黑变动（userId 是对方 → 现在是否拉黑），开着的私信页据此关输入 */
  blockedPeers: Record<string, boolean>;
  /** 服务端明确说进不去的会话（拉黑 / 被踢 / 退群），开着的聊天页据此关输入 */
  closedConversations: Record<string, true>;
  /** 正在输入：会话 id → 用户 id → 过期时间（ms）。收到对方的消息就清掉 */
  typing: Record<string, Record<string, number>>;
  generation: number;
};

const EMPTY_THREAD: ChatThreadState = { items: [], nextCursor: null, loaded: false, loadingOlder: false, error: false };

export const useChatStore = createStore<ChatState>(() => ({
  conversations: [],
  conversationsCursor: null,
  conversationsLoaded: false,
  conversationsError: false,
  threads: {},
  unreadTotal: 0,
  connected: false,
  activeConversationId: null,
  blockedPeers: {},
  closedConversations: {},
  typing: {},
  generation: 0,
}));

const get = () => useChatStore.getState();
const set = useChatStore.setState;
const myId = () => useSessionStore.getState().user?.id ?? null;

/** 前端生成的消息 id（只用于去重和乐观显示，不需要密码学强度） */
export function newClientId(): string {
  const hex = () =>
    Math.floor(Math.random() * 0x10000)
      .toString(16)
      .padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${((Math.random() * 4) | 8).toString(16)}${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

/** 当前账号还是发请求时那个：不是就丢弃结果 */
function guard<T>(run: () => Promise<T>, apply: (value: T) => void, onError?: (e: unknown) => void) {
  const generation = get().generation;
  run().then(
    (v) => {
      if (get().generation === generation) apply(v);
    },
    (e) => {
      if (get().generation === generation) onError?.(e);
    },
  );
}

const sortByActivity = (list: ChatConversation[]) => [...list].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

function withoutClosed(closed: Record<string, true>, ids: string[]): Record<string, true> {
  if (!ids.some((id) => closed[id])) return closed;
  return Object.fromEntries(Object.entries(closed).filter(([id]) => !ids.includes(id)));
}

function upsertConversation(conv: ChatConversation) {
  set((s) => ({
    conversations: sortByActivity([conv, ...s.conversations.filter((c) => c.id !== conv.id)]),
    closedConversations: withoutClosed(s.closedConversations, [conv.id]),
  }));
}

/** 进不去了：从列表拿掉，开着的聊天页关输入 */
function closeConversation(id: string) {
  set((s) => ({ conversations: s.conversations.filter((c) => c.id !== id), closedConversations: { ...s.closedConversations, [id]: true } }));
}

const isNotFound = (e: unknown) => e instanceof ChatError && e.code === 'NOT_FOUND';

function patchConversation(id: string, patch: (c: ChatConversation) => ChatConversation) {
  set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? patch(c) : c)) }));
}

function patchThread(id: string, patch: (t: ChatThreadState) => Partial<ChatThreadState>) {
  set((s) => {
    const t = s.threads[id] ?? EMPTY_THREAD;
    return { threads: { ...s.threads, [id]: { ...t, ...patch(t) } } };
  });
}

/** 把服务端消息并进列表：同 id 或同 clientId（乐观消息）的替换，没有的按 seq 插入 */
function mergeMessages(items: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  let out = items;
  for (const m of incoming) {
    const i = out.findIndex((x) => x.id === m.id || (m.clientId != null && x.clientId === m.clientId));
    if (i >= 0) {
      out = [...out.slice(0, i), m, ...out.slice(i + 1)];
    } else {
      out = [...out, m];
    }
  }
  // 乐观消息（seq 0）在最前，其余按 seq 新到旧
  return [...out].sort((a, b) => (a.seq === 0 ? -1 : b.seq === 0 ? 1 : b.seq - a.seq));
}

// ---- 会话列表 / 角标 ----

export function refreshConversations() {
  guard(
    () => repositories.chat.getConversations(null),
    (page) => {
      const active = get().activeConversationId;
      const activeMissing = active != null && !page.items.some((c) => c.id === active);
      set((s) => ({
        // 正开着的会话不在这一页：先留着，下面单独问服务端还进不进得去
        conversations: activeMissing ? sortByActivity([...page.items, ...s.conversations.filter((c) => c.id === active)]) : page.items,
        conversationsCursor: page.nextCursor,
        conversationsLoaded: true,
        conversationsError: false,
        closedConversations: withoutClosed(
          s.closedConversations,
          page.items.map((c) => c.id),
        ),
      }));
      if (activeMissing) refreshConversation(active);
    },
    () => set({ conversationsLoaded: true, conversationsError: true }),
  );
}

export function loadMoreConversations() {
  const cursor = get().conversationsCursor;
  if (!cursor) return;
  set({ conversationsCursor: null });
  guard(
    () => repositories.chat.getConversations(cursor),
    (page) =>
      set((s) => ({
        conversations: sortByActivity([...s.conversations, ...page.items.filter((c) => !s.conversations.some((x) => x.id === c.id))]),
        conversationsCursor: page.nextCursor,
      })),
    () => set({ conversationsCursor: cursor }),
  );
}

export function refreshUnreadTotal() {
  guard(
    () => repositories.chat.getUnreadTotal(),
    (n) => set({ unreadTotal: n }),
  );
}

function refreshConversation(id: string) {
  guard(
    () => repositories.chat.getConversation(id),
    upsertConversation,
    // 被踢 / 退群 / 拉黑
    (e) => {
      if (isNotFound(e)) closeConversation(id);
    },
  );
}

// ---- 消息 ----

export function loadThread(conversationId: string) {
  guard(
    () => Promise.all([repositories.chat.getMessages(conversationId, null), repositories.chat.getConversation(conversationId)]),
    ([page, conv]) => {
      patchThread(conversationId, (t) => ({
        // 保留还没发出去的乐观消息
        items: mergeMessages(
          t.items.filter((m) => m.status !== 'sent'),
          page.items,
        ),
        nextCursor: page.nextCursor,
        loaded: true,
        error: false,
      }));
      upsertConversation(conv);
    },
    (e) => {
      patchThread(conversationId, () => ({ loaded: true, error: true }));
      if (isNotFound(e)) closeConversation(conversationId);
    },
  );
}

export function loadOlderMessages(conversationId: string) {
  const t = get().threads[conversationId];
  if (!t?.nextCursor || t.loadingOlder) return;
  const cursor = t.nextCursor;
  patchThread(conversationId, () => ({ loadingOlder: true }));
  guard(
    () => repositories.chat.getMessages(conversationId, cursor),
    (page) => patchThread(conversationId, (x) => ({ items: mergeMessages(x.items, page.items), nextCursor: page.nextCursor, loadingOlder: false })),
    () => patchThread(conversationId, () => ({ loadingOlder: false })),
  );
}

function applyMessageToConversation(message: ChatMessage, countUnread: boolean) {
  const conv = get().conversations.find((c) => c.id === message.conversationId);
  if (!conv) {
    // 列表里还没有这个会话（对方新开的私信 / 刚把我拉进群）：拉会话，未读总数也要重拉，不然底栏角标漏掉第一条（11-23 双机回归发现）
    refreshConversation(message.conversationId);
    if (countUnread) refreshUnreadTotal();
    return;
  }
  patchConversation(message.conversationId, (c) => ({
    ...c,
    lastSeq: Math.max(c.lastSeq, message.seq),
    lastMessage: !c.lastMessage || message.seq >= c.lastMessage.seq ? message : c.lastMessage,
    lastActivityAt: message.createdAt > c.lastActivityAt ? message.createdAt : c.lastActivityAt,
    unreadCount: countUnread ? c.unreadCount + 1 : c.unreadCount,
  }));
  set((s) => ({ conversations: sortByActivity(s.conversations), unreadTotal: countUnread ? s.unreadTotal + 1 : s.unreadTotal }));
}

/** 发送时的附加项（C9）：引用哪条、提及谁 */
export type SendExtras = { replyTo?: ChatMessage | null; mentionUserIds?: string[] };

/** 本地消息 → 引用摘要（乐观显示用，服务端结果到了会替换） */
function localReplyRef(m: ChatMessage): ChatReplyRef {
  return {
    id: m.id,
    senderId: m.senderId,
    excerpt: m.body,
    isImage: m.body === '' && (m.image != null || m.localImageUri != null),
    isTransfer: m.transfer != null,
    deleted: m.deletedAt != null,
  };
}

/** 发消息（乐观显示）。失败的消息留在列表里 status failed，调 retryMessage 重发（引用 / 提及也记在消息上，重发照带） */
export function sendMessage(conversationId: string, body: string, imageUri: string | null = null, clientId = newClientId(), extras: SendExtras = {}) {
  const me = myId();
  if (!me) return;
  const replyTo = extras.replyTo && extras.replyTo.status === 'sent' ? extras.replyTo : null;
  const mentionUserIds = [...new Set(extras.mentionUserIds ?? [])];
  const optimistic: ChatMessage = {
    id: `local:${clientId}`,
    conversationId,
    seq: 0,
    senderId: me,
    sender: null,
    body: body.trim(),
    image: null,
    clientId,
    createdAt: new Date().toISOString(),
    deletedAt: null,
    editedAt: null,
    replyTo: replyTo ? localReplyRef(replyTo) : null,
    reactions: [],
    mentionUserIds,
    forwarded: false,
    transfer: null,
    status: 'sending',
    localImageUri: imageUri ?? undefined,
  };
  patchThread(conversationId, (t) => ({ items: mergeMessages(t.items, [optimistic]) }));
  guard(
    () => repositories.chat.sendMessage({ conversationId, body, clientId, imageUri, replyToMessageId: replyTo?.id ?? null, mentionUserIds }),
    (message) => {
      patchThread(conversationId, (t) => ({ items: mergeMessages(t.items, [message]) }));
      applyMessageToConversation(message, false);
    },
    () =>
      patchThread(conversationId, (t) => ({ items: t.items.map((m) => (m.clientId === clientId && m.status === 'sending' ? { ...m, status: 'failed' } : m)) })),
  );
}

/** 私信里转积分：不做乐观显示，成了才进列表；失败抛给弹层报错 */
export async function sendTransfer(conversationId: string, amount: number, clientId: string) {
  const { generation } = get();
  const message = await repositories.chat.sendTransfer(conversationId, amount, clientId);
  if (get().generation !== generation) return;
  patchThread(conversationId, (t) => ({ items: mergeMessages(t.items, [message]) }));
  applyMessageToConversation(message, false);
  void refreshCredits();
}

export function retryMessage(conversationId: string, clientId: string) {
  const m = get().threads[conversationId]?.items.find((x) => x.clientId === clientId && x.status === 'failed');
  if (!m) return;
  const replyTo = m.replyTo ? (get().threads[conversationId]?.items.find((x) => x.id === m.replyTo!.id) ?? null) : null;
  sendMessage(conversationId, m.body, m.localImageUri ?? null, clientId, { replyTo, mentionUserIds: m.mentionUserIds });
}

/** 写回一条服务端消息（编辑 / 回应 / 撤回的结果），会话列表的最后一条也跟着换 */
function putMessage(message: ChatMessage) {
  patchThread(message.conversationId, (t) => ({ items: mergeMessages(t.items, [message]) }));
  patchConversation(message.conversationId, (c) => (c.lastMessage?.id === message.id ? { ...c, lastMessage: message } : c));
}

/** 编辑自己的文字消息（C9）：失败抛 ChatError 给页面出文案 */
export async function editMessage(message: ChatMessage, body: string, mentionUserIds?: string[]) {
  putMessage(await repositories.chat.editMessage(message.id, body, mentionUserIds ?? null));
}

/** 点表情：自己点过就撤，没点过就加（乐观改，失败回滚） */
export function toggleReaction(message: ChatMessage, emoji: string) {
  const me = myId();
  if (!me || message.status !== 'sent' || message.deletedAt) return;
  const on = !message.reactions.some((r) => r.emoji === emoji && r.userIds.includes(me));
  const base = message.reactions.some((r) => r.emoji === emoji) ? message.reactions : [...message.reactions, { emoji, count: 0, userIds: [] }];
  const reactions = base
    .map((r) => {
      if (r.emoji !== emoji) return r;
      const userIds = on ? [...r.userIds, me] : r.userIds.filter((u) => u !== me);
      return { ...r, userIds, count: userIds.length };
    })
    .filter((r) => r.count > 0);
  putMessage({ ...message, reactions });
  guard(
    () => repositories.chat.setReaction(message.id, emoji, on),
    putMessage,
    () => putMessage(message),
  );
}

/** 转发一条到别的会话（C9）：成功把新消息并进目标会话；失败抛给页面 */
export async function forwardMessage(message: ChatMessage, toConversationId: string) {
  const sent = await repositories.chat.forwardMessage(message.id, toConversationId);
  if (get().threads[toConversationId]) patchThread(toConversationId, (t) => ({ items: mergeMessages(t.items, [sent]) }));
  applyMessageToConversation(sent, false);
  return sent;
}

/**
 * 跳到某条消息（引用 / 搜索结果）：已加载就直接返回 true；没加载就往前翻页找，最多翻 CHAT_JUMP_MAX_PAGES 页。
 * 找到返回 true（页面再滚过去高亮），找不到 false。
 */
export async function ensureMessageLoaded(conversationId: string, messageId: string): Promise<boolean> {
  const generation = get().generation;
  const has = () => get().threads[conversationId]?.items.some((m) => m.id === messageId) ?? false;
  if (has()) return true;
  for (let i = 0; i < CHAT_JUMP_MAX_PAGES; i++) {
    const t = get().threads[conversationId];
    if (!t?.loaded || !t.nextCursor) return false;
    const page = await repositories.chat.getMessages(conversationId, t.nextCursor);
    if (get().generation !== generation) return false;
    patchThread(conversationId, (x) => ({ items: mergeMessages(x.items, page.items), nextCursor: page.nextCursor }));
    if (has()) return true;
  }
  return false;
}

/** 丢掉一条发送失败的消息 */
export function discardFailedMessage(conversationId: string, clientId: string) {
  patchThread(conversationId, (t) => ({ items: t.items.filter((m) => !(m.clientId === clientId && m.status === 'failed')) }));
}

export function retractMessage(_conversationId: string, messageId: string) {
  return repositories.chat.retractMessage(messageId).then(putMessage);
}

/**
 * 标已读到当前会话里最新一条服务端消息（不是自己的未读才发请求）。
 * 会话列表左滑「已读」时线程可能还没加载，用会话的最后一条（2026-12-07）
 */
export function markConversationRead(conversationId: string) {
  const conv = get().conversations.find((c) => c.id === conversationId);
  const latest = get().threads[conversationId]?.items.find((m) => m.status === 'sent') ?? conv?.lastMessage ?? undefined;
  if (!latest) return;
  const me = myId();
  const mine = conv?.participants.find((p) => p.userId === me);
  if (conv && conv.unreadCount === 0 && mine && mine.lastReadSeq >= latest.seq) return;
  const before = conv?.unreadCount ?? 0;
  if (conv) {
    patchConversation(conversationId, (c) => ({ ...c, unreadCount: 0 }));
    set((s) => ({ unreadTotal: Math.max(0, s.unreadTotal - before) }));
  }
  guard(
    () => repositories.chat.markRead(conversationId, latest.id),
    (updated) => {
      upsertConversation(updated);
      refreshUnreadTotal();
    },
  );
}

export function setActiveConversation(conversationId: string | null) {
  set({ activeConversationId: conversationId });
}

// ---- 正在输入 ----

function clearTyping(conversationId: string, userId: string) {
  const current = get().typing[conversationId];
  if (!current?.[userId]) return;
  const { [userId]: _gone, ...rest } = current;
  set((s) => ({ typing: { ...s.typing, [conversationId]: rest } }));
}

const lastTypingSentAt: Record<string, number> = {};

/** 输入框内容变化时调：每个会话最多每 CHAT_TYPING_THROTTLE_MS 发一次（失败不管） */
export function notifyTyping(conversationId: string) {
  const now = Date.now();
  if (now - (lastTypingSentAt[conversationId] ?? 0) < CHAT_TYPING_THROTTLE_MS) return;
  lastTypingSentAt[conversationId] = now;
  repositories.chat.sendTyping(conversationId).catch(() => undefined);
}

/** 这个会话里正在输入的人（不含自己、已过期的不算） */
export function typingUserIds(state: { typing: Record<string, Record<string, number>> }, conversationId: string): string[] {
  const now = Date.now();
  return Object.entries(state.typing[conversationId] ?? {})
    .filter(([, until]) => until > now)
    .map(([id]) => id);
}

// ---- 实时 ----

function onEvent(event: ChatRealtimeEvent) {
  const s = get();
  switch (event.type) {
    case 'connection':
      set({ connected: event.state === 'open' });
      if (event.state === 'open') {
        refreshConversations();
        refreshUnreadTotal();
        if (s.activeConversationId) loadThread(s.activeConversationId);
      }
      return;
    case 'message.created': {
      const m = event.message;
      clearTyping(m.conversationId, m.senderId);
      const mine = m.senderId === myId();
      const viewing = s.activeConversationId === m.conversationId && currentAppActivity() === 'active';
      if (s.threads[m.conversationId]) patchThread(m.conversationId, (t) => ({ items: mergeMessages(t.items, [m]) }));
      // 自己发的（别的设备，或本机发送结果之前先到的）不算未读；正开着的会话直接标已读
      applyMessageToConversation(m, !mine && !viewing);
      if (viewing && !mine) markConversationRead(m.conversationId);
      // 收到别人转的积分：余额跟着变
      if (m.transfer && !mine) void refreshCredits();
      return;
    }
    case 'message.updated':
    case 'message.deleted': {
      const m = event.message;
      if (s.threads[m.conversationId]) patchThread(m.conversationId, (t) => ({ items: mergeMessages(t.items, [m]) }));
      patchConversation(m.conversationId, (c) => (c.lastMessage?.id === m.id ? { ...c, lastMessage: m } : c));
      return;
    }
    case 'conversation.changed':
      refreshConversation(event.conversationId);
      return;
    case 'chat.read':
      patchConversation(event.conversationId, (c) => ({
        ...c,
        participants: c.participants.map((p) => (p.userId === event.userId ? { ...p, lastReadSeq: Math.max(p.lastReadSeq, event.lastReadSeq) } : p)),
      }));
      return;
    case 'chat.typing': {
      if (event.userId === myId()) return;
      set((x) => ({
        typing: { ...x.typing, [event.conversationId]: { ...x.typing[event.conversationId], [event.userId]: Date.now() + CHAT_TYPING_TTL_MS } },
      }));
      // 到期自己清（订阅方据此重渲染）
      setTimeout(() => {
        const until = get().typing[event.conversationId]?.[event.userId];
        if (until != null && until <= Date.now()) clearTyping(event.conversationId, event.userId);
      }, CHAT_TYPING_TTL_MS + 50);
      return;
    }
    case 'chat.blocked':
      set((x) => ({ blockedPeers: { ...x.blockedPeers, [event.userId]: event.blocked } }));
      refreshConversations();
      refreshUnreadTotal();
      return;
  }
}

let unsubscribe: (() => void) | null = null;
let stopAppActivity: (() => void) | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let safetyTimer: ReturnType<typeof setInterval> | null = null;

/** 主栈挂载时调（登录后）；重复调无副作用 */
export function startChatSync() {
  if (unsubscribe) return;
  unsubscribe = repositories.chat.subscribe(onEvent);
  refreshUnreadTotal();
  stopAppActivity = onAppActivityChange((state) => {
    if (state !== 'active') return;
    // 安卓切后台会杀长连接：回前台重连（连上后 connection open 会重拉）
    repositories.chat.reconnect();
    refreshConversations();
    refreshUnreadTotal();
  });
  pollTimer = setInterval(() => {
    const { connected, activeConversationId } = get();
    if (!connected && activeConversationId && currentAppActivity() === 'active') loadThread(activeConversationId);
  }, POLL_WHEN_DISCONNECTED_MS);
  safetyTimer = setInterval(() => {
    if (currentAppActivity() !== 'active') return;
    refreshConversations();
    refreshUnreadTotal();
  }, SAFETY_REFRESH_MS);
}

/** 登出时调：断开并清空（下一个账号的聊天不一样） */
export function stopChatSync() {
  unsubscribe?.();
  unsubscribe = null;
  stopAppActivity?.();
  stopAppActivity = null;
  if (pollTimer) clearInterval(pollTimer);
  if (safetyTimer) clearInterval(safetyTimer);
  pollTimer = safetyTimer = null;
  set((s) => ({
    conversations: [],
    conversationsCursor: null,
    conversationsLoaded: false,
    conversationsError: false,
    threads: {},
    unreadTotal: 0,
    connected: false,
    activeConversationId: null,
    blockedPeers: {},
    closedConversations: {},
    typing: {},
    generation: s.generation + 1,
  }));
}

/** 别人主页「发消息」：找或建私信，返回会话（不进列表，等有消息再出现） */
export async function openDirectChat(userId: string): Promise<ChatConversation> {
  return repositories.chat.startDirect(userId);
}

/** 新消息页建群：建好就放进会话列表（空群也显示，方便马上发第一条） */
export async function createGroupChat(name: string | null, userIds: string[]): Promise<ChatConversation> {
  const conv = await repositories.chat.createGroup(name, userIds);
  upsertConversation(conv);
  return conv;
}

// ---- 群设置（C7 第 5 项）：成功后把服务端返回的会话写回列表；失败抛 ChatError 给页面出文案 ----

export async function renameGroupChat(conversationId: string, name: string | null) {
  upsertConversation(await repositories.chat.renameGroup(conversationId, name));
}

export async function addGroupChatMembers(conversationId: string, userIds: string[]) {
  upsertConversation(await repositories.chat.addMembers(conversationId, userIds));
}

export async function removeGroupChatMember(conversationId: string, userId: string) {
  upsertConversation(await repositories.chat.removeMember(conversationId, userId));
}

export async function setGroupChatMemberRole(conversationId: string, userId: string, role: ChatRole) {
  upsertConversation(await repositories.chat.setMemberRole(conversationId, userId, role));
}

/**
 * 删除聊天（2026-12-07，会话列表左滑）：先从列表和缓存里拿掉（角标减掉它的未读），再请求服务端只对自己清空；
 * 失败重拉列表和角标、把错误抛给调用方提示
 */
export async function clearConversation(conversationId: string) {
  const before = get().conversations.find((c) => c.id === conversationId)?.unreadCount ?? 0;
  set((s) => {
    const { [conversationId]: _gone, ...threads } = s.threads;
    return {
      conversations: s.conversations.filter((c) => c.id !== conversationId),
      threads,
      unreadTotal: Math.max(0, s.unreadTotal - before),
    };
  });
  try {
    await repositories.chat.clearConversation(conversationId);
  } catch (e) {
    refreshConversations();
    refreshUnreadTotal();
    throw e;
  }
}

/** 退群：从列表和缓存里拿掉 */
export async function leaveGroupChat(conversationId: string) {
  await repositories.chat.leaveGroup(conversationId);
  const before = get().conversations.find((c) => c.id === conversationId)?.unreadCount ?? 0;
  set((s) => {
    const { [conversationId]: _gone, ...threads } = s.threads;
    return {
      conversations: s.conversations.filter((c) => c.id !== conversationId),
      threads,
      closedConversations: { ...s.closedConversations, [conversationId]: true },
      unreadTotal: Math.max(0, s.unreadTotal - before),
    };
  });
}
