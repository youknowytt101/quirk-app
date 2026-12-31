/**
 * 【本版 2026-12-11】安装包收不到热更新时，提示去官网下载新版（用户要求，可关闭的弹窗）。
 *
 * runtime 是原生指纹：原生一变，旧安装包就收不到新 JS（热更新只发最新官网包的 runtime，quirk-ops release.md）。
 * 服务端 GetAppConfig 下发现在发热更新的 runtime 和发布时间（server modules/updates currentRelease），
 * 本机 runtime 对不上、且那份发布比本机在跑的 JS 新（判断见 @quirk/core/appVersion isStaleInstall）就弹一次：
 * 「以后再说」关掉，「去下载」打开官网下载页。每次冷启动最多弹一次；开发包、网页版、没开 expo-updates 不弹。
 * iOS 不弹：服务端下发的是安卓那份的 runtime（GetAppConfig 写死 platform android），下载页给的也是 APK。
 * 和 UpdateVersionPage（按 minimalAppVersion 强制盖住整个 App）是两回事：这里不拦使用。
 */
import * as Updates from 'expo-updates';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';

import { isStaleInstall } from '@quirk/core/appVersion';
import { DOWNLOAD_URL } from '@quirk/core/links';
import { useAppConfigStore } from '@quirk/data/state/appConfigStore';
import { appAlert } from '../../components/AppAlert';

function localInstall() {
  if (__DEV__ || Platform.OS === 'ios' || !Updates.isEnabled || !Updates.runtimeVersion) return null;
  return { runtimeVersion: Updates.runtimeVersion, runningCreatedAt: Updates.createdAt ?? null };
}

/** enabled：启动遮罩退场、没有被强制更新 / 维护页盖住时才弹 */
export function useStaleInstallPrompt(enabled: boolean) {
  const { t } = useTranslation();
  const runtimeVersion = useAppConfigStore((s) => s.updateRuntimeVersion);
  const publishedAt = useAppConfigStore((s) => s.updatePublishedAt);
  const shownRef = useRef(false);
  useEffect(() => {
    if (!enabled || shownRef.current) return;
    if (!isStaleInstall(localInstall(), { runtimeVersion, publishedAt })) return;
    shownRef.current = true;
    appAlert(t('staleInstall.title'), t('staleInstall.message'), [
      { text: t('staleInstall.later'), style: 'cancel' },
      { text: t('staleInstall.download'), onPress: () => Linking.openURL(DOWNLOAD_URL).catch(() => undefined) },
    ]);
  }, [enabled, runtimeVersion, publishedAt, t]);
}
