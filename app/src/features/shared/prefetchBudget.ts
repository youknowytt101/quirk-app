/**
 * 当前网络的随滚动预取预算（2026-12-12，【本版新增】参考版不看网络）。规则在 scrollAheadPrefetch.ts budgetFor。
 */
import { useNetworkState } from 'expo-network';
import { Platform } from 'react-native';

import { budgetFor, type PrefetchBudget, type WebConnection } from './scrollAheadPrefetch';

function webConnection(): WebConnection | null {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
  return (navigator as Navigator & { connection?: WebConnection }).connection ?? null;
}

/** 网络变了跟着变 */
export function usePrefetchBudget(): PrefetchBudget {
  const { type, isConnected } = useNetworkState();
  return budgetFor(type, isConnected, webConnection());
}
