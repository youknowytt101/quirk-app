/**
 * 【本版新增，2026-11-26 用户要求】新装的 APK 第一次打开就是最新版。
 *
 * app.json 的 updates.fallbackToCacheTimeout 是 0：启动时原生在后台查 / 下热更新，这次先跑安装包内置的 JS，
 * 下完要等下一次冷启动才生效。官网下载的 APK 内置 JS 停在打包那天，新用户第一次打开看到的是旧版。
 * 改 fallbackToCacheTimeout 会改原生指纹（runtimeVersion），已装的包就收不到热更新了，所以在 JS 里做：
 *
 * 只在「这次跑的是安装包内置 JS」（Updates.isEmbeddedLaunch）时，启动遮罩不退场，等原生那次启动检查的结果：
 * - 有新版并已下载（isUpdatePending）→ 立刻 reloadAsync，换成最新 JS（遮罩一直盖着，用户看不到旧版）；
 * - 没有新版 / 检查或下载出错 / 超过 EMBEDDED_UPDATE_WAIT_MS → 放行，照旧用内置 JS（下载完的更新下次启动生效）。
 * 已经跑着热更新 JS 的启动（绝大多数启动）不等，行为和原来一样。开发包（__DEV__）、没开 expo-updates 时直接放行。
 * iOS 也直接放行：热更新只发安卓（server updates.ts UPDATE_PLATFORMS），等一次必然没有结果。
 */
import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

/** 最多等多久（检查 + 下载）。网慢时宁可先用内置 JS，也不能一直卡在启动遮罩上 */
const EMBEDDED_UPDATE_WAIT_MS = 20_000;

const shouldWait = !__DEV__ && Platform.OS !== 'ios' && Updates.isEnabled && Updates.isEmbeddedLaunch;

/** 返回 true 表示可以放行（启动遮罩可以退场） */
export function useEmbeddedLaunchUpdate(): boolean {
  const { isChecking, isDownloading, isUpdateAvailable, isUpdatePending, checkError, downloadError, lastCheckForUpdateTimeSinceRestart } = Updates.useUpdates();
  const [timedOut, setTimedOut] = useState(false);
  const reloading = useRef(false);

  useEffect(() => {
    if (!shouldWait) return;
    const timer = setTimeout(() => setTimedOut(true), EMBEDDED_UPDATE_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!shouldWait || timedOut || !isUpdatePending || reloading.current) return;
    reloading.current = true;
    Updates.reloadAsync().catch(() => {
      // 重载失败就放行，用内置 JS 继续跑
      setTimedOut(true);
    });
  }, [isUpdatePending, timedOut]);

  if (!shouldWait || timedOut) return true;
  if (checkError || downloadError) return true;
  if (isUpdatePending) return false; // 正在 reload
  // 原生启动检查已经跑完、没有可用更新
  const checked = lastCheckForUpdateTimeSinceRestart !== undefined;
  return checked && !isChecking && !isDownloading && !isUpdateAvailable;
}
