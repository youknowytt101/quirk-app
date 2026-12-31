/**
 * 【本版新增】GetAppConfig 的结果 → 本地快照（纯函数，node 单测用）。
 * 只收前端认识的键、类型对得上的值；其余丢掉（服务端多下发的键不影响老版本 App）。
 */
import { BOOLEAN_FLAG_DEFAULTS } from '../models/flags';
import type { AppConfigSnapshot } from '../state/appConfigStore';

export type GetAppConfigData = {
  appConfig: {
    flags: { key: string; boolValue: boolean | null; numberValue: number | null }[];
    minimalAppVersion: string | null;
    /** 本版 2026-12-11：服务端现在发热更新的 runtime 和那份发布的时间（ISO） */
    updateRuntimeVersion?: string | null;
    updatePublishedAt?: string | null;
  };
  minimalAppVersion: string | null;
};

const NUMBER_KEYS = new Set(['android_for_you_return_refresh_seconds']);

export function mapAppConfig(data: GetAppConfigData): AppConfigSnapshot {
  const flags: Record<string, boolean | number> = {};
  for (const f of data.appConfig.flags) {
    if (f.key in BOOLEAN_FLAG_DEFAULTS && typeof f.boolValue === 'boolean') flags[f.key] = f.boolValue;
    else if (NUMBER_KEYS.has(f.key) && typeof f.numberValue === 'number' && Number.isFinite(f.numberValue)) flags[f.key] = f.numberValue;
  }
  return {
    flags,
    minimalAppVersion: data.minimalAppVersion ?? data.appConfig.minimalAppVersion ?? null,
    updateRuntimeVersion: data.appConfig.updateRuntimeVersion ?? null,
    updatePublishedAt: data.appConfig.updatePublishedAt ?? null,
  };
}
