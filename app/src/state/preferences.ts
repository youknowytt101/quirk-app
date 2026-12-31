/**
 * 本地偏好（m643：设置页 Haptics / Appearance 弹层切的那两项）。
 *
 * 6b 取证（订正批 2 的「待确认」）：参考版这两项**就在 MMKV 里** —— m643 依赖 m554 `createMMKV`，
 * 实例 id `preferences`，键 `preferredAppearance` / `hapticsEnabled`（同实例还有 `preferredLanguage` /
 * `hasSeenIntro` / `lastOnboardingReviewUserId`，本版暂未用到）。批 2 统计的「15 个 MMKV 使用者」漏了 m643。
 * 本版改用同名实例与键；批 2 时存在 `replica-preferences`（键 `hapticsEnabled` / `appearance`）的旧值会迁移一次。
 *
 * - getPreferredAppearance：只认 'light' / 'dark' / 'system'，其余（含没存过）按 'system'
 * - getIsHapticsEnabled：`getBoolean(key) !== false`，没存过算开
 *
 * 外观怎么生效（6b，KI-16）：
 * - m761 createAppearanceTransitionController.apply：选 light / dark → 关 Unistyles adaptiveThemes，
 *   在下一帧（requestAnimationFrame）里若当前 themeName 不同就 setTheme；选 system → 取消还没执行的那一帧、
 *   打开 adaptiveThemes（跟随系统）。
 * - m618（= 本版 theme/unistyles.ts）：StyleSheet.configure 之后立刻 applyPreferredAppearance(存的值)，
 *   再 initAppearanceStalenessGuard()。
 * - m762 createStalenessNudgeController + m643 initAppearanceStalenessGuard：偏好是 system 时监听系统外观变化，
 *   之后每 250ms 查一次（最多再查 4 次），等 Unistyles 当前主题与系统一致（或系统值取不到）时，
 *   用 updateTheme 把当前主题原样重提交一次，刷新残留的旧样式。
 * - m3013 applyAppearance：设置页选中后先 apply 再存。
 */
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import { UnistylesRuntime } from 'react-native-unistyles';

import { getStorage } from '@quirk/core/storage';

import { syncPageAppearance } from './pageAppearance';

/** 外观：跟随系统 / 常亮 / 常暗（原设置页 Appearance 弹层，m3010 选项顺序 system / light / dark） */
export type AppearancePreference = 'system' | 'light' | 'dark';

type Preferences = { hapticsEnabled: boolean; appearance: AppearancePreference };

// m643
const storage = getStorage('preferences');
const KEY_APPEARANCE = 'preferredAppearance';
const KEY_HAPTICS = 'hapticsEnabled';

/** 批 2 时本版自取的实例与键；只用来迁移一次旧值 */
function migrateLegacyPreferences() {
  const legacy = getStorage('replica-preferences');
  if (storage.getString(KEY_APPEARANCE) === undefined) {
    const appearance = legacy.getString('appearance');
    if (appearance !== undefined) storage.set(KEY_APPEARANCE, appearance);
  }
  if (storage.getBoolean(KEY_HAPTICS) === undefined) {
    const haptics = legacy.getBoolean('hapticsEnabled');
    if (haptics !== undefined) storage.set(KEY_HAPTICS, haptics);
  }
  legacy.remove('appearance');
  legacy.remove('hapticsEnabled');
}

migrateLegacyPreferences();

/** m643 getPreferredAppearance */
export function getPreferredAppearance(): AppearancePreference {
  const raw = storage.getString(KEY_APPEARANCE);
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

/** m643 getIsHapticsEnabled */
function getIsHapticsEnabled() {
  return storage.getBoolean(KEY_HAPTICS) !== false;
}

let state: Preferences = {
  hapticsEnabled: getIsHapticsEnabled(),
  appearance: getPreferredAppearance(),
};

// ---- m761 createAppearanceTransitionController ----
let pendingFrame: number | null = null;
let pendingTheme: 'light' | 'dark' | null = null;

/** m643 applyPreferredAppearance → m761 apply */
export function applyPreferredAppearance(appearance: AppearancePreference) {
  if (appearance !== 'system') {
    if (UnistylesRuntime.hasAdaptiveThemes) UnistylesRuntime.setAdaptiveThemes(false);
    pendingTheme = appearance;
    if (pendingFrame == null) {
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = null;
        const next = pendingTheme;
        pendingTheme = null;
        if (next != null && UnistylesRuntime.themeName !== next) UnistylesRuntime.setTheme(next);
      });
    }
    return;
  }
  if (pendingFrame != null) cancelAnimationFrame(pendingFrame);
  pendingFrame = null;
  pendingTheme = null;
  if (!UnistylesRuntime.hasAdaptiveThemes) UnistylesRuntime.setAdaptiveThemes(true);
}

// ---- m762 createStalenessNudgeController + m643 initAppearanceStalenessGuard ----
const NUDGE_DELAY_MS = 250;
const NUDGE_MAX_RETRIES = 4;
let nudgeTimer: ReturnType<typeof setTimeout> | null = null;
let nudgeRetries = 0;
let guardInstalled = false;

/** m643 getColorScheme：只认 light / dark，其余为 null */
function getOsColorScheme(): 'light' | 'dark' | null {
  const scheme = Appearance.getColorScheme();
  return scheme === 'light' || scheme === 'dark' ? scheme : null;
}

/** m643 recommitActiveTheme：updateTheme(当前主题, t => ({ ...t })) */
function recommitActiveTheme() {
  const name = UnistylesRuntime.themeName;
  if (name == null) return;
  UnistylesRuntime.updateTheme(name, (theme) => ({ ...theme }));
}

function onNudgeTimerFire() {
  nudgeTimer = null;
  if (getPreferredAppearance() !== 'system') return;
  const scheme = getOsColorScheme();
  if (scheme == null || UnistylesRuntime.themeName === scheme) {
    recommitActiveTheme();
    return;
  }
  if (nudgeRetries <= 0) return;
  nudgeRetries -= 1;
  nudgeTimer = setTimeout(onNudgeTimerFire, NUDGE_DELAY_MS);
}

function onOsAppearanceChange() {
  if (getPreferredAppearance() !== 'system') return;
  nudgeRetries = NUDGE_MAX_RETRIES;
  if (nudgeTimer != null) clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(onNudgeTimerFire, NUDGE_DELAY_MS);
}

/** m643 initAppearanceStalenessGuard：只装一次 */
export function initAppearanceStalenessGuard() {
  if (guardInstalled) return;
  guardInstalled = true;
  Appearance.addChangeListener(onOsAppearanceChange);
}

const listeners = new Set<() => void>();

export const preferencesStore = {
  get: () => state,
  set(patch: Partial<Preferences>) {
    // m3013 applyAppearance：先 applyPreferredAppearance，再 setPreferredAppearance
    if (patch.appearance !== undefined && patch.appearance !== state.appearance) {
      applyPreferredAppearance(patch.appearance);
    }
    state = { ...state, ...patch };
    if (patch.hapticsEnabled !== undefined) storage.set(KEY_HAPTICS, patch.hapticsEnabled);
    if (patch.appearance !== undefined) {
      storage.set(KEY_APPEARANCE, patch.appearance);
      syncPageAppearance();
    }
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useHapticsEnabled() {
  return useSyncExternalStore(preferencesStore.subscribe, () => preferencesStore.get().hapticsEnabled);
}

export function useAppearance() {
  return useSyncExternalStore(preferencesStore.subscribe, () => preferencesStore.get().appearance);
}
