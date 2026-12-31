/**
 * 【本版新增】自己主页资料的持久化（FRONTEND_PAID_PLAN 批 4「离线首屏」）：
 * 弱网 / 离线冷启动时主页先显示上次的资料，再等网络刷新（首页 For You / Following 的持久化是参考版就有的 F6，见 feedDataCache）。
 *
 * MMKV 实例 `profile-data-cache`，键 `my-profile-v1-<userId>`，值是 GetUserProfile 的 `user`（DTO JSON），无 TTL。
 * 只存自己的（别人的主页不存）；登出时清掉上一个用户的（session.signOut）。
 */
import { getStorage } from '@quirk/core/storage';

const storage = () => getStorage('profile-data-cache');
const keyOf = (userId: string) => `my-profile-v1-${userId}`;

export function saveCachedMyProfile(userId: string, user: unknown) {
  storage().set(keyOf(userId), JSON.stringify(user));
}

export function readCachedMyProfile<T>(userId: string): T | null {
  try {
    const raw = storage().getString(keyOf(userId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearCachedMyProfile(userId: string) {
  storage().remove(keyOf(userId));
}
