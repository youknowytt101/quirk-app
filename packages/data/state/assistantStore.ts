/**
 * 【本版新增，2026-12-17】AI 页的对话状态（方案 docs/ASSISTANT_PLAN.md）：当前对话、消息、发送 / 停止、额度现状、深度思考开关。
 * 流式收发在 api/assistantStream.ts，读写在 queries/assistantQueries.ts。
 *
 * - 分页（2026-12-22 用户要求）：AI 页分 提问 / 发帖 / 私密 / 超管（AssistantSpace），每页各有自己的当前对话（chats[space]），
 *   切走时那一页的回答照常收。space 是现在显示的页；不带 space 参数的操作都作用在它上面。
 *   服务端记着每个对话归哪页，从历史打开时回到那一页。
 * - 帖子页的 AI 面板（sheet，2026-12-22 用户要求）：只在客户端多一格对话，和 AI 页互不影响；服务端归 ask，在 AI 页历史里能接着聊。
 *   从历史打开同一个对话时清掉面板那份（消息 id 只能在一格里）。
 * - 私密（space private，同日用户要求）：不进历史；离开私密、开新的私密对话就把旧的从服务端删掉。
 *   没删成的（断网、应用被杀掉、换账号）服务端每天清。
 * - 发送：先乐观插入「我的消息」和一条空的助手消息（streaming），收到 start 换成服务端 id；回答一段段追加（40ms 合一次写，免得每个字都重渲染）。
 *   开始前就被拒（额度用完、没配接口、网络、图传不上去）：把两条乐观消息拿掉，failure 里带上原文和图，页面据此弹提示、放回输入框。
 * - 附图（识图 / 改图）：乐观消息先显示本地图，一张张上传（purpose ASSISTANT）后再开流；生图 mode image，出的图在 image 事件里。
 * - 停止：先把攒着的字写进去，再断开连接，助手消息标 stopped（服务端同样存 stopped）。
 *   还没收到 start 就停了：服务端多半还没建好这一轮，按「开始前被拒」处理——两条乐观消息拿掉、字放回输入框（failure code STOPPED，页面不弹提示）。
 * - 消息的 key 发送时定下、收到 start 换服务端 id 时不变（列表按 key 认行，换 id 不重挂）。
 * - 正在打开历史对话时不能发送（发出去的会接在还没显示出来的对话后面）。
 * - 模式（Auto / 快速 / 深度思考，2026-12-17 起默认 Auto：服务端按问题判断开不开深度思考）和选的模型存本机（MMKV 实例 assistant）；
 *   接口不支持深度思考时模式不发；游客和免费用户只能用快速（status.fastOnly，effectiveReasoning），选过的模式留着，开通 Pro 后接着用；模型空 = 默认。换账号时模型清掉（Pro 专属、自带接口的模型属于上一个身份）。
 * - 换账号（登录 / 登出）清空：对话属于上一个身份。
 * - AI 操作（2026-12-17，docs/ASSISTANT_PLAN.md 第 9 节）：流里的 action 事件只带 id，收到后取详情挂到这一轮的助手消息上（同 id 的替换）；
 *   卡片上的 允许 / 拒绝 / 撤销调 decideAssistantActionIn / undoAssistantActionIn，返回的新状态写回消息。
 * - 执行中的操作（running / undoing）定时回查（2026-12-21）：客户端的 GraphQL 请求 15 秒超时，服务端的添加采集作者
 *   会同步等采集平台（最长 60 秒）。超时后按服务端真实状态接着轮询，卡片挂着时也轮询，不能停在「处理中」。
 */
import { getStorage } from '@quirk/core/storage';
import { createStore } from '@quirk/core/createStore';

import { startAssistantStream, type AssistantFailure, type AssistantIntent, type AssistantSpace } from '../api/assistantStream';
import { uploadImage } from '../api/upload';
import { fetchWebPreview } from '../api/webPreview';
import {
  decideAssistantAction,
  deleteAssistantConversation,
  fetchAssistantAction,
  fetchAssistantMessages,
  fetchAssistantStatus,
  rateAssistantMessage,
  undoAssistantAction,
  type AssistantAction,
  type AssistantImage,
  type AssistantMessage,
  type AssistantStatus,
} from '../queries/assistantQueries';
import { isAssistantActionRunning, pollAssistantAction } from './assistantActionPoll';
import { refreshCredits } from '../queries/creditQueries';
import { useSessionStore } from './session';

