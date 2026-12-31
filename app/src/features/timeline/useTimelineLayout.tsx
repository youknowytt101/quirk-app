/**
 * 时间线样式的接线：首页三个流（推荐 / 关注 / #话题）的时间线，主页「帖子」的时间线（2026-12-22）、帖子页下面的相似推荐（2026-12-24）共用（本版新增，参考版没有对应模块；2026-12-17，开不开由调用方给 on）。
 * 各流的数据钩子、曝光上报、下拉刷新、翻页都不动，只在 timeline 布局下：
 * - 列表数据一到就成批补卡片数据（requestTimelineCards，不等滑到）
 * - 按可见项选「露出 ≥ AUTOPLAY_VISIBLE_PERCENT 的第一条单张视频」当自动播放对象；列表不是首页当前页时清掉
 * - 随滚动往前预取图片（timelinePrefetchGetter；2026-12-21，之前快速滑动时整屏色块）
 * - 给出 renderItem（TimelinePost）和卡片上的动作：进帖子页、点图 / 视频全屏看图、长按开收藏面板、进主页、开「…」菜单、评论（直接弹评论面板，2026-12-22 用户要求，element/comments/CommentSheet）/ 收藏 / 分享（卡片底部的互动按钮，postActionsStyle）
 * 瀑布流布局下这些都不做（on = false），各流照旧用 MasonryTile。
 */
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ViewToken } from '@shopify/flash-list';
import { Share, useWindowDimensions } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { ELEMENT_URL_BASE } from '@quirk/core/links';
import { repositories, type FeedElement } from '@quirk/data';
import { getTimelineCard, requestTimelineCards, subscribeTimelineCards } from '@quirk/data/queries/timelineCards';
import { useViewerId } from '@quirk/data/state/session';
import { treatmentFor } from '@quirk/data/models/contentFiltering';
import { useContentFilterStore } from '@quirk/data/state/contentFilterStore';
import type { HomeStackParamList } from '../../navigation/types';
import { prefetchDisk } from '../../utils/imagePrefetch';
import { PREFETCH_VIEWABILITY_CONFIG } from '../shared/scrollAheadPrefetch';
import { useScrollAheadImagePrefetch } from '../shared/useScrollAheadImagePrefetch';
import { isTimelinePostDismissed, subscribeDismissedPosts } from '../shared/timeline/dismissedPosts';
import type { NoteLink } from '../shared/timeline/noteLinks';
import { openNoteLink } from '../shared/timeline/openNoteLink';
import { setTimelineActiveVideo } from '../shared/timeline/timelineActiveVideo';
import { timelinePrefetchGetter } from '../shared/timeline/TimelineMedia';
import { TimelinePost, timelineContentWidth } from './TimelinePost';
import { openPostMenu } from '../shared/timeline/postMenuStore';
import { pushProfile } from '../../navigation/pushProfile';
import { openCommentSheet } from '../shared/timeline/commentSheetStore';

/** 视频露出多少才算「滑到了」开始自动播 */
const AUTOPLAY_VISIBLE_PERCENT = 60;
/** 时间线一屏一两条，预取条数取网格的一半 */
const PREFETCH_SCALE = 0.5;

/** 能自动播的视频：有播放地址、没被内容过滤模糊（被模糊的不播，也不占着槽位挡住后面的） */
function isPlayableVideo(el: FeedElement): boolean {
  if (el.isVideo !== true || el.videoUri == null) return false;
  const { settings, revealed } = useContentFilterStore.getState();
  return treatmentFor(el, settings) !== 'Blur' || revealed.has(el.id);
}

/** 单张：本身是能播的视频；多张（轮播）：卡片数据到了、组里有能播的视频（轮播停在哪张播哪张，TimelineMedia） */
function isAutoplayable(el: FeedElement): boolean {
  // 文章只画封面，不在列表里播
  if (isTimelinePostDismissed(el.id) || getTimelineCard(el.id)?.article != null) return false;
  if (el.mediaCount <= 1) return isPlayableVideo(el);
  return getTimelineCard(el.id)?.groupMembers.some(isPlayableVideo) ?? false;
}

/** 可见项里排最前的可自动播放视频 */
function pickAutoplay(viewable: readonly ViewToken<unknown>[]): string | null {
  const first = viewable.filter((token) => token.isViewable && isAutoplayable(token.item as FeedElement)).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))[0];
  return first ? (first.item as FeedElement).id : null;
}

type Args = {
  /** false（瀑布流）：下面这些都不做，列表照旧用 MasonryTile */
  on: boolean;
  /** 列表 key（自动播放槽位） */
  listKey: string;
  items: readonly FeedElement[];
  pagerActive: boolean;
  /** 进帖子页；media：直接全屏看图，从 member 那张开始（各流的 useOpenElementViewer） */
  openById: (id: string, opts?: { member?: FeedElement; media?: boolean }) => void;
  /** 长按整条（同瀑布流格子长按：收藏面板 + 不感兴趣） */
  onLongPress: (element: FeedElement) => void;
  /** 收藏按钮（开收藏面板选存到哪） */
  onSave: (element: FeedElement) => void;
  /** 分享上报的来源 */
  source: string;
};

