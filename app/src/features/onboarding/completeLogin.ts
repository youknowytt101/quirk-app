/**
 * 拿到令牌之后的收尾（m2211 completeLogin / finalizeDesktopOnlySession），入口页（登录、注册）和重置密码页（m2272）共用：
 * - 取当前用户；同时写冷启落点画像（m1639），要在切主栈前写好，Tab 初始路由读它
 * - 新注册的号：分配首次落点实验（m3633 completeOnboarding → m3187）
 * - 账号带认证主页（合作方）→ 不进应用：清令牌，返回 'desktopOnly'，由调用方把引导栈带到 OpenDesktop（m3640）
 * - 其余 → beforeSignIn（调用方要先收起自己的页面时用）→ signIn，RootNavigator 随之切到主栈
 * 取资料失败往外抛，调用方提示重试。
 */
import { repositories, signupSession, tokenStore } from '@quirk/data';
import { assignFirstLandingExperiment } from '../../state/firstLandingExperiment';
import { setKnownLandingProfile } from '@quirk/data/state/landingProfile';
import { useSessionStore } from '@quirk/data/state/session';

export async function completeLogin(options: { beforeSignIn?: () => void; newAccount?: boolean } = {}): Promise<'signedIn' | 'desktopOnly'> {
  const me = await repositories.feed.getMe();
  setKnownLandingProfile(await repositories.feed.getMyLandingProfile());
  if (me.hasVerifiedProfile) {
    // 先让服务端吊销这一组（web 版的刷新令牌在 httpOnly cookie 里，本地清不掉，要服务端清）；失败不挡流程
    await repositories.auth.logout().catch(() => {});
    tokenStore.clear();
    signupSession.clear();
    return 'desktopOnly';
  }
  if (options.newAccount) assignFirstLandingExperiment(me.id, repositories.flags.getBoolean('android_enable_experiment_first_landing'));
  options.beforeSignIn?.();
  useSessionStore.getState().signIn(me);
  return 'signedIn';
}
