/**
 * 【本版新增】游客身份（2026-12-13，server/src/modules/identity/guests.ts）：不登录也能浏览，收藏 / 关注 / 发帖等写操作才弹登录。
 *
 * - 没登录时第一个要鉴权的请求前领一个（urql authExchange 的 refreshAuth 调 ensure），之后每个请求带 x-guest-token；
 *   登录后请求只带通行证，不再带它
 * - 登录 / 注册请求照样带着它：服务端把游客期间的浏览行为（推荐口味）并进账号；登录成功后清掉（session.signIn）
 * - 登出后不复用旧的：下一次请求重新领一个，换账号的人不继承上一段游客口味
 * - 游客 id 不是秘密（只是推荐数据的键，令牌带服务端签名防冒用），和其他本地偏好一样存本地存储，不进 secure-store
 */
import { createStore } from '@quirk/core/createStore';
import { getStorage, readJson, writeJson } from '@quirk/core/storage';

import { requestGuestSession } from './transport';

export type GuestSession = { guestId: string; guestToken: string };

const storage = getStorage('guest-session');
const KEY = 'session';

function restore(): GuestSession | null {
  const s = readJson<Partial<GuestSession>>(storage, KEY);
  return s != null && typeof s.guestId === 'string' && typeof s.guestToken === 'string' ? { guestId: s.guestId, guestToken: s.guestToken } : null;
}

export const useGuestSessionStore = createStore<{ session: GuestSession | null }>(() => ({ session: restore() }));

let pending: Promise<GuestSession | null> | null = null;
/** 上次没领到的时间：离线首启、被按 IP 限流时，冷却一会儿再领，别每批查询都去撞一次 */
let failedAt = 0;
const RETRY_COOLDOWN_MS = 15_000;

export const guestSession = {
  get: (): GuestSession | null => useGuestSessionStore.getState().session,

  /** 没有就领一个；并发调用共用一次。领不到（断网、限流）返回 null，冷却 RETRY_COOLDOWN_MS 内再调直接返回 null */
  ensure(): Promise<GuestSession | null> {
    const current = guestSession.get();
    if (current) return Promise.resolve(current);
    if (pending == null && Date.now() - failedAt < RETRY_COOLDOWN_MS) return Promise.resolve(null);
    pending ??= requestGuestSession()
      .then((session) => {
        if (session) {
          writeJson(storage, KEY, session);
          useGuestSessionStore.setState({ session });
        } else failedAt = Date.now();
        return session;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  },

  clear() {
    storage.remove(KEY);
    useGuestSessionStore.setState({ session: null });
  },
};
