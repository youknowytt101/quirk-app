/**
 * 注册中的用户（KI-60）：m3641 密码页继续时调 m3537 createIncompleteSignupSession——Register{email,password}
 * 拿令牌（applySessionTokens）后 fetchCurrentUser，之后年龄 / 性别（m3587 SetAge / SetGender）、兴趣（m2760 SelectTopics）、
 * 最后的 submitSignup（UpdateProfile / Onboard）都带这个用户 id。
 * 参考版存在 auth store 的 currentUser 里；本版 session store 一有 user 就切到主栈（RootNavigator），
 * 所以注册完成（兴趣页 signIn）之前的用户 id 放这里，currentUserId() 在没有登录用户时回落到它。
 * 落盘（m1741 断点续用）：参考版令牌与 onboardingEntryRoute（setCachedOnboardingEntryRoute）都会落盘，冷启后按资料续上这次注册。
 * 本版把注册中的用户 id 和最近停留的引导路由存在 replica-session 的 pendingSignup 键（不含令牌）。
 */
import { getStorage, readJson, writeJson } from '@quirk/core/storage';

type PendingSignup = { userId: string; lastRoute: string | null };

const storage = getStorage('replica-session');
const KEY = 'pendingSignup';
let pending: PendingSignup | null = readJson<PendingSignup>(storage, KEY) ?? null;

function persist() {
  if (pending == null) storage.remove(KEY);
  else writeJson(storage, KEY, pending);
}

export const signupSession = {
  get: (): string | null => pending?.userId ?? null,
  set(userId: string) {
    pending = { userId, lastRoute: pending?.userId === userId ? pending.lastRoute : null };
    persist();
  },
  /** 上次停留的引导路由（原 cachedOnboardingEntryRoute） */
  getLastRoute: (): string | null => pending?.lastRoute ?? null,
  setLastRoute(route: string) {
    if (pending == null || pending.lastRoute === route) return;
    pending = { ...pending, lastRoute: route };
    persist();
  },
  clear() {
    pending = null;
    persist();
  },
};
