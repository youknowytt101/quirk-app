/**
 * 推送（2026-12-08，参考版 m1566 useAndroidPushNotifications + m2244 usePushNotificationRouting；服务端 server/src/modules/push）。
 *
 * - 渠道：一个 general_v2（参考版同名），名字取 notifications.channelGeneral，换语言时跟着改；服务端发 FCM 时指定这个渠道。
 * - 前台：用户定一律不弹（处理器全返回 false）；系统托盘里的通知只在 App 退到后台 / 没开时由系统显示。
 * - 权限 + 登记：登录状态下请求通知权限（参考版 m1999 RootNavigator 登录后 requestPermissionAndRegister；Android 13 以下不用权限），
 *   有权限就取 FCM 设备令牌登记到服务端（带当前界面语言，服务端按它出文案）；令牌轮换、换语言时重新登记。
 *   拒绝了不再追着要：系统自己记住，之后只能在设置页「推送通知」那行去系统设置开。
 * - 点开：冷启动取最后一次点开的通知，运行中监听点开事件；通知 data.url 是深链，交给 navigation/deepLinking 的 openDeepLink（没登录排队）。
 * - 登出：设置页先调 unregisterPushToken 注销这台设备（服务端 logout 也会按会话删，双保险）。
 *
 * 老安装包（v10 及以前）没有 expo-notifications 原生模块：先 requireOptionalNativeModule 探测，没有就什么都不做，不能静态 import。
 */
import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { deregisterPushToken, registerPushToken } from '@quirk/data/queries/pushTokenQueries';
import { openDeepLink } from '../../navigation/deepLinking';
import { reportDeviceError } from '../../observability/reportDeviceError';
import { useSessionStore } from '@quirk/data/state/session';

/** 参考版 m1566 的渠道 id；服务端 modules/push/fcm.ts ANDROID_CHANNEL_ID 要一致 */
export const ANDROID_CHANNEL_ID = 'general_v2';
/** 参考版 m1566 渠道的灯色 */
const CHANNEL_LIGHT_COLOR = '#343F46';

type NotificationsModule = typeof import('expo-notifications');

/** 这个安装包带不带推送原生模块 */
export function isPushSupported(): boolean {
  return Platform.OS === 'android' && requireOptionalNativeModule('ExpoPushTokenManager') != null;
}

let modulePromise: Promise<NotificationsModule> | null = null;
const loadNotifications = () => (modulePromise ??= import('expo-notifications'));

/** 这台设备最近一次登记成功的令牌（登出时注销用） */
let registeredToken: string | null = null;

async function ensureChannel(N: NotificationsModule, name: string) {
  await N.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name,
    importance: N.AndroidImportance.HIGH,
    lightColor: CHANNEL_LIGHT_COLOR,
    vibrationPattern: [0, 250, 250, 250],
  });
}

const reportPushError = (e: unknown) => reportDeviceError(e, 'push-register');

async function register(token: string, locale: string) {
  await registerPushToken(token, locale);
  registeredToken = token;
}

/** 请求权限（没定过才会弹窗）→ 有权限就登记令牌 */
async function requestPermissionAndRegister(N: NotificationsModule, locale: string) {
  let permission = await N.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await N.requestPermissionsAsync();
  if (!permission.granted) return;
  const { data } = await N.getDevicePushTokenAsync();
  if (typeof data === 'string' && data.length > 0) await register(data, locale);
}

/** 通知点开：取 data.url 交给深链 */
function urlOf(response: { notification: { request: { content: { data?: unknown } } } } | null): string | null {
  const data = response?.notification.request.content.data as Record<string, unknown> | null | undefined;
  const url = data?.url;
  return typeof url === 'string' && url.length > 0 ? url : null;
}

/** 设置页登出前调用：注销这台设备的令牌；失败不挡登出 */
export async function unregisterPushToken(): Promise<void> {
  const token = registeredToken;
  if (token == null) return;
  registeredToken = null;
  await deregisterPushToken(token).catch(() => undefined);
}

/** App 根部挂一次 */
export function usePushNotifications() {
  const { t, i18n } = useTranslation();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const locale = i18n.language;
  const channelName = t('notifications.channelGeneral');
  const supported = isPushSupported();

  // 前台不弹 + 点开跳转（只挂一次）
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    let remove: (() => void) | null = null;
    void loadNotifications().then((N) => {
      if (cancelled) return;
      N.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
      });
      // 冷启动：点通知把 App 拉起来的那一条
      const last = N.getLastNotificationResponse();
      if (last) {
        openDeepLink(urlOf(last));
        N.clearLastNotificationResponse();
      }
      const sub = N.addNotificationResponseReceivedListener((response) => {
        openDeepLink(urlOf(response));
        N.clearLastNotificationResponse();
      });
      remove = () => sub.remove();
    });
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [supported]);

  // 渠道（名字跟语言走）
  useEffect(() => {
    if (!supported) return;
    void loadNotifications()
      .then((N) => ensureChannel(N, channelName))
      .catch((e: unknown) => reportDeviceError(e, 'push-channel'));
  }, [supported, channelName]);

  // 登录后：请求权限并登记；换账号 / 换语言重新登记；令牌轮换时重新登记
  useEffect(() => {
    if (!supported || !signedIn || userId == null) return;
    let cancelled = false;
    let remove: (() => void) | null = null;
    void loadNotifications()
      .then(async (N) => {
        if (cancelled) return;
        const sub = N.addPushTokenListener(({ data }) => {
          if (typeof data === 'string' && data.length > 0) void register(data, locale).catch(reportPushError);
        });
        remove = () => sub.remove();
        await requestPermissionAndRegister(N, locale);
      })
      .catch(reportPushError);
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [supported, signedIn, userId, locale]);
}
