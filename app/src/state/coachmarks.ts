/**
 * 引导提示（coachmark）完成状态，对应m2644。
 * 参考版用 MMKV 实例 id 'feature-discovery'，键 'coachmarks.completed.holdToSave' /
 * 'coachmarks.completed.swipeUpForSimilar'，并有一份从旧键
 * '.hasCompletedFeedHoldToSaveHint' / '.hasCompletedViewerSimilarHint' 的迁移逻辑
 * （迁移完成标记 'coachmarks.legacyMigrationComplete'，旧键前缀 'featureDiscovery.'）。
 * 实例 id、新键名、迁移标记名都照抄参考版字符串表。
 *
 * **待确认**：旧键的完整拼法（前缀 'featureDiscovery.' 与 '.hasCompletedFeedHoldToSaveHint'
 * 之间是否还有一段）没从静态分析里读出来，这里按 `featureDiscovery.hasCompletedFeedHoldToSaveHint`
 * 拼。本版是新装的 App，不会真的有旧键，迁移这段只是为了和参考版结构一致。
 *
 * 批 2 起改为持久化：重启 App 后完成状态保留（参考版同样保留）。
 * swipeUpForSimilar（上滑看相似的引导）2026-12-24 随图片页重做去掉：图片页下面不再有相似内容。
 * 参考版 completeCoachmark('holdToSave') 由 m2643 useElementMoveLongPress 在长按格子时调用，
 * 批 3 起本版在 For You 长按格子时调用（features/home/ForYouFeed.tsx handleItemLongPress）。
 */
import { useSyncExternalStore } from 'react';

import { getStorage } from '@quirk/core/storage';

export type CoachmarkKey = 'holdToSave';

const storage = getStorage('feature-discovery');

const STORAGE_KEYS: Record<CoachmarkKey, string> = {
  holdToSave: 'coachmarks.completed.holdToSave',
};

const LEGACY_MIGRATION_KEY = 'coachmarks.legacyMigrationComplete';
const LEGACY_KEYS: Record<CoachmarkKey, string> = {
  holdToSave: 'featureDiscovery.hasCompletedFeedHoldToSaveHint',
};

/** m2644 的旧键迁移：只跑一次，迁完写 legacyMigrationComplete */
function migrateLegacyKeys() {
  if (storage.getBoolean(LEGACY_MIGRATION_KEY) === true) return;
  (Object.keys(LEGACY_KEYS) as CoachmarkKey[]).forEach((key) => {
    if (storage.getBoolean(LEGACY_KEYS[key]) === true) {
      storage.set(STORAGE_KEYS[key], true);
      storage.remove(LEGACY_KEYS[key]);
    }
  });
  storage.set(LEGACY_MIGRATION_KEY, true);
}

migrateLegacyKeys();

const completed: Record<CoachmarkKey, boolean> = {
  holdToSave: storage.getBoolean(STORAGE_KEYS.holdToSave) ?? false,
};

const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** m2644 getCoachmarkCompleted */
export function getCoachmarkCompleted(key: CoachmarkKey) {
  return completed[key];
}

/** m2644 completeCoachmark：已完成则不重复通知 */
export function completeCoachmark(key: CoachmarkKey) {
  if (completed[key] === true) return;
  completed[key] = true;
  storage.set(STORAGE_KEYS[key], true);
  emitChange();
}

/** m2644 resetCoachmarks */
export function resetCoachmarks() {
  (Object.keys(completed) as CoachmarkKey[]).forEach((key) => {
    completed[key] = false;
    storage.remove(STORAGE_KEYS[key]);
  });
  emitChange();
}

/** m2644 useCoachmarkCompleted（useSyncExternalStore 订阅） */
export function useCoachmarkCompleted(key: CoachmarkKey) {
  return useSyncExternalStore(subscribe, () => completed[key]);
}
