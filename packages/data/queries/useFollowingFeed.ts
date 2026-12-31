/**
 * 关注流（参考版 m3451 useFollowingFeed）：FollowingTimeline 经 useCursorPaginatedQuery（m2614）。
 * 2026-12-21 用户定：关注的人发布的 + 他们收藏的帖子，一条一格、严格按时间倒序（参考版是「某人往某合集收了一批」一组一条）。
 *
 * F6（S6）持久化：initialData = readCachedFollowingData(userId)（MMKV feed-data-cache，m1734）；
 * 第一页回来后（不在请求、不在下拉、有数据）每次挂载写一次 saveCachedFollowingData；refresh 前 clearCachedFollowingData。
 * 有缓存时先显示缓存、挂载照样请求第一页（参考版不请求、靠下拉更新；按时间排的流打开就该是最新的）。
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { clearCachedFollowingData, readCachedFollowingData, saveCachedFollowingData } from '../state/feedDataCache';

import { FollowingTimelineDocument } from '../api/documents';
import { mapFollowingItem, type FollowingTimelineData } from '../api/mappers';
import { FOLLOWING_FEED_INITIAL_PAGE_SIZE, FOLLOWING_FEED_PAGE_SIZE } from '../models/pageSizes';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useSessionStore } from '../state/session';

type Item = FollowingTimelineData['followingTimeline']['items'][number];

/** 原 _temp2 */
const getItems = (data: FollowingTimelineData | null | undefined): Item[] => data?.followingTimeline?.items ?? [];
/** 原 _temp3 */
const getNextCursor = (data: FollowingTimelineData | null | undefined) => data?.followingTimeline?.meta?.nextPageCursor;
const mergeData = createListMerger<FollowingTimelineData>('followingTimeline');

export function useFollowingFeed() {
  const userId = useSessionStore((s) => s.user?.id);
  const hasUser = userId != null && userId !== '';
  const variables = useMemo(() => ({ userId: userId ?? '', meta: { pageSize: FOLLOWING_FEED_INITIAL_PAGE_SIZE } }), [userId]);
  const initialData = useMemo(() => (hasUser ? readCachedFollowingData<FollowingTimelineData>(userId) : null), [hasUser, userId]);

  const query = useCursorPaginatedQuery<FollowingTimelineData, Item>(
    FollowingTimelineDocument,
    { variables, pause: !hasUser },
    {
      pageSize: FOLLOWING_FEED_INITIAL_PAGE_SIZE,
      fetchMorePageSize: FOLLOWING_FEED_PAGE_SIZE,
      getItems,
      getNextCursor,
      mergeData,
      initialData,
      fetchOnMountWithInitialData: true,
      // 本版 2026-12-09：下拉刷新不清空，第一页回来再整体替换（和推荐一样不闪骨架；关注按时间排，所以仍是重拉第一页，不取下一页）
      keepDataOnRefresh: true,
    },
  );

  // m3451：不在请求、有条目、有 data 时每次挂载写一次缓存
  const savedRef = useRef(false);
  useEffect(() => {
    if (savedRef.current || query.fetching || query.items.length === 0 || !hasUser || query.data == null) return;
    savedRef.current = true;
    saveCachedFollowingData(userId, query.data);
  }, [query.fetching, query.items, query.data, hasUser, userId]);

  const { refresh: refreshQuery } = query;
  // 原 t10：清持久化缓存后 refresh
  const refresh = useCallback(() => {
    if (hasUser) clearCachedFollowingData(userId);
    savedRef.current = false;
    refreshQuery();
  }, [refreshQuery, hasUser, userId]);

  // 同一条帖子只留第一次：翻页途中它又被别的关注的人收藏，会按新的收藏时间再排进来
  const elements = useMemo(() => {
    const seen = new Set<string>();
    return query.items.filter(({ element }) => !seen.has(element.id) && seen.add(element.id)).map(mapFollowingItem);
  }, [query.items]);

  return {
    elements,
    loading: query.fetching,
    isPullingToRefresh: query.isPullingToRefresh,
    error: query.error,
    hasNextPage: query.hasNextPage,
    loadMore: query.fetchMore,
    refresh,
  };
}
