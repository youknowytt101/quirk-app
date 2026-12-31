/**
 * For You / Following 首页数据持久化（m1734，S6 / F6）。
 *
 * MMKV 实例 `feed-data-cache`，键 `for-you-data-v4-<userId>` / `following-data-v4-<userId>`，值是 GraphQL `data` 的 JSON，无 TTL。
 * - readCached*：取不到或 JSON 坏了返回 null；Following 另过 isValidFollowingFeedCache
 *   （followingTimeline 存在且每条 items 都有 element，否则 null；2026-12-21 前按组存的老缓存在这里被判无效）
 * - clearFeedCache(userId)：这个用户的键都删（m1638 logout 时对上一个用户调）
 * - 话题频道（本版 2026-12-09，和推荐对齐）：键 `channel-data-v4-<userId>-<频道 key>`，存 channelElements 的首屏
 */
import { getStorage } from '@quirk/core/storage';

const storage = () => getStorage('feed-data-cache');
const CACHE_VERSION = 'v4';

export const getForYouCacheKey = (userId: string) => `for-you-data-${CACHE_VERSION}-${userId}`;
export const getFollowingCacheKey = (userId: string) => `following-data-${CACHE_VERSION}-${userId}`;
const channelCachePrefix = (userId: string) => `channel-data-${CACHE_VERSION}-${userId}-`;
export const getChannelCacheKey = (userId: string, channel: string) => `${channelCachePrefix(userId)}${channel}`;

function readJsonOrNull<T>(key: string): T | null {
  try {
    const raw = storage().getString(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveCachedForYouData(userId: string, data: unknown) {
  storage().set(getForYouCacheKey(userId), JSON.stringify(data));
}

export function clearCachedForYouData(userId: string) {
  storage().remove(getForYouCacheKey(userId));
}

export function readCachedForYouData<T>(userId: string): T | null {
  return readJsonOrNull<T>(getForYouCacheKey(userId));
}

export function saveCachedFollowingData(userId: string, data: unknown) {
  storage().set(getFollowingCacheKey(userId), JSON.stringify(data));
}

export function clearCachedFollowingData(userId: string) {
  storage().remove(getFollowingCacheKey(userId));
}

type FollowingCacheShape = { followingTimeline?: { items: { element?: unknown }[] } | null } | null;

/** 原 isValidFollowingFeedCache */
export function isValidFollowingFeedCache(data: FollowingCacheShape) {
  return Boolean(data?.followingTimeline?.items.every((item) => item.element != null));
}

export function readCachedFollowingData<T>(userId: string): T | null {
  try {
    const data = readJsonOrNull<FollowingCacheShape>(getFollowingCacheKey(userId));
    return isValidFollowingFeedCache(data) ? (data as T) : null;
  } catch {
    return null;
  }
}

export function saveCachedChannelData(userId: string, channel: string, data: unknown) {
  storage().set(getChannelCacheKey(userId, channel), JSON.stringify(data));
}

export function clearCachedChannelData(userId: string, channel: string) {
  storage().remove(getChannelCacheKey(userId, channel));
}

export function readCachedChannelData<T>(userId: string, channel: string): T | null {
  return readJsonOrNull<T>(getChannelCacheKey(userId, channel));
}

export function clearFeedCache(userId: string) {
  storage().remove(getForYouCacheKey(userId));
  storage().remove(getFollowingCacheKey(userId));
  const prefix = channelCachePrefix(userId);
  for (const key of storage().getAllKeys()) if (key.startsWith(prefix)) storage().remove(key);
}
