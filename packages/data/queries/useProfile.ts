/**
 * 主页资料查询（S4 子批 16：m3100 useProfile + m3332 的关注者头像预览）。
 *
 * m3100 useProfile({ userId, username, skip })：
 * - currentUserId = normalizeId(登录用户 id)；targetUserId = normalizeId(userId)，没给就是当前用户
 * - GetUserProfile({ userId: targetUserId, currentUserId }) cache-and-network，没有 targetUserId 暂停
 * - GetBlockedUsers({ userId: currentUserId }) cache-and-network，没登录或看自己时暂停
 * - refetch：两个查询各 network-only 重发一次（看自己时拉黑列表那份直接 resolve），Promise.all
 * - 返回 profile / loading / error / isMyProfile / currentUserId / targetUserId / refetch（本版另加 notFound）
 * 本版没做：username 解析（GetUserProfileByUsername，network-only）——本版路由只带 userId，deep link 没有按用户名进主页。
 * 待确认：拉黑列表那份的暂停条件，字节码里是 `!currentUserId || r4`，r4 按上下文是 isMyProfile。
 *
 * 本版新增（FRONTEND_PAID_PLAN 批 4）：自己的资料拿到后存 MMKV（state/profileDataCache），
 * 查询还没有数据时（冷启动、离线）先用上次存的，网络回来后照常用新数据。别人的不存。
 *
 * m3332 另用 useFollowers({ userId: targetUserId, skip: !targetUserId, pageSize: 3 }) 取关注者，m3316 叠放前 3 个的头像。
 */
import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from 'urql';

import { readCachedMyProfile, saveCachedMyProfile } from '../state/profileDataCache';

import { GetBlockedUsersDocument, GetUserProfileDocument } from '../api/documents';
import { mapProfileDetails, type ProfileDto } from '../api/mappers';
import type { ProfileDetails } from '../models/profile';
import { queryOnce } from '../urql/query';
import { useViewerId } from '../state/session';
import { useFollowers } from './connectionsQueries';

/** m3332 关注者预览条数 */
const FOLLOWER_PREVIEW_COUNT = 3;

/** m1731 normalizeId */
function normalizeId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return value != null ? String(value).trim() : '';
}

type UserProfileData = { user?: ProfileDto | null };

export function useProfile({
  userId,
  skip = false,
  withFollowerPreview = false,
}: { userId?: string | null; skip?: boolean; withFollowerPreview?: boolean } = {}) {
  const currentUserId = normalizeId(useViewerId());
  const requestedId = normalizeId(userId);
  const targetUserId = requestedId.length > 0 ? requestedId : currentUserId;
  const isMyProfile = requestedId.length === 0 || requestedId === currentUserId;

  const profileVariables = useMemo(
    () => ({ userId: targetUserId, currentUserId: currentUserId.length > 0 ? currentUserId : undefined }),
    [targetUserId, currentUserId],
  );
  const [profileResult] = useQuery<UserProfileData>({
    query: GetUserProfileDocument,
    variables: profileVariables,
    pause: targetUserId.length === 0 || skip,
    requestPolicy: 'cache-and-network',
  });

  const blockedVariables = useMemo(() => ({ userId: currentUserId }), [currentUserId]);
  useQuery({
    query: GetBlockedUsersDocument,
    variables: blockedVariables,
    pause: currentUserId.length === 0 || isMyProfile,
    requestPolicy: 'cache-and-network',
  });

  const followers = useFollowers({
    userId: targetUserId,
    skip: !withFollowerPreview || targetUserId.length === 0,
    pageSize: FOLLOWER_PREVIEW_COUNT,
  });

  // 本版：自己的资料离线兜底（见文件头）
  const cachedUser = useMemo(
    () => (isMyProfile && currentUserId.length > 0 ? readCachedMyProfile<ProfileDto>(currentUserId) : null),
    [isMyProfile, currentUserId],
  );
  const freshUser = profileResult.data?.user ?? null;
  useEffect(() => {
    if (isMyProfile && freshUser != null && currentUserId.length > 0) saveCachedMyProfile(currentUserId, freshUser);
  }, [isMyProfile, freshUser, currentUserId]);
  const user = freshUser ?? (profileResult.data === undefined ? cachedUser : null);
  const followerConnections = followers.connections;
  const profile = useMemo<ProfileDetails | null>(() => {
    if (!user) return null;
    const details = mapProfileDetails(user, currentUserId);
    return { ...details, followerAvatars: followerConnections.slice(0, FOLLOWER_PREVIEW_COUNT).map((c) => ({ avatar: c.avatar, seed: c.id })) };
  }, [user, currentUserId, followerConnections]);

  const refetch = useCallback(async () => {
    if (targetUserId.length === 0) return;
    await Promise.all([
      queryOnce(GetUserProfileDocument, profileVariables, 'network-only'),
      isMyProfile || currentUserId.length === 0 ? Promise.resolve(undefined) : queryOnce(GetBlockedUsersDocument, blockedVariables, 'network-only'),
    ]);
  }, [targetUserId, profileVariables, isMyProfile, currentUserId, blockedVariables]);

  // 本版：查询正常回来但 user 是 null（用户不存在 / 已删号 / 对方拉黑了我，后端按不存在返回）
  const notFound = !profileResult.fetching && profileResult.error == null && profileResult.data != null && profileResult.data.user == null;

  return {
    profile,
    notFound,
    loading: profileResult.fetching,
    error: profileResult.error,
    isMyProfile,
    currentUserId,
    targetUserId,
    refetch,
  };
}
