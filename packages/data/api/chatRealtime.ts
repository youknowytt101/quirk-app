/**
 * 【本版新增】聊天实时推送客户端（docs/CHAT_PLAN.md C6；服务端 server/src/http/chatStream.ts）。
 * react-native-sse（纯 JS，基于 XMLHttpRequest，热更新能带）连 GET /chat/stream，带 Authorization 头（token 不放 URL）和 Last-Event-ID。
 *
 * - 重连两层（react-native-sse 1.2.1 源码核对过）：
 *   流正常结束（服务端重启、心跳复查发现通行证过期而关流）时库自己重连，间隔取服务端开头的 `retry:`（1~5 秒随机），沿用旧请求头和它记的 Last-Event-ID；
 *   每次连上库都会再发 open，这里每次 open 都发 connection open，订阅方重拉。旧通行证重连会 401 → error：丢掉这个实例，刷新令牌后新建（同样随机退避）。
 * - Last-Event-ID 只有 message.created 带（`会话id:seq`，服务端只补这一个会话）；新建实例时把记下的写进库的 lastEventId（不放请求头，免得和库自己加的重复）。
 *   其他会话漏掉的、撤回、已读靠重连后重拉。
 * - 第一个订阅者连上、最后一个退订时断开；App 回前台 / 令牌刷新后 reconnect()。
 */
import EventSource from 'react-native-sse';

import { apiPool, apiSettled, currentApiUrl, rewriteMediaDeep } from '../endpoints';
import type { ChatRealtimeEvent } from '../models/chat';
import { clientHeaders, refreshTokens } from './transport';
import { tokenStore } from './tokenStore';
import { mapChatMessage, type ChatMessageDto } from './chatMappers';

type StreamEventName =
  | 'message.created'
  | 'message.updated'
  | 'message.deleted'
  | 'participant.added'
  | 'participant.removed'
  | 'conversation.updated'
  | 'chat.read'
  | 'chat.blocked'
  | 'chat.typing';

const STREAM_EVENTS: StreamEventName[] = [
  'message.created',
  'message.updated',
  'message.deleted',
  'participant.added',
  'participant.removed',
  'conversation.updated',
  'chat.read',
  'chat.blocked',
  'chat.typing',
];

/** GraphQL 端点 …/graphql → …/chat/stream */
export function chatStreamUrl(apiUrl: string): string {
  return `${apiUrl.replace(/\/graphql\/?$/, '').replace(/\/$/, '')}/chat/stream`;
}

const backoffMs = () => 1000 + Math.floor(Math.random() * 4000);

/** 服务端事件 → 界面事件（解析失败返回 null） */
export function parseStreamEvent(type: string, data: string | null): ChatRealtimeEvent | null {
  if (!data) return null;
  let payload: Record<string, unknown>;
  try {
    // 媒体 URL（头像、图片消息）换成当前媒体域名（C-01）
    payload = rewriteMediaDeep(JSON.parse(data) as Record<string, unknown>);
  } catch {
    return null;
  }
  switch (type) {
    case 'message.created':
    case 'message.updated':
    case 'message.deleted':
      return { type, conversationId: String(payload.conversationId), message: mapChatMessage(payload.message as ChatMessageDto) };
    case 'participant.added':
    case 'participant.removed':
    case 'conversation.updated':
      return { type: 'conversation.changed', conversationId: String(payload.conversationId) };
    case 'chat.read':
      return {
        type: 'chat.read',
        conversationId: String(payload.conversationId),
        userId: String(payload.userId),
        lastReadSeq: Number(payload.lastReadSeq) || 0,
      };
    case 'chat.blocked':
      return { type: 'chat.blocked', userId: String(payload.userId), blocked: payload.blocked === true };
    case 'chat.typing':
      return { type: 'chat.typing', conversationId: String(payload.conversationId), userId: String(payload.userId) };
    default:
      return null;
  }
}

export class ChatRealtime {
  private listeners = new Set<(event: ChatRealtimeEvent) => void>();
  private source: EventSource<StreamEventName> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastEventId: string | null = null;
  private open = false;

  constructor() {
    // API 换了地址（C-01 地址池）：断开按新地址重连
    apiPool?.subscribe(() => this.reconnect());
  }

  subscribe(listener: (event: ChatRealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) void this.connect();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.disconnect();
    };
  }

  reconnect() {
    if (this.listeners.size === 0) return;
    this.disconnect();
    void this.connect();
  }

  private emit(event: ChatRealtimeEvent) {
    for (const l of this.listeners) {
      try {
        l(event);
      } catch (e) {
        console.warn('[chat] 实时事件处理出错', e);
      }
    }
  }

  /** open 每次都发（库自己重连后也要重拉）；closed 只在状态变化时发 */
  private setOpen(open: boolean) {
    if (!open && !this.open) return;
    this.open = open;
    this.emit({ type: 'connection', state: open ? 'open' : 'closed' });
  }

  private disconnect() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.source) {
      this.source.removeAllEventListeners();
      this.source.close();
      this.source = null;
    }
    this.setOpen(false);
  }

  private scheduleRetry(refreshFirst: boolean) {
    if (this.listeners.size === 0 || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void (async () => {
        if (refreshFirst && !(await refreshTokens())) return; // 刷新失败会话已登出（transport 里处理），不再重连
        await this.connect();
      })();
    }, backoffMs());
  }

  private async connect() {
    if (currentApiUrl() == null || this.listeners.size === 0) return;
    await tokenStore.whenReady();
    await apiSettled();
    const apiUrl = currentApiUrl()!;
    // web 版冷启时访问令牌只在内存里、一定是空的：有会话就先用 cookie 换一个（tokenStore.web.ts）；刷新失败会话已登出，不连
    if (!tokenStore.get().accessToken && tokenStore.refreshInput() != null && !(await refreshTokens())) return;
    const token = tokenStore.get().accessToken;
    if (!token || this.listeners.size === 0 || this.source) return;
    const headers: Record<string, string> = { ...clientHeaders(), Authorization: `Bearer ${token}` };
    // pollingInterval 只是兜底：服务端的 retry: 行会覆盖它
    const source = new EventSource<StreamEventName>(chatStreamUrl(apiUrl), { headers, pollingInterval: 3000, timeout: 0 });
    // 库在构造后下一轮事件循环才发请求，这里写进去来得及；库自己重连时用它记的
    (source as unknown as { lastEventId: string | null }).lastEventId = this.lastEventId;
    this.source = source;

    source.addEventListener('open', () => this.setOpen(true));
    for (const name of STREAM_EVENTS) {
      source.addEventListener(name, (e) => {
        if (name === 'message.created' && e.lastEventId) this.lastEventId = e.lastEventId;
        const event = parseStreamEvent(name, e.data);
        if (event) this.emit(event);
      });
    }
    const drop = (unauthorized: boolean) => {
      if (this.source !== source) return;
      source.removeAllEventListeners();
      source.close();
      this.source = null;
      this.setOpen(false);
      this.scheduleRetry(unauthorized);
    };
    // 出错（断网 xhrStatus 0 时库不会自己重连；401 / 5xx 会用旧头重连）一律丢掉实例自己重连，401 先刷新令牌
    source.addEventListener('error', (e) => drop('xhrStatus' in e && e.xhrStatus === 401));
  }
}
