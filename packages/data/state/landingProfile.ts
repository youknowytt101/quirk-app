/**
 * 冷启落点画像（m1639）：MMKV 实例 id `element-count`，键 `numberOfElements` / `userCreatedAt`。
 * 实例 id、键名、阈值都照抄参考版字符串表与闭包常量。
 *
 * - setKnownLandingProfile({ numberOfElements, userCreatedAt })：登录后水合当前用户（m2211）、
 *   注册提交（m3537）时写入；userCreatedAt 解析不出日期就删键。
 * - clearKnownLandingProfile()：登出（m1638 setAuthenticated）时清掉两个键。
 * - shouldLandOnSearch()：两个键都在，且 Date.parse(userCreatedAt) >= 2026-07-10T00:00:00.000Z，
 *   且 numberOfElements < 10。m3167 BottomTabNavigator 用它决定初始标签（见 MainNavigator）。
 */
import { getStorage } from '@quirk/core/storage';

const KEY_ELEMENTS = 'numberOfElements';
const KEY_CREATED_AT = 'userCreatedAt';
/** m1639 闭包常量 slot3：Date.parse('2026-07-10T00:00:00.000Z') */
const LANDING_CUTOFF = Date.parse('2026-07-10T00:00:00.000Z');
/** m1639 闭包常量 slot4 */
const LANDING_MAX_ELEMENTS = 10;

const storage = getStorage('element-count');

export type LandingProfile = { numberOfElements: number; userCreatedAt: string | null };

export function setKnownLandingProfile({ numberOfElements, userCreatedAt }: LandingProfile) {
  storage.set(KEY_ELEMENTS, numberOfElements);
  if (userCreatedAt != null && !Number.isNaN(Date.parse(userCreatedAt))) {
    storage.set(KEY_CREATED_AT, userCreatedAt);
  } else {
    storage.remove(KEY_CREATED_AT);
  }
}

export function clearKnownLandingProfile() {
  storage.remove(KEY_ELEMENTS);
  storage.remove(KEY_CREATED_AT);
}

export function shouldLandOnSearch(): boolean {
  const count = storage.getNumber(KEY_ELEMENTS);
  const createdAt = storage.getString(KEY_CREATED_AT);
  if (count == null || createdAt == null) return false;
  const created = Date.parse(createdAt);
  return !Number.isNaN(created) && created >= LANDING_CUTOFF && count < LANDING_MAX_ELEMENTS;
}
