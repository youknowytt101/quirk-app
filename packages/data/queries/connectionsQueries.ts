/**
 * 关注页的查询钩子（S4 子批 13：profile 领域迁 urql 第三批）。
 *
 * - useFollowers（m3040）：GetFollowers({ followeeId: userId, userId: viewerId, followerSearchTerm, meta: { pageSize 20 } })
 * - useFollowing（m3290）：GetFollowing({ followerId: userId, userId: viewerId, followeeSearchTerm, meta })
 * - useFollowedClusters（m3287）：GetFollowedClusters({ followerId, userId: viewerId, searchTerm, meta })——关注页「Clusters」标签（m3286）
 * 三个都经 m2614 分页，缺省 pageSize 20，mergeData = createListMerger('userFollows' / 'clusters')；
 * 搜索词 trim 后为空就不传（undefined）。调用方（m3288 / m3286）先过 useDebounce(搜索词, 400)。
 */
import { useMemo } from 'react';

import { GetFollowedClustersDocument, GetFollowersDocument, GetFollowingDocument } from '../api/documents';
import { mapClusterListItem, mapConnection, type ClusterListItemDto, type ListMetadataDto, type PublicUserDto } from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useViewerId } from '../state/session';

/** 原 _closure0_slot4 */
const CONNECTIONS_PAGE_SIZE = 20;
/** 原模块常量空数组 */
const EMPTY: never[] = [];

type UserFollowItem = { follower?: PublicUserDto | null; followee?: PublicUserDto | null };
type UserFollowsData = { userFollows?: { items?: UserFollowItem[] | null; meta?: ListMetadataDto | null } | null };
const getUserFollowItems = (d: UserFollowsData) => d.userFollows?.items ?? (EMPTY as UserFollowItem[]);
const getUserFollowsNextCursor = (d: UserFollowsData) => d.userFollows?.meta?.nextPageCursor;
const mergeUserFollows = createListMerger<UserFollowsData>('userFollows');

type FollowedClustersData = { clusters?: { items?: ClusterListItemDto[] | null; meta?: ListMetadataDto | null } | null };
const getFollowedClusterItems = (d: FollowedClustersData) => d.clusters?.items ?? (EMPTY as ClusterListItemDto[]);
const getFollowedClustersNextCursor = (d: FollowedClustersData) => d.clusters?.meta?.nextPageCursor;
const mergeFollowedClusters = createListMerger<FollowedClustersData>('clusters');

const searchVariable = (searchTerm: string | null | undefined) => {
  const trimmed = searchTerm?.trim();
  return trimmed != null && trimmed.length > 0 ? trimmed : undefined;
};

type Args = { userId?: string | null; skip?: boolean; pageSize?: number; searchTerm?: string | null };

function useUserFollows(kind: 'followers' | 'following', { userId, skip = false, pageSize = CONNECTIONS_PAGE_SIZE, searchTerm }: Args) {
  const viewerId = useViewerId();
  const term = searchVariable(searchTerm);
  const variables = useMemo(
    () =>
      kind === 'followers'
        ? { followeeId: userId ?? '', userId: viewerId ?? '', followerSearchTerm: term, meta: { pageSize } }
        : { followerId: userId ?? '', userId: viewerId ?? '', followeeSearchTerm: term, meta: { pageSize } },
    [kind, userId, viewerId, term, pageSize],
  );
  const query = useCursorPaginatedQuery<UserFollowsData, UserFollowItem>(
    kind === 'followers' ? GetFollowersDocument : GetFollowingDocument,
    { variables, pause: !userId || !viewerId || skip },
    { pageSize, getItems: getUserFollowItems, getNextCursor: getUserFollowsNextCursor, mergeData: mergeUserFollows },
  );
  // 关注者取 follower，正在关注取 followee（同 ApiProfileRepository 之前的映射）
  const connections = useMemo(
    () =>
      query.items.flatMap((item) => {
        const user = kind === 'followers' ? item.follower : item.followee;
        return user ? [mapConnection(user)] : [];
      }),
    [kind, query.items],
  );
  return {
    items: query.items,
    connections,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    error: query.error,
    hasNextPage: query.hasNextPage,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}

/** m3040 useFollowers */
export function useFollowers(args: Args) {
  return useUserFollows('followers', args);
}

/** m3290 useFollowing */
export function useFollowing(args: Args) {
  return useUserFollows('following', args);
}

/** m3287 useFollowedClusters：followerId 缺或 skip 就暂停（不要求登录态） */
export function useFollowedClusters({
  followerId,
  skip = false,
  pageSize = CONNECTIONS_PAGE_SIZE,
  searchTerm,
}: {
  followerId?: string | null;
  skip?: boolean;
  pageSize?: number;
  searchTerm?: string | null;
}) {
  const viewerId = useViewerId();
  const term = searchVariable(searchTerm);
  const variables = useMemo(
    () => ({ followerId: followerId ?? '', userId: viewerId ?? undefined, searchTerm: term, meta: { pageSize } }),
    [followerId, viewerId, term, pageSize],
  );
  const query = useCursorPaginatedQuery<FollowedClustersData, ClusterListItemDto>(
    GetFollowedClustersDocument,
    { variables, pause: !followerId || skip },
    { pageSize, getItems: getFollowedClusterItems, getNextCursor: getFollowedClustersNextCursor, mergeData: mergeFollowedClusters },
  );
  const collections = useMemo(() => query.items.map(mapClusterListItem), [query.items]);
  return {
    clusters: query.items,
    collections,
    loading: query.fetching,
    error: query.error,
    hasNextPage: query.hasNextPage,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    refresh: query.refresh,
    loadMore: query.fetchMore,
  };
}
