/**
 * 断网恢复后跑一次回调（m1360 useRunOnReconnect；离线判定m1330 isOfflineNetworkState）。
 *
 * 参考版：
 * - useRunOnReconnect(callback, enabled = true)：{ isConnected, isInternetReachable } = expo-network useNetworkState()（m1322）
 * - effect 依赖 [enabled, isConnected, isInternetReachable]：offline = isOfflineNetworkState({ isConnected, isInternetReachable })；
 *   enabled 且上一次（ref）是离线、这一次 offline === false 才跑 callback；之后 ref = offline
 * - isOfflineNetworkState(state) = state?.isConnected === false（isInternetReachable 不参与判定）
 * - callback 经 useEffectEvent，身份变了不重跑 effect
 */
import { useNetworkState } from 'expo-network';
import { useEffect, useRef } from 'react';

import { useEffectEvent } from '@quirk/core/useEffectEvent';

type NetworkLike = { isConnected?: boolean | null; isInternetReachable?: boolean | null } | null | undefined;

/** m1330 */
export function isOfflineNetworkState(state: NetworkLike): boolean {
  return state?.isConnected === false;
}

/** m1360 effect 里的判定：上一次离线、这一次在线 */
export function shouldRunOnReconnect(enabled: boolean, wasOffline: boolean, offline: boolean): boolean {
  return enabled && wasOffline && offline === false;
}

export function useRunOnReconnect(callback: () => void, enabled = true) {
  const { isConnected, isInternetReachable } = useNetworkState();
  const run = useEffectEvent(callback);
  const wasOffline = useRef(false);
  useEffect(() => {
    const offline = isOfflineNetworkState({ isConnected, isInternetReachable });
    const shouldRun = shouldRunOnReconnect(enabled, wasOffline.current, offline);
    wasOffline.current = offline;
    if (shouldRun) run();
  }, [enabled, isConnected, isInternetReachable]);
}
