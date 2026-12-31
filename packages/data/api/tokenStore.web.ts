/**
 * 访问令牌 / 刷新令牌的 web 实现（App 版见 tokenStore.ts，导出和方法一致）。
 *
 * 浏览器版（2026-12-10）刷新令牌不交给页面：服务端写进 API 域名下的 httpOnly cookie（server/src/http/webClient.ts），
 * 页面脚本读不到，XSS 偷不走。所以这里：
 * - 访问令牌只在内存里（短令牌，刷新页面就没了；第一个需要登录的请求发出前，urql 的 willAuthError 先用 cookie 换新的）；
 * - 本地只记「有没有登录会话」一个标记（localStorage），决定冷启要不要去刷新；
 * - 刷新请求的 input.refreshToken 填空串，服务端从 cookie 读；回来的响应体里刷新令牌是 null；
 * - 同一个浏览器的多个标签页共用一个 cookie，同时刷新会被服务端当成「旧令牌重复使用」整组吊销：
 *   刷新经 Web Locks 跨标签页排队，排到的标签页用的总是最新的 cookie。
 */
type Tokens = { accessToken: string | null; refreshToken: string | null };

/** 「有登录会话」标记；值本身不是令牌 */
const KEY_SESSION = 'quirk.webSession';
/** 刷新的跨标签页锁名 */
const REFRESH_LOCK = 'quirk-refresh-token';
/** get().refreshToken 在有会话时给的占位值（只表示「有」，不会发给服务端） */
const COOKIE_PLACEHOLDER = 'cookie';

let accessToken: string | null = null;
let hasSession = false;
let hydration: Promise<void> | null = null;

function readFlag(): boolean {
  try {
    return window.localStorage.getItem(KEY_SESSION) === '1';
  } catch {
    return false;
  }
}

function writeFlag(value: boolean) {
  try {
    if (value) window.localStorage.setItem(KEY_SESSION, '1');
    else window.localStorage.removeItem(KEY_SESSION);
  } catch {
    // 存不了（隐私模式等）：本次会话照常，刷新页面后要重新登录
  }
}

const listeners = new Set<(accessToken: string | null) => void>();

function notify() {
  for (const listener of listeners) listener(accessToken);
}

export const tokenStore = {
  hydrate(): Promise<void> {
    if (hydration == null) {
      hydration = Promise.resolve().then(() => {
        // 水合前已经登录过（内存里有令牌）就不动
        if (accessToken == null && !hasSession) hasSession = readFlag();
      });
    }
    return hydration;
  },
  whenReady(): Promise<void> {
    return hydration ?? tokenStore.hydrate();
  },
  get: (): Tokens => ({ accessToken, refreshToken: hasSession ? COOKIE_PLACEHOLDER : null }),
  /** 有会话就填空串（服务端从 cookie 读），没有就 null */
  refreshInput: (): string | null => (hasSession ? '' : null),
  acceptsPair: (pair: { accessToken?: string | null; refreshToken?: string | null }): boolean => Boolean(pair.accessToken),
  withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? (locks.request(REFRESH_LOCK, fn) as Promise<T>) : fn();
  },
  set: (next: { accessToken: string; refreshToken: string | null }) => {
    accessToken = next.accessToken;
    hasSession = true;
    writeFlag(true);
    notify();
  },
  clear: () => {
    accessToken = null;
    hasSession = false;
    writeFlag(false);
    notify();
  },
  subscribe(listener: (accessToken: string | null) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
