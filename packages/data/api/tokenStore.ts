/**
 * 访问令牌 / 刷新令牌。
 *
 * **待确认**：参考版把令牌存在哪没逆出来 —— m1638 `useAuthStore`、m1753 / m1754 / m1759、
 * m1705（urql authExchange）都不在参考版 15 个 MMKV 使用者名单里（名单见 state/storage.ts），
 * 所以之前「存 MMKV」的说法没有依据，本轮已撤回。
 *
 * 本版的选择（**不是**参考版行为，是安全要求）：令牌不明文落盘，存 expo-secure-store
 * （安卓走 Keystore）。secure-store 是异步的，所以这里是「内存镜像 + 异步水合」：
 * - `hydrate()` 在 App 启动时调一次，`whenReady()` 给网络层等水合完再发请求；
 * - `get()` 仍是同步的，读内存镜像，水合前返回 null（此时还没登录，不会误用旧令牌）。
 *
 */
import * as SecureStore from 'expo-secure-store';

type Tokens = { accessToken: string | null; refreshToken: string | null };

const KEY_ACCESS = 'replica.accessToken';
const KEY_REFRESH = 'replica.refreshToken';

let tokens: Tokens = { accessToken: null, refreshToken: null };
let hydration: Promise<void> | null = null;

async function readSecure(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    // 设备不支持或被清过：当成没有令牌，走重新登录
    return null;
  }
}

async function writeSecure(key: string, value: string | null) {
  try {
    if (value == null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // 写不进去也不致命：本次会话用内存里的令牌，重启要重新登录
  }
}

export const tokenStore = {
  /** 启动时调一次：把安全存储里的令牌读进内存镜像 */
  hydrate(): Promise<void> {
    if (hydration == null) {
      hydration = (async () => {
        const [accessToken, refreshToken] = await Promise.all([readSecure(KEY_ACCESS), readSecure(KEY_REFRESH)]);
        // 水合期间如果已经登录过（内存里有更新的令牌），不要用旧值盖掉
        if (tokens.accessToken == null && tokens.refreshToken == null) {
          tokens = { accessToken, refreshToken };
        }
      })();
    }
    return hydration;
  },
  /** 网络层发请求前等它，避免冷启后第一批请求漏带令牌 */
  whenReady(): Promise<void> {
    return hydration ?? tokenStore.hydrate();
  },
  get: (): Tokens => tokens,
  /**
   * 刷新请求里 input.refreshToken 填什么；null = 没有会话、不用刷新。
   * App 是存着的刷新令牌；web 版（tokenStore.web.ts）刷新令牌在 httpOnly cookie 里，填空串
   */
  refreshInput: (): string | null => tokens.refreshToken || null,
  /** 服务端回来的一对令牌能不能用：App 两个都要有；web 版刷新令牌不在响应体里，只要访问令牌 */
  acceptsPair: (pair: { accessToken?: string | null; refreshToken?: string | null }): boolean => Boolean(pair.accessToken && pair.refreshToken),
  /** 刷新期间要独占的部分（web 版跨标签页排队，见 tokenStore.web.ts）；App 只有一个进程，直接跑 */
  withRefreshLock: <T>(fn: () => Promise<T>): Promise<T> => fn(),
  set: (next: { accessToken: string; refreshToken: string | null }) => {
    tokens = next;
    void writeSecure(KEY_ACCESS, next.accessToken);
    void writeSecure(KEY_REFRESH, next.refreshToken);
    notify();
  },
  clear: () => {
    tokens = { accessToken: null, refreshToken: null };
    void writeSecure(KEY_ACCESS, null);
    void writeSecure(KEY_REFRESH, null);
    notify();
  },
  /** 访问令牌变化时回调（m607 subscribeToTokenChanges；urql 鉴权据此同步 authState，见 data/urql/auth.ts） */
  subscribe(listener: (accessToken: string | null) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

const listeners = new Set<(accessToken: string | null) => void>();

function notify() {
  for (const listener of listeners) listener(tokens.accessToken);
}
