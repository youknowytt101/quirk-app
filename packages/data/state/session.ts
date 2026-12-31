/**
 * 登录态（参考版 m1638 `useAuthStore`：isAuthenticated / token / userId / hasCompletedOnboarding）。
 * 2026-12-13 起没登录也进主栈（游客浏览，api/guestSession.ts）；RootNavigator 只在没登录时挂登录弹层。
 *
 * 批 2 起持久化：登录后的用户摘要存本地，冷启直接回主栈。
 * **待确认**：参考版 useAuthStore 存在哪没逆出来 —— m1638 和认证相关的 m1753 / m1754 / m1759 / m1705
 * 都不在参考版 15 个 MMKV 使用者名单里（名单见 state/storage.ts）。本版自己开了实例 id
 * `replica-session`，键 `user`；令牌另走 expo-secure-store（见 data/api/tokenStore.ts）。
 *
 * 这里存的是用户摘要（id / 用户名 / 头像），**不含令牌**，所以不加密。
 */
import { guestSession, useGuestSessionStore } from '../api/guestSession';
import { signupSession } from '../api/signupSession';
import { tokenStore } from '../api/tokenStore';
import { clearUrqlCache } from '../urql/client';
import type { UserSummary } from '../models/feed';
import { createStore } from '@quirk/core/createStore';
import { useContentFilterStore } from './contentFilterStore';
import { clearFeedCache } from './feedDataCache';
import { clearCachedMyProfile } from './profileDataCache';
import { useCreditStore } from './creditStore';
import { useProStore } from './proStore';
import { clearKnownLandingProfile } from './landingProfile';
import { getStorage, readJson, writeJson } from '@quirk/core/storage';

type SessionState = {
  status: 'signedOut' | 'signedIn';
  user: UserSummary | null;
  signIn: (user: UserSummary) => void;
  /** 已登录时按服务端刷新「我」的摘要（头像、用户名等）；不是同一个账号不动（见 features/settings/refreshSessionUser） */
  updateUser: (user: UserSummary) => void;
  signOut: () => void;
  /** 每次登出加一：主栈按它重建（导航回首页、页面状态清掉），登录时不变（登录后回到原来的页面接着做） */
  signOutCount: number;
};

const storage = getStorage('replica-session');
const KEY_USER = 'user';

const restored = readJson<UserSummary>(storage, KEY_USER);

export const useSessionStore = createStore<SessionState>((api) => ({
  status: restored ? 'signedIn' : 'signedOut',
  user: restored ?? null,
  signOutCount: 0,
  signIn: (user) => {
    writeJson(storage, KEY_USER, user);
    signupSession.clear();
    // 游客期间的浏览行为登录时服务端已并进账号（server identity/guests.ts）；之后请求只带通行证
    guestSession.clear();
    // 游客看到的数据（收藏 / 关注状态、推荐队列）都是按游客身份算的，换成账号视角重新取
    clearUrqlCache();
    api.setState({ status: 'signedIn', user });
  },
  updateUser: (user) => {
    const current = api.getState();
    if (current.status !== 'signedIn' || current.user?.id !== user.id) return;
    writeJson(storage, KEY_USER, user);
    api.setState({ user });
  },
  signOut: () => {
    const previousUserId = api.getState().user?.id;
    storage.remove(KEY_USER);
    // m1638 logout：有上一个用户 id 时 clearFeedCache(userId)（F6 首页持久化）
    if (previousUserId) clearFeedCache(previousUserId);
    // 本版：自己主页资料的离线兜底一起清（state/profileDataCache）
    if (previousUserId) clearCachedMyProfile(previousUserId);
    // 登出必须连令牌一起清，否则冷启后还能用旧令牌发请求
    tokenStore.clear();
    signupSession.clear();
    // m1638 logout：清 urql 缓存并重建客户端，下一个账号看不到上一个账号的数据
    clearUrqlCache();
    // 本版：Pro 状态和元素 Pro 标按账号不同，一起清（features/pro 看到代数变了会重查）
    useProStore.getState().reset();
    useCreditStore.getState().reset();
    // 内容过滤设置按账号不同：快照和揭开记录一起清，下一个账号登录后重新水合（state/contentFilterStore）
    useContentFilterStore.getState().reset();
    // m1638 setAuthenticated 登出分支同样清掉冷启落点画像（m1639）
    clearKnownLandingProfile();
    api.setState((s) => ({ status: 'signedOut', user: null, signOutCount: s.signOutCount + 1 }));
  },
}));

/** 改头像等场景下更新已存的用户摘要（参考版同样会把资料变化写回会话） */
export function persistSessionUser(user: UserSummary | null) {
  if (user == null) storage.remove(KEY_USER);
  else writeJson(storage, KEY_USER, user);
}

// 拿到登录令牌（登录 / 注册请求已经带着游客身份发出、服务端已并入）就丢掉游客身份：从这一刻起请求按通行证发，
// 查询参数里的「我」（useViewerId）不能还是游客 id，否则 signIn 之前那几个往返（getMe 等）里发出的推荐 / 埋点会被服务端判 FORBIDDEN
tokenStore.subscribe(() => {
  if (tokenStore.refreshInput() != null && guestSession.get() != null) guestSession.clear();
});

/** 没登录时先把游客身份领好（App 启动、回到前台时调；领不到下次再试，见 api/guestSession.ts） */
export async function ensureGuestSession() {
  // 等令牌水合完再判断：水合前 refreshInput 为空，登录用户也会被当成游客
  await tokenStore.whenReady();
  if (useSessionStore.getState().status !== 'signedIn' && tokenStore.refreshInput() == null) await guestSession.ensure();
}

/**
 * 读数据时的「我」：登录用户 id，没登录时是游客 id（api/guestSession.ts）。
 * 查询参数里的 viewerId / currentUserId（判断收藏 / 关注 / 是不是自己的）用它：游客 id 不对应任何账号，判出来都是「没有」；
 * 只该给登录用户的地方（自己的主页、上传、设置）仍用 session.user
 */
export function useViewerId(): string | null {
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const guestId = useGuestSessionStore((s) => s.session?.guestId ?? null);
  return userId ?? guestId;
}

/** useViewerId 的非 hook 版（事件回调、埋点里用） */
export function currentViewerId(): string | null {
  return useSessionStore.getState().user?.id ?? guestSession.get()?.guestId ?? null;
}

/** 已登录（游客为 false） */
export function useIsSignedIn(): boolean {
  return useSessionStore((s) => s.status === 'signedIn');
}
