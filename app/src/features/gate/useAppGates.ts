/**
 * m539 AppContent 里的两道门：
 * - useRequiredAppUpdate（m1359）：查最低版本（参考版 MinimalAppVersion network-only，回前台、重新联网时再查），
 *   isAppOutdated(当前版本, 最低版本) 为真就要求更新（RequiredUpdateGate 换成 UpdateVersionPage）。
 *   本版（Q-11）最低版本跟远程开关一起由 GetAppConfig 下发：启动时、每次回前台、断网恢复后（useRunOnReconnect，m1360）
 *   调 repositories.flags.refresh()。
 * - useIsMaintenanceEnabled（m3239）：开关就绪后 enable_maintenance || android_enable_maintenance_page。
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { APP_VERSION } from '../../config/appInfo';
import { repositories } from '@quirk/data';
import { isMaintenanceEnabled } from '@quirk/data/repositories/FeatureFlagRepository';
import { useAppConfigStore } from '@quirk/data/state/appConfigStore';
import { isAppOutdated } from '@quirk/core/appVersion';
import { useRunOnReconnect } from '../../utils/useRunOnReconnect';

function refreshConfig() {
  repositories.flags.refresh().catch(() => undefined);
}

export function useRequiredAppUpdate(): boolean {
  useEffect(() => {
    refreshConfig();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshConfig();
    });
    return () => sub.remove();
  }, []);
  useRunOnReconnect(refreshConfig);
  const minimal = useAppConfigStore((s) => s.minimalAppVersion);
  return isAppOutdated(APP_VERSION, minimal);
}

export function useIsMaintenanceEnabled(): boolean {
  const ready = useAppConfigStore((s) => s.ready);
  // 订阅 flags，开关变了跟着重画（取值仍经仓储）
  useAppConfigStore((s) => s.flags);
  return ready && isMaintenanceEnabled(repositories.flags);
}
