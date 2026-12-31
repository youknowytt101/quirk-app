/**
 * 首次落点实验（m3187）：MMKV 实例 id `first-landing-experiment`，键是 userId，值 'explore' / 'search'。
 *
 * - assignFirstLandingExperiment(userId)：注册完成（m3633 completeOnboarding）时调用。先删该用户旧值；
 *   远程 flag `android_enable_experiment_first_landing`（默认 false）关着就什么都不做；
 *   开着则 Math.random() < 0.5 分到 'search'，否则 'explore'，写入并上报用户属性
 *   experiment_first_landing / _assigned_at（本版没有埋点，不上报）。
 * - isInExploreLandingArm(userId)：flag 开着且该用户的值是 'explore'。
 *
 * m3167 里：命中 shouldLandOnSearch 的新用户落在 Explore 标签；**不在** explore 组时（含 flag 关着的默认情况）
 * 还会在 useLayoutEffect 里 push 一次 Search。flag 由调用方从 FeatureFlagRepository 读出后传进来。
 */
import { getStorage } from '@quirk/core/storage';

const storage = getStorage('first-landing-experiment');

export function assignFirstLandingExperiment(userId: string | null | undefined, flagEnabled: boolean) {
  if (userId == null) return;
  storage.remove(userId);
  if (!flagEnabled) return;
  storage.set(userId, Math.random() < 0.5 ? 'search' : 'explore');
}

export function isInExploreLandingArm(userId: string | null | undefined, flagEnabled: boolean): boolean {
  if (userId == null || !flagEnabled) return false;
  return storage.getString(userId) === 'explore';
}