const storage = getStorage('assistant');
const KEY_REASONING = 'reasoning';
const KEY_MODEL = 'model';

export type AssistantReasoning = 'auto' | 'fast' | 'deep';
const REASONINGS: AssistantReasoning[] = ['auto', 'fast', 'deep'];
const storedReasoning = (): AssistantReasoning => REASONINGS.find((r) => r === storage.getString(KEY_REASONING)) ?? 'auto';
const FLUSH_MS = 40;

/** 开始前被拒的那次：原文、刚选的图、模式交回页面（放回输入框） */
export type AssistantFailureState = AssistantFailure & {
  text: string;
  images?: AssistantImage[];
  mode?: 'chat' | 'image';
  /** 沿用的服务端图（重试 / 编辑这张图） */
  reuse?: { messageId: string; images: AssistantImage[] } | null;
  /** 从欢迎页的任务卡片进来的模式（放回去） */
  intent?: AssistantIntent | null;
};

/** 一格对话：AI 页的几页 + 帖子页的 AI 面板 */
export type AssistantSlot = AssistantSpace | 'sheet';

/** 一页里的当前对话 */
export type AssistantChat = {
  conversationId: string | null;
  title: string;
  messages: AssistantMessage[];
  /** 还有更早的消息 */
  hasMore: boolean;
  /** 正在打开一个历史对话 */
  opening: boolean;
  streaming: boolean;
  /** 开始前被拒的那次（页面弹完提示调 clearAssistantFailure） */
  failure: AssistantFailureState | null;
};

type AssistantState = {
  status: AssistantStatus | null;
  /** 现在显示的页 */
  space: AssistantSpace;
  chats: Record<AssistantSlot, AssistantChat>;
  reasoning: AssistantReasoning;
  /** 选的模型；null = 默认 */
  model: string | null;
};

const emptyChat = (): AssistantChat => ({
  conversationId: null,
  title: '',
  messages: [],
  hasMore: false,
  opening: false,
  streaming: false,
  failure: null,
});
const initial = (): Omit<AssistantState, 'reasoning' | 'model'> => ({
  status: null,
  space: 'ask',
  chats: { ask: emptyChat(), post: emptyChat(), private: emptyChat(), admin: emptyChat(), sheet: emptyChat() },
});

export const useAssistantStore = createStore<AssistantState>(() => ({
  ...initial(),
  reasoning: storedReasoning(),
  model: storage.getString(KEY_MODEL) || null,
}));

const set = (patch: Partial<AssistantState> | ((s: AssistantState) => Partial<AssistantState>)) =>
  useAssistantStore.setState(typeof patch === 'function' ? patch(useAssistantStore.getState()) : patch);

const currentSpace = () => useAssistantStore.getState().space;
const chatOf = (space: AssistantSlot) => useAssistantStore.getState().chats[space];
const setChat = (space: AssistantSlot, patch: Partial<AssistantChat> | ((c: AssistantChat) => Partial<AssistantChat>)) =>
  set((s) => {
    const chat = s.chats[space];
    return { chats: { ...s.chats, [space]: { ...chat, ...(typeof patch === 'function' ? patch(chat) : patch) } } };
  });

/** 进行中的一轮：stop 先写完攒着的字，再断开；started = 已收到 start */
type Round = { stop: () => void; started: () => boolean; dropOptimistic: () => void };
/** 每页各记各的。generation 每开一轮 / 换对话 +1：旧回调发现代数变了就不再写状态 */
const live: Record<AssistantSlot, { round: Round | null; generation: number; loadingOlder: boolean }> = {
  ask: { round: null, generation: 0, loadingOlder: false },
  post: { round: null, generation: 0, loadingOlder: false },
  private: { round: null, generation: 0, loadingOlder: false },
  admin: { round: null, generation: 0, loadingOlder: false },
  sheet: { round: null, generation: 0, loadingOlder: false },
};
const ALL_SPACES = Object.keys(live) as AssistantSlot[];