export function useTimelineLayout({ on, listKey, items, pagerActive, openById, onLongPress, onSave, source }: Args) {
  const { width } = useWindowDimensions();
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();

  // 换了看的人（登录 / 登出、游客身份刚建好）缓存会作废，按 viewer 重新要一次
  const viewerId = useViewerId();
  // 单元格滚出屏幕后会被复用。只在当前账号、当前列表保留展开过的帖子。
  const expandedNotes = useRef(new Set<string>()).current;
  useEffect(() => {
    expandedNotes.clear();
  }, [viewerId, listKey, expandedNotes]);
  useEffect(() => {
    if (on && items.length > 0) requestTimelineCards(items.map((el) => el.id));
  }, [on, items, viewerId]);

  // 最近一次可见项：回到这一页（pagerActive 变回 true）不滑动时，可见项回调不会再来，按它重选一次
  const lastViewableRef = useRef<readonly ViewToken<unknown>[]>([]);
  useEffect(() => {
    setTimelineActiveVideo(listKey, on && pagerActive ? pickAutoplay(lastViewableRef.current) : null);
  }, [on, pagerActive, listKey]);
  useEffect(() => () => setTimelineActiveVideo(listKey, null), [listKey]);
  // 多张帖子的卡片数据晚到（组里有没有视频那时才知道）：到了按最近一次可见项重选
  useEffect(() => {
    if (!on || !pagerActive) return;
    const repick = () => setTimelineActiveVideo(listKey, pickAutoplay(lastViewableRef.current));
    const unsubscribeCards = subscribeTimelineCards(repick);
    // 点了「不感兴趣」收起的不再占着播放槽位
    const unsubscribeDismissed = subscribeDismissedPosts(repick);
    return () => {
      unsubscribeCards();
      unsubscribeDismissed();
    };
  }, [on, pagerActive, listKey]);

  const viewabilityPair = useMemo(
    () => ({
      viewabilityConfig: { itemVisiblePercentThreshold: AUTOPLAY_VISIBLE_PERCENT, minimumViewTime: 150 },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ViewToken<unknown>[] }) => {
        lastViewableRef.current = viewableItems;
        if (!pagerActive) return;
        setTimelineActiveVideo(listKey, pickAutoplay(viewableItems));
      },
    }),
    [listKey, pagerActive],
  );

  const { theme } = useUnistyles();
  const contentWidth = timelineContentWidth(width, theme.spacing);
  const onEnterViewport = useScrollAheadImagePrefetch(items, {
    enabled: on && pagerActive,
    defer: false,
    prefetch: prefetchDisk,
    getUri: (element) => timelinePrefetchGetter(element, contentWidth),
    lookaheadScale: PREFETCH_SCALE,
  });
  const prefetchPair = useMemo(() => ({ viewabilityConfig: PREFETCH_VIEWABILITY_CONFIG, onViewableItemsChanged: onEnterViewport }), [onEnterViewport]);

  const onOpenProfile = useCallback((userId: string) => pushProfile(navigation, userId), [navigation]);
  const onOpenLink = useCallback((link: NoteLink) => openNoteLink(link, onOpenProfile), [onOpenProfile]);
  const onOpen = useCallback((element: FeedElement) => openById(element.id), [openById]);
  const onOpenMedia = useCallback((element: FeedElement, member: FeedElement) => openById(element.id, { member, media: true }), [openById]);

  // 经 ref 取最新的：各流每次渲染都给新函数，直接进依赖会让所有卡片跟着重渲染
  const latestSave = useRef(onSave);
  useEffect(() => {
    latestSave.current = onSave;
  });
  const savePost = useCallback((element: FeedElement) => latestSave.current(element), []);
  const sharePost = useCallback(
    (element: FeedElement) => {
      Share.share({ message: `${ELEMENT_URL_BASE}${element.id}` }).catch(() => {});
      // 转发数（同元素页菜单的分享：点了就算）
      repositories.element
        .recordEvent({ elementId: element.id, eventType: 'ELEMENT_SHARED', userInteractionSource: source, slateId: element.slateId })
        .catch(() => {});
    },
    [source],
  );

  const onComment = useCallback((element: FeedElement) => openCommentSheet(element.id), []);
  const renderItem = useCallback(
    ({ item }: { item: FeedElement }) => (
      <TimelinePost
        element={item}
        width={width}
        listKey={listKey}
        pagerActive={pagerActive}
        expandedNotes={expandedNotes}
        onOpen={onOpen}
        onOpenMedia={onOpenMedia}
        onLongPress={onLongPress}
        onComment={onComment}
        onOpenProfile={onOpenProfile}
        onOpenLink={onOpenLink}
        onSave={savePost}
        onShare={sharePost}
        onOpenMenu={openPostMenu}
      />
    ),
    [width, listKey, pagerActive, onOpen, onOpenMedia, onLongPress, onComment, onOpenProfile, onOpenLink, savePost, sharePost, expandedNotes],
  );

  /** 合上各流自己的可见项回调（曝光上报等） */
  const withViewabilityPairs = useCallback(<T,>(pairs: T[]) => (on ? [...pairs, viewabilityPair, prefetchPair] : pairs), [on, viewabilityPair, prefetchPair]);

  return { on, renderItem, withViewabilityPairs };
}
