/**
 * 把 App 自己的能力接给共享包（packages/*）。共享包不知道宿主是谁，这些在第一次渲染、第一个请求之前设好
 * （index.ts 在引 App 之前引这个文件）：
 * - 客户端身份：请求头里的 x-client-name / x-client-version / User-Agent（@quirk/core/clientInfo）
 * - 页面焦点：数据层查询 hook 的 refetchOnFocus 用 react-navigation 的 useFocusEffect（@quirk/core/screenFocus）
 * - 登录失效：刷新令牌被拒或没有刷新令牌时会话登出、回登录页，并提示登录已过期（本版 A-3；原先只清令牌，页面一直报错；以前写在数据层入口里）
 * - 请求失败上报：服务端内部错误等不该发生的失败报给 Sentry（@quirk/data/urql/requestErrorExchange）
 */
import { useFocusEffect } from '@react-navigation/native';
import { Platform } from 'react-native';

import { setClientInfo } from '@quirk/core/clientInfo';
import { setScreenFocusEffect } from '@quirk/core/screenFocus';
import { setAuthFailureHandler, setRequestErrorHandler, setRequestStormHandler } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';
import i18n from '@quirk/i18n';

import { APP_BUILD_NUMBER, APP_VERSION } from '../config/appInfo';
import { captureRequestError, captureWarning } from '../observability/sentry';
import { useToastStore } from '../state/toastStore';

const IS_WEB = Platform.OS === 'web';
const IS_IOS = Platform.OS === 'ios';
const SYSTEM = IS_IOS ? `iPhone; iOS ${String(Platform.Version)}` : `Linux; Android ${String(Platform.Version)}`;

setClientInfo({
  name: IS_WEB ? 'quirk-web' : IS_IOS ? 'quirk-ios' : 'quirk-android',
  version: `${APP_VERSION} (${APP_BUILD_NUMBER})`,
  // 浏览器禁止脚本设置 User-Agent（设了会报错并被忽略），web 不带
  userAgent: IS_WEB ? undefined : `Quirk/${APP_VERSION} (${SYSTEM}) Build/${APP_BUILD_NUMBER}`,
});

setScreenFocusEffect(useFocusEffect);

setRequestErrorHandler(({ error, ...tags }) => captureRequestError(error, tags));

setRequestStormHandler(({ operation, ...extra }) => {
  if (__DEV__) console.error(`[请求风暴] ${operation} ${extra.windowMs}ms 内发了 ${extra.count} 次，检查是不是陷进了重拉循环`);
  captureWarning(`请求风暴 ${operation}`, { tags: { operation }, extra });
});

setAuthFailureHandler(() => {
  const session = useSessionStore.getState();
  if (session.status !== 'signedIn') return;
  session.signOut();
  useToastStore.getState().showInfo({ text: i18n.t('auth.sessionExpired') });
});
