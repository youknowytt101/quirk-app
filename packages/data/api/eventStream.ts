/**
 * 【本版新增】POST 一次、用 SSE 收结果的客户端（2026-12-22 从 assistantStream.ts 抽出来，AI 对话和帖子的 AI 解析共用）。
 * react-native-sse（纯 JS，基于 XMLHttpRequest，热更新能带，网页版同一个库）。
 *
 * - 身份：登录用户带 Authorization（令牌过期 401 → 刷新一次再发）；游客带 x-guest-token（令牌作废 401 → 重新领一个再发）。
 *   只重试一次，而且只在还没收到任何事件时重试（服务端还没开始）。
 * - 服务端开始前被拒发一个 fail { code, detail?, field? }（不叫 error：库自己的连接错误也叫 error，混在一起分不清）；
 *   连接断了又没收到结束事件，按 NETWORK 失败交给调用方。
 * - 库在流被干净地断开时不发任何事件：服务端每 15 秒一个 ping，SILENCE_TIMEOUT_MS 没收到任何事件就当断了。
 * - 不自动重连（pollingInterval 0）：断了就是断了，重发由用户决定。
 */
import EventSource from 'react-native-sse';

import { apiSettled, currentApiUrl } from '../endpoints';
import { guestSession } from './guestSession';
import { tokenStore } from './tokenStore';
import { clientHeaders, refreshTokens } from './transport';

/** 开始前被拒（服务端 fail 事件），或连接问题（code NETWORK / UNAUTHENTICATED） */
export type StreamFailure = { code: string; detail?: string; field?: string };

/** 这么久没收到任何事件（服务端每 15 秒一个 ping）就当连接断了 */
const SILENCE_TIMEOUT_MS = 45_000;

type Options<E extends string> = {
  /** 接口路径，例如 /assistant/stream */
  path: string;
  body: object;
  /** 要收的事件，不用写 fail / ping */
  events: readonly E[];
  /** 收到它就是正常结束，连接关掉 */
  doneEvent: E;
  onEvent: (name: E, data: Record<string, unknown>) => void;
  onFail: (e: StreamFailure) => void;
};

const streamUrl = (apiUrl: string, path: string) => `${apiUrl.replace(/\/graphql\/?$/, '').replace(/\/$/, '')}${path}`;

/** 返回 stop()：关掉连接，之后不再有任何回调 */
export function startEventStream<E extends string>({ path, body, events, doneEvent, onEvent, onFail }: Options<E>): { stop: () => void } {
  type Name = E | 'fail' | 'ping';
  let source: EventSource<Name> | null = null;
  let finished = false;
  let watchdog: ReturnType<typeof setTimeout> | null = null;

  const finish = () => {
    finished = true;
    if (watchdog) clearTimeout(watchdog);
    watchdog = null;
    if (source) {
      source.removeAllEventListeners();
      source.close();
      source = null;
    }
  };
  const fail = (e: StreamFailure) => {
    if (finished) return;
    finish();
    onFail(e);
  };

  async function connect(retried: boolean) {
    await tokenStore.whenReady();
    await apiSettled();
    const apiUrl = currentApiUrl();
    if (apiUrl == null) return fail({ code: 'NETWORK' });
    // web 版冷启时访问令牌只在内存里：有会话就先用 cookie 换一个（同 chatRealtime）
    if (!tokenStore.get().accessToken && tokenStore.refreshInput() != null && !(await refreshTokens())) return fail({ code: 'UNAUTHENTICATED' });
    const token = tokenStore.get().accessToken;
    const headers: Record<string, string> = { ...clientHeaders(), 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    else {
      const guest = await guestSession.ensure();
      if (!guest) return fail({ code: 'NETWORK' });
      headers['x-guest-token'] = guest.guestToken;
    }
    if (finished) return;

    let started = false;
    const es = new EventSource<Name>(streamUrl(apiUrl, path), { method: 'POST', headers, body: JSON.stringify(body), pollingInterval: 0, timeout: 0 });
    source = es;
    const kick = () => {
      if (watchdog) clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (source === es) fail({ code: 'NETWORK' });
      }, SILENCE_TIMEOUT_MS);
    };
    kick();
    const names: Name[] = [...events, 'fail', 'ping'];
    for (const name of names) {
      es.addEventListener(name, (e) => {
        if (source !== es) return;
        kick();
        if (name === 'ping') return;
        started = true;
        let data: unknown = null;
        try {
          data = 'data' in e && e.data ? JSON.parse(e.data) : null;
        } catch {
          // 坏的一帧跳过
        }
        if (data == null) return;
        if (name === 'fail') return fail(data as StreamFailure);
        if (name === doneEvent) finish();
        onEvent(name as E, data as Record<string, unknown>);
      });
    }
    es.addEventListener('error', (e) => {
      if (source !== es) return;
      const status = 'xhrStatus' in e ? e.xhrStatus : 0;
      if (status === 401 && !started && !retried) {
        es.removeAllEventListeners();
        es.close();
        source = null;
        void (async () => {
          if (token) {
            if (!(await refreshTokens())) return fail({ code: 'UNAUTHENTICATED' });
          } else guestSession.clear();
          await connect(true);
        })();
        return;
      }
      // 开始前就被拒的 4xx（参数不对等）服务端回 JSON：取出 code / detail，别都当成网络问题
      let rejected: Partial<StreamFailure> | null;
      try {
        rejected = 'message' in e && typeof e.message === 'string' ? (JSON.parse(e.message) as Partial<StreamFailure>) : null;
      } catch {
        rejected = null;
      }
      if (rejected?.code && status >= 400 && status < 500 && status !== 401)
        return fail({ code: rejected.code, detail: rejected.detail, field: rejected.field });
      fail({ code: status === 401 ? 'UNAUTHENTICATED' : 'NETWORK' });
    });
  }

  void connect(false).catch(() => fail({ code: 'NETWORK' }));

  return { stop: finish };
}