/** 消息在哪一页（id 全局唯一） */
const spaceOfMessage = (id: string) => ALL_SPACES.find((space) => chatOf(space).messages.some((m) => m.id === id));
const findMessage = (id: string) => {
  const space = spaceOfMessage(id);
  return space ? chatOf(space).messages.find((m) => m.id === id) : undefined;
};

const updateMessage = (id: string, fn: (m: AssistantMessage) => AssistantMessage) => {
  const space = spaceOfMessage(id);
  if (space) setChat(space, (c) => ({ messages: c.messages.map((m) => (m.id === id ? fn(m) : m)) }));
};

/** 切到某一页；那一页的对话接着原来的。离开私密就把私密对话删掉 */
export function setAssistantSpace(space: AssistantSpace) {
  const from = currentSpace();
  if (from === space) return;
  set({ space });
  if (from === 'private') newAssistantChat('private');
}

/** 把一个操作写进它所在的消息（同 id 替换，没有就追加） */
function putAction(messageId: string, action: AssistantAction) {
  updateMessage(messageId, (m) => {
    const i = m.actions.findIndex((a) => a.id === action.id);
    return { ...m, actions: i >= 0 ? m.actions.map((a) => (a.id === action.id ? action : a)) : [...m.actions, action] };
  });
}

/** 本地消息还在不在：换对话 / 换账号后旧轮询据此停下 */
const hasMessage = (id: string) => spaceOfMessage(id) != null;

