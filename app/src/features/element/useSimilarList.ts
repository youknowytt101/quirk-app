/** 帖子页排序行选「相似内容」时的列表（m2653 → m2713）：列表数据、曝光上报、翻页，和首屏骨架要不要显示。画成时间线卡片（2026-12-24 用户定） */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useDebounce } from '@quirk/core/useDebounce';
import type { FeedElement } from '@quirk/data';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { SIMILAR_PAGE_SIZE } from '@quirk/data/models/pageSizes';
import { useSimilarElements } from '@quirk/data/queries/elementQueries';
import { useImpressionTracking } from '../recommendation/impressionTracking';

/** m2653：当前元素 id 去抖 600ms 再请求相似 */
const SIMILAR_DEBOUNCE_MS = 600;
/** timings.screen_navigation（work/data/constants.json 350） */
const SCREEN_NAVIGATION_MS = 350;
/** m2441 EMPTY_SIMILAR_ITEMS */
const EMPTY_SIMILAR_ITEMS: FeedElement[] = [];

type ListArgs = { elementId: string; isFocused: boolean };

export function useSimilarList({ elementId, isFocused }: ListArgs) {
  // ---- 相似元素的请求与显示条件（m2653 L2096–L2150 / L3206）----
  // 当前元素 id（聚焦时）经 useDebounce 600ms 再请求：快速换元素时不为每一个都发请求
  const similarActiveId = isFocused ? elementId : undefined;
  const { debouncedValue: debouncedSimilarId, isDebouncing: similarDebouncing } = useDebounce(similarActiveId, SIMILAR_DEBOUNCE_MS);
  const similarQueryId = similarDebouncing ? undefined : debouncedSimilarId;
  // S4 子批 20：相似元素经 urql（m2653 → m2713 useSimilarElements({ elementId, pageSize: SIMILAR_PAGE_SIZE })），滚到底翻页
  const similar = useSimilarElements({ elementId: similarQueryId, pageSize: SIMILAR_PAGE_SIZE });
  const similarLoaded = similarQueryId != null && !similar.isLoadingInitial;
  // 首屏没加载好（去抖中 / 请求 id 不是当前元素 / 首页请求中）就挂骨架尾：列表照样有内容能往下滑，不会卡在第一屏
  const loading = similarActiveId != null && (similarQueryId !== similarActiveId || similar.isLoadingInitial || !similarLoaded);
  const similarItems = useMemo(
    () => (similarQueryId != null && similarQueryId === similarActiveId && similarLoaded ? similar.items : EMPTY_SIMILAR_ITEMS),
    [similarQueryId, similarActiveId, similarLoaded, similar.items],
  );
  // 转场（timings.screen_navigation）结束前网格不给数据，只渲染第一屏 + 骨架尾
  const [similarGridReady, setSimilarGridReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSimilarGridReady(true), SCREEN_NAVIGATION_MS);
    return () => clearTimeout(timer);
  }, []);
  const liveRelated = similarGridReady && isFocused ? similarItems : EMPTY_SIMILAR_ITEMS;
  /**
   * 本版 2026-12-11：失焦（点相似元素推了新元素页、去了别的页）时保留当前元素已显示的相似列表。
   * 上面的请求 id 和 liveRelated 都跟着聚焦走，失焦那一刻列表数据变成空数组，FlashList 内容只剩第一屏，
   * 滚动位置被压回 0：新页滑进来的几帧里能看到旧页跳回顶部，返回时滚动位置也丢了、还要等去抖重新出网格。
   * 只按元素 id 保留：轮播换到别的元素照旧清空等新数据
   */
  const retainedRelatedRef = useRef<{ elementId: string; items: FeedElement[] } | null>(null);
  if (liveRelated.length > 0) retainedRelatedRef.current = { elementId, items: liveRelated };
  const retainedRelated = retainedRelatedRef.current;
  const related = liveRelated.length > 0 ? liveRelated : retainedRelated?.elementId === elementId ? retainedRelated.items : EMPTY_SIMILAR_ITEMS;

  // 翻页经 ref 读最新的列表，回调不变
  const similarRef = useRef(similar);
  similarRef.current = similar;
  const impressionPairs = useImpressionTracking({
    enabled: related.length > 0,
    userInteractionSource: INTERACTION_SOURCE.SimilarElements,
    contextId: elementId,
  });
  // m2325 onEndReached → 相似列表 loadMore（m2653：请求 id 已定、不在去抖、没在翻页、有下一页、已有内容）
  const similarCanLoadMoreRef = useRef(false);
  similarCanLoadMoreRef.current = similarQueryId != null && !similarDebouncing && related.length > 0;
  const onEndReached = useCallback(() => {
    const current = similarRef.current;
    if (similarCanLoadMoreRef.current && current.hasNextPage && !current.isFetchingMore) current.loadMore();
  }, []);

  // 本版 2026-12-11：回到本页时还留着之前的相似列表（见 retainedRelatedRef），去抖重新请求期间不在列表尾再挂骨架
  return { related, showLoading: loading && related.length === 0, impressionPairs, onEndReached, similar };
}
