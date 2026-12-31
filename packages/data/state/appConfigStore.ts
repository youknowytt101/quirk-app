/**
 * 【本版新增】远程开关快照（Q-11：后端出 /config；对应参考版 OpenFeature 的本地快照 + MinimalAppVersion 查询结果）。
 * - flags：服务端下发的开关（没下发的键用 models/flags 的默认值）
 * - minimalAppVersion：低于它要求更新（m1359 useRequiredAppUpdate）
 * - updateRuntimeVersion / updatePublishedAt（本版 2026-12-11）：服务端现在发热更新的 runtime 和发布时间；
 *   安装包收不到热更新时提示去官网下新版（app features/gate/useStaleInstallPrompt）
 * - ready：拉到过一次（或读到了上次的本地快照）。参考版维护页要等 OpenFeature 状态 READY 才判断（m3239 useIsMaintenanceEnabled）
 * 写入方是 FeatureFlagRepository.refresh；页面用选择器订阅，开关变了跟着重画。
 */
import { createStore } from '@quirk/core/createStore';

export type AppConfigSnapshot = {
  flags: Record<string, boolean | number>;
  minimalAppVersion: string | null;
  /** 上次的本地快照里可能没有（老版本存的），按 null 处理 */
  updateRuntimeVersion?: string | null;
  updatePublishedAt?: string | null;
};

type AppConfigState = AppConfigSnapshot & {
  ready: boolean;
  apply: (snapshot: AppConfigSnapshot) => void;
};

export const useAppConfigStore = createStore<AppConfigState>((api) => ({
  flags: {},
  minimalAppVersion: null,
  updateRuntimeVersion: null,
  updatePublishedAt: null,
  ready: false,
  apply: (snapshot) => api.setState({ ...snapshot, ready: true }),
}));