/** 取一个操作的详情；弱网失败隔一会儿再试，最多 ACTION_FETCH_TRIES 次（卡片一直转圈就点不了） */
const ACTION_FETCH_TRIES = 3;
async function fetchActionWithRetry(actionId: string): Promise<AssistantAction | null> {
  for (let i = 0; i < ACTION_FETCH_TRIES; i += 1) {
    try {
      return await fetchAssistantAction(actionId);
    } catch {
      if (i < ACTION_FETCH_TRIES - 1) await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return null;
}

/**
 * 卡片在显示 running / undoing 时定时回查（服务端操作可能比客户端的 15 秒请求久：添加采集作者最长 60 秒）。
 * 返回停止函数：卡片卸载 / 状态结束就停；换对话后旧消息没了也停。
 */
export function watchAssistantActionIn(messageId: string, actionId: string): () => void {
  const current = findMessage(messageId)?.actions.find((a) => a.id === actionId);
  if (!current || !isAssistantActionRunning(current.status)) return () => {};
  let stopped = false;
  void pollAssistantAction(current, {
    fetchAction: () => fetchAssistantAction(actionId),
    onAction: (a) => putAction(messageId, a),
    shouldStop: () => stopped || !hasMessage(messageId),
  });
  return () => {
    stopped = true;
  };
}

/** 卡片上点 允许 / 始终允许 / 拒绝；返回新的操作（执行失败时 status failed、errorCode 有原因）；请求本身失败抛错 */
export async function decideAssistantActionIn(
  messageId: string,
  actionId: string,
  decision: 'ALLOW' | 'ALWAYS' | 'DENY',
  edits?: Record<string, unknown> | null,
): Promise<AssistantAction> {
  const before = findMessage(messageId)?.actions.find((a) => a.id === actionId);
  updateMessage(messageId, (m) => ({ ...m, actions: m.actions.map((a) => (a.id === actionId && decision !== 'DENY' ? { ...a, status: 'running' } : a)) }));
  try {
    const action = await decideAssistantAction(actionId, decision, edits);
    putAction(messageId, action);
    return action;
  } catch (e) {
    const settled = await settleAfterError(messageId, actionId);
    if (!settled && before) putAction(messageId, before);
    // 取不到，或服务端还没接手这次决定（仍是 pending）：抛给页面提示重试；其余状态以服务端为准，不报错
    if (!settled || settled.status === 'pending') throw e;
    return settled;
  }
}

/**
 * 允许 / 撤销的请求没成功（常见是客户端 15 秒超时，而服务端还在执行慢操作）：按服务端现在的样子刷新卡片，
 * 还在 running / undoing 就接着回查到结束。返回最后拿到的操作；一直取不到返回 null。
 */
async function settleAfterError(messageId: string, actionId: string): Promise<AssistantAction | null> {
  const current = await fetchActionWithRetry(actionId);
  if (!current) return null;
  putAction(messageId, current);
  return pollAssistantAction(current, {
    fetchAction: () => fetchAssistantAction(actionId),
    onAction: (a) => putAction(messageId, a),
    shouldStop: () => !hasMessage(messageId),
  });
}

/** 流里只带 id 的动作：取详情写进消息（running / undoing 由卡片的 watchAssistantActionIn 接着回查） */
async function loadAction(messageId: string, actionId: string, stale: () => boolean) {
  const a = await fetchActionWithRetry(actionId);
  if (!a || stale()) return;
  putAction(messageId, a);
}

export async function undoAssistantActionIn(messageId: string, actionId: string): Promise<AssistantAction> {
  try {
    const action = await undoAssistantAction(actionId);
    putAction(messageId, action);
    return action;
  } catch (e) {
    const settled = await settleAfterError(messageId, actionId);
    // 没撤成（服务端退回 done）或取不到：抛给页面提示；已撤销 / 还在撤销以服务端为准
    if (!settled || (settled.status !== 'undone' && settled.status !== 'undoing')) throw e;
    return settled;
  }
}

export async function refreshAssistantStatus(): Promise<void> {
  try {
    const status = await fetchAssistantStatus();
    set({ status });
  } catch {
    // 拉不到就保留旧的
  }
}

export function setAssistantReasoning(reasoning: AssistantReasoning) {
  storage.set(KEY_REASONING, reasoning);
  set({ reasoning });
}

/** 选模型；null = 默认 */
export function setAssistantModel(model: string | null) {
  if (model) storage.set(KEY_MODEL, model);
  else storage.remove(KEY_MODEL);
  set({ model });
}

/** 现在真正生效的模式：只能用快速的人一律是快速 */
export const effectiveReasoning = (s: Pick<AssistantState, 'status' | 'reasoning'>): AssistantReasoning => (s.status?.fastOnly ? 'fast' : s.reasoning);

export function clearAssistantFailure(space: AssistantSlot = currentSpace()) {
  setChat(space, { failure: null });
}

export function stopAssistant(space: AssistantSlot = currentSpace()) {
  const round = live[space].round;
  if (!round) return;
  live[space].round = null;
  round.stop();
  if (!round.started()) {
    round.dropOptimistic();
    return;
  }
  setChat(space, (c) => ({
    streaming: false,
    messages: c.messages.map((m) =>
      m.status === 'streaming' || m.status === 'sending' ? { ...m, status: m.role === 'user' ? 'done' : 'stopped', activity: null } : m,
    ),
  }));
}

/**
 * 评价一条回答（回答下面的赞 / 踩，2026-12-18）：再点一次同一个取消。先改界面，接口失败改回去并抛出（页面提示）。
 * 还没拿到服务端 id 的（本地乐观消息）不评
 */
const rating = new Set<string>();
export async function rateAssistantAnswer(id: string, value: 1 | -1): Promise<void> {
  const message = findMessage(id);
  // 同一条的上一次还没回来时不再发（连点时前后两个请求乱序，界面和服务端会对不上）
  if (!message || message.seq == null || rating.has(id)) return;
  rating.add(id);
  const before = message.rating ?? null;
  const next = before === value ? null : value;
  updateMessage(id, (m) => ({ ...m, rating: next }));
  try {
    await rateAssistantMessage(id, next ?? 0);
  } catch (e) {
    updateMessage(id, (m) => ({ ...m, rating: before }));
    throw e;
  } finally {
    rating.delete(id);
  }
}

/** 新对话：回到欢迎页 */
export function newAssistantChat(space: AssistantSlot = currentSpace()) {
  stopAssistant(space);
  live[space].generation += 1;
  const { conversationId } = chatOf(space);
  setChat(space, emptyChat());
  if (space === 'private' && conversationId) deleteAssistantConversation(conversationId).catch(() => {});
}

/** 删掉的对话正开着就清空它那一页；id 为 null = 全删了 */
export function forgetAssistantConversation(id: string | null) {
  for (const space of ALL_SPACES) if (id == null || chatOf(space).conversationId === id) newAssistantChat(space);
}

/** 打开历史对话：切到它那一页；已经开着就只切页（不停掉正在收的回答） */
export async function openAssistantConversation(id: string, space: AssistantSpace) {
  setAssistantSpace(space);
  if (chatOf('sheet').conversationId === id) newAssistantChat('sheet');
  if (chatOf(space).conversationId === id) return;
  stopAssistant(space);
  const gen = ++live[space].generation;
  const stale = () => gen !== live[space].generation;
  setChat(space, { ...emptyChat(), conversationId: id, opening: true });
  try {
    const page = await fetchAssistantMessages(id);
    if (stale()) return;
    setChat(space, { title: page.conversation.title, messages: page.items, hasMore: page.hasMore, opening: false });
  } catch {
    if (stale()) return;
    setChat(space, { opening: false, conversationId: null, failure: { code: 'LOAD_FAILED', text: '' } });
  }
}

export async function loadOlderAssistantMessages(space: AssistantSpace = currentSpace()) {
  const { conversationId, hasMore, messages } = chatOf(space);
  const firstSeq = messages.find((m) => m.seq != null)?.seq;
  const slot = live[space];
  if (!conversationId || !hasMore || slot.loadingOlder || firstSeq == null) return;
  slot.loadingOlder = true;
  const gen = slot.generation;
  try {
    const page = await fetchAssistantMessages(conversationId, firstSeq);
    if (gen !== slot.generation) return;
    setChat(space, (c) => ({ messages: [...page.items, ...c.messages], hasMore: page.hasMore }));
  } catch {
    // 下次滚到顶再试
  } finally {
    slot.loadingOlder = false;
  }
}

/**
 * 发送的选项：images = 刚选的本地图（先上传）；mode image = 生图（images 一张 = 改图）；reuse = 重试时沿用那条用户消息的图；
 * intent = 从胶囊 / 卡片进来
 */
export type AssistantSendOptions = {
  mode?: 'chat' | 'image';
  images?: AssistantImage[];
  reuse?: { messageId: string; images: AssistantImage[] } | null;
  intent?: AssistantIntent | null;
  /**
   * 带站内帖子的图（首页帖子菜单「AI 分析」，2026-12-18）：ids 交给服务端取图，previews 是发送中先显示的图（feed 里已有的地址）。
   * 开始前被拒时不放回输入框（不是用户选的图）
   */
  elements?: { ids: string[]; previews: AssistantImage[] } | null;
  /** 发到哪一格；不给就是 AI 页现在显示的那页 */
  slot?: AssistantSlot;
  /** 帖子页 AI 面板：新对话带上这条帖子 */
  post?: { elementId: string; lang: string } | null;
};

export type { AssistantIntent, AssistantSpace };

const X_STATUS_URL = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/\d+/i;

/**
 * 「连接」和带链接的帖子确认前读网页预览（同 + 面板「链接」：服务端不替客户端请求任意网址，App 自己读 Open Graph、传预览图）。
 * X 帖子地址不读；读不到返回 null，服务端照样发（只有域名卡）
 */
export async function prepareLinkPreview(url: string): Promise<{ title: string | null; imageUploadId: string | null } | null> {
  if (!/^https?:\/\//i.test(url) || X_STATUS_URL.test(url)) return null;
  const preview = await fetchWebPreview(url);
  if (!preview) return null;
  const imageUploadId = preview.imageUrl ? await uploadImage(preview.imageUrl, 'ELEMENT').catch(() => null) : null;
  return { title: preview.title, imageUploadId };
}

/** 发一轮（对话 / 识图 / 生图 / 改图），见文件头 */
export function sendAssistantMessage(rawText: string, options: AssistantSendOptions = {}) {
  const text = rawText.trim();
  const mode = options.mode ?? 'chat';
  const drafts = options.images ?? [];
  const reuse = options.reuse ?? null;
  const elements = options.elements && options.elements.ids.length > 0 ? options.elements : null;
  const state = useAssistantStore.getState();
  const space = options.slot ?? state.space;
  const chat = state.chats[space];
  const slot = live[space];
  if (chat.streaming || chat.opening) return;
  // 对话：字和图至少一样；生图：一定要有描述
  if (mode === 'image' ? !text : !text && drafts.length === 0 && !reuse && !elements) return;
  const gen = ++slot.generation;
  const stale = () => gen !== slot.generation;
  const stamp = `${space}-${Date.now()}`;
  const userId = `local-u-${stamp}`;
  let answerId = `local-a-${stamp}`;
  const kind = mode === 'image' ? 'image' : 'text';
  const reasoning = mode === 'chat' && state.status?.thinkingSupported === true ? effectiveReasoning(state) : null;
  const model = mode === 'chat' ? state.model : null;
  setChat(space, (c) => ({
    streaming: true,
    failure: null,
    messages: [
      ...c.messages,
      {
        key: userId,
        id: userId,
        seq: null,
        role: 'user',
        kind,
        content: text,
        images: reuse?.images ?? (elements && drafts.length === 0 ? elements.previews : drafts),
        reasoning: '',
        status: 'sending',
        errorCode: null,
        sources: [],
        actions: [],
      },
      {
        key: answerId,
        id: answerId,
        seq: null,
        role: 'assistant',
        kind,
        content: '',
        images: [],
        reasoning: '',
        status: 'streaming',
        errorCode: null,
        sources: [],
        actions: [],
      },
    ],
  }));

  // 回答一段段追加：攒 FLUSH_MS 写一次
  let pendingContent = '';
  let pendingReasoning = '';
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    if (!pendingContent && !pendingReasoning) return;
    const c = pendingContent;
    const r = pendingReasoning;
    pendingContent = '';
    pendingReasoning = '';
    if (stale()) return;
    updateMessage(answerId, (m) => ({ ...m, content: m.content + c, reasoning: m.reasoning + r, activity: null }));
  };
  const schedule = () => {
    flushTimer ??= setTimeout(flush, FLUSH_MS);
  };
  let started = false;
  let cancelled = false;
  let handle: { stop: () => void } | null = null;

  // 开始前被拒 / 停了：拿掉两条乐观消息，原文和图交回页面
  const dropOptimistic = (failure: AssistantFailure) => {
    // 选的模型用不了了（Pro 到期、平台列表里没了）：回到默认，免得每次都被拒
    if (failure.detail === 'ASSISTANT_PRO_REQUIRED' || (failure.code === 'BAD_USER_INPUT' && failure.field === 'model')) setAssistantModel(null);
    setChat(space, (c) => ({
      streaming: false,
      messages: c.messages.filter((m) => m.id !== userId && m.id !== answerId),
      // AI 分析帖子（elements）自动生成的提示词不放回输入框：没有图，发出去就成了纯文字提问
      failure: { ...failure, text: elements ? '' : text, images: drafts, mode, reuse, intent: options.intent ?? null },
    }));
  };

  const round: Round = {
    stop() {
      cancelled = true;
      flush();
      handle?.stop();
    },
    started: () => started,
    dropOptimistic: () => dropOptimistic({ code: 'STOPPED' }),
  };
  slot.round = round;
  // 这一轮结束：只清自己（过期回调不能清掉新一轮的）
  const release = () => {
    if (slot.round === round) slot.round = null;
  };

  void (async () => {
    // 刚选的图先上传（一张张传；中途停了 / 换了对话就不再往下走）
    const uploadIds: string[] = [];
    try {
      for (const image of drafts) {
        uploadIds.push(await uploadImage(image.uri, 'ASSISTANT'));
        if (cancelled || stale()) return;
      }
    } catch {
      if (cancelled || stale()) return;
      release();
      dropOptimistic({ code: 'UPLOAD_FAILED' });
      return;
    }
    if (cancelled || stale()) return;

    handle = startAssistantStream(
      {
        conversationId: chat.conversationId,
        text,
        thinking: reasoning === 'deep',
        reasoning,
        model,
        mode,
        images: uploadIds,
        reuseImagesFrom: reuse?.messageId ?? null,
        elementIds: mode === 'chat' && elements ? elements.ids : undefined,
        post: mode === 'chat' && chat.conversationId == null ? options.post : null,
        intent: mode === 'chat' ? (options.intent ?? null) : null,
        space: space === 'sheet' ? 'ask' : space,
      },
      {
        onStart(e) {
          if (stale()) return;
          started = true;
          const oldAnswerId = answerId;
          answerId = e.messageId;
          setChat(space, (c) => ({
            conversationId: e.conversationId,
            title: c.title || e.title,
            messages: c.messages.map((m) =>
              m.id === userId
                ? { ...m, id: e.userMessageId, seq: e.userSeq, status: 'done' }
                : m.id === oldAnswerId
                  ? { ...m, id: e.messageId, seq: e.seq }
                  : m,
            ),
          }));
        },
        onReasoning(t) {
          pendingReasoning += t;
          schedule();
        },
        onDelta(t) {
          pendingContent += t;
          schedule();
        },
        onImage(e) {
          if (stale()) return;
          updateMessage(answerId, (m) => ({ ...m, images: e.images.map((i) => ({ uri: i.url, width: i.width, height: i.height })) }));
        },
        onAction(e) {
          if (stale()) return;
          const messageId = answerId;
          // 先放一张占位（只有名字和状态），详情取回来再换
          putAction(messageId, {
            id: e.id,
            name: e.name,
            group: '',
            status: e.status === 'pending' ? 'pending' : e.status === 'failed' ? 'failed' : 'done',
            errorCode: null,
            args: {},
            result: null,
            canUndo: false,
            images: [],
            elements: [],
          });
          void loadAction(messageId, e.id, stale);
        },
        onActivity(kind) {
          flush();
          if (stale()) return;
          updateMessage(answerId, (m) => ({ ...m, activity: kind }));
        },
        onSources(sources) {
          if (stale()) return;
          updateMessage(answerId, (m) => ({ ...m, sources }));
        },
        onDone(e) {
          flush();
          release();
          if (stale()) return;
          updateMessage(answerId, (m) => ({ ...m, status: e.status, errorCode: e.errorCode, activity: null }));
          setChat(space, { streaming: false });
          void refreshAssistantStatus();
          void refreshCredits();
        },
        onFail(e) {
          flush();
          release();
          if (stale()) return;
          if (!started) dropOptimistic(e);
          else {
            updateMessage(answerId, (m) => ({ ...m, status: 'failed', errorCode: e.code, activity: null }));
            setChat(space, { streaming: false });
          }
          void refreshAssistantStatus();
          void refreshCredits();
        },
      },
    );
  })();
}

/** 重试：把这条回答之前的那句话再发一遍（新的一轮）；带过图的沿用服务端那几张，生图的照样生图 */
export function retryAssistantAnswer(answerId: string) {
  const slot = spaceOfMessage(answerId) ?? currentSpace();
  const { messages } = chatOf(slot);
  const i = messages.findIndex((m) => m.id === answerId);
  const question =
    i > 0
      ? messages
          .slice(0, i)
          .reverse()
          .find((m) => m.role === 'user')
      : undefined;
  if (!question) return;
  // 还没拿到服务端 id 的（本地乐观消息）没法沿用，只重发文字
  const reuse = question.images.length > 0 && question.seq != null ? { messageId: question.id, images: question.images } : null;
  sendAssistantMessage(question.content, { mode: question.kind === 'image' ? 'image' : 'chat', reuse, slot });
}

// 换账号：清空（对话属于上一个身份），额度重新拉
let lastUserId = useSessionStore.getState().user?.id ?? null;
useSessionStore.subscribe(() => {
  const id = useSessionStore.getState().user?.id ?? null;
  if (id === lastUserId) return;
  lastUserId = id;
  for (const space of ALL_SPACES) {
    stopAssistant(space);
    live[space].generation += 1;
  }
  storage.remove(KEY_MODEL);
  useAssistantStore.setState({ ...initial(), reasoning: useAssistantStore.getState().reasoning, model: null });
});
