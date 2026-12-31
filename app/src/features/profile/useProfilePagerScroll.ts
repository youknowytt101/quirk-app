/**
 * 主页各标签页（帖子 / 收藏 / 合集 / 文章）的可收起头部 + 各页滚动同步（m3294 useProfileTabScrollSync、m3330 useProfileHeaderAnimationsTs6 那部分）。
 * 2026-12-06 从 ProfileScreen 原样拆出来；2026-12-22 加文章页时把每页一份的滚动量 / 滚动处理 / 列表引用收进 usePageScroll，加页只加一行。
 * 页面怎么叠放见 ProfileScreen 文件头。
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';

import type { HorizontalPagerHandle } from '../../components/HorizontalPager';

export const WORKS_PAGE = 0;
export const SAVED_PAGE = 1;
export const COLLECTIONS_PAGE = 2;
/** 文章放最后：这个人有没有文章要查了才知道，后出现也不会把前面几页挤动 */
export const ARTICLES_PAGE = 3;
export const isElementPage = (page: number) => page === WORKS_PAGE || page === SAVED_PAGE;

type ListHandle = { scrollToOffset: (params: { offset: number; animated?: boolean }) => void };

/** 一页自己的滚动量、滚动处理和列表引用；是当前页时，停下滚动就调 onSettle（对齐其他页） */
function usePageScroll(page: number, activePage: SharedValue<number>, onSettle: () => void) {
  const y = useSharedValue(0);
  const listRef = useRef<ListHandle>(null);
  const handler = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.set(e.contentOffset.y);
    },
    onEndDrag: () => {
      if (activePage.get() === page) runOnJS(onSettle)();
    },
    onMomentumEnd: () => {
      if (activePage.get() === page) runOnJS(onSettle)();
    },
  });
  return { y, handler, listRef };
}

export function useProfilePagerScroll({
  width,
  topBarHeight,
  searchActive,
  onLeavePageRef,
}: {
  width: number;
  topBarHeight: number;
  searchActive: boolean;
  /** 换页时调（多选只在一页里：换页就退出多选） */
  onLeavePageRef: MutableRefObject<() => void>;
}) {
  // ---- 头部尺寸：信息区高度 = 可收起距离；整个头部高度 = 列表顶部留白 ----
  const [infoHeight, setInfoHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const onInfoLayout = (e: LayoutChangeEvent) => setInfoHeight(e.nativeEvent.layout.height);
  const onHeaderLayout = (e: LayoutChangeEvent) => setHeaderHeight(e.nativeEvent.layout.height);

  // ---- 各页自己的滚动量 ----
  // 切栏不抖（2026-11-25 用户反馈切页时头部上下抖；做法同 react-native-collapsible-tab-view、Instagram / X 主页）：
  // 头部只跟当前页（activePage）的滚动量走，不在两页之间插值；当前页停下滚动、开始横滑、点标签换页时，
  // 先把其他页对齐到同一头部位置（syncInactiveLists），横滑过程中两页头部位置一样，落地也不跳。
  // 每页内容至少「视口高 + collapseMax」（profileList useScrollRoom），短列表 / 空态也滚得到对齐位置。
  const pagerX = useSharedValue(WORKS_PAGE * width);
  const activePageSv = useSharedValue(WORKS_PAGE);
  // 当前页停下来就对齐其他页（滚动处理器是 worklet，经稳定的 JS 函数转一道，syncInactiveLists 在下面定义）
  const syncInactiveListsRef = useRef<() => void>(() => {});
  const syncInactiveListsJs = useCallback(() => syncInactiveListsRef.current(), []);
  const works = usePageScroll(WORKS_PAGE, activePageSv, syncInactiveListsJs);
  const saved = usePageScroll(SAVED_PAGE, activePageSv, syncInactiveListsJs);
  const collections = usePageScroll(COLLECTIONS_PAGE, activePageSv, syncInactiveListsJs);
  const articles = usePageScroll(ARTICLES_PAGE, activePageSv, syncInactiveListsJs);
  const pages = [works, saved, collections, articles];
  const [y0, y1, y2, y3] = [works.y, saved.y, collections.y, articles.y];
  /** 当前页的滚动量（worklet 里用） */
  const activeY = useDerivedValue(() => [y0, y1, y2, y3][activePageSv.get()]!.get());

  // 头部在顶栏下面，最多收起整个信息区
  const headerTop = topBarHeight;
  const collapseMax = infoHeight;
  const collapseMaxSv = useSharedValue(0);
  useEffect(() => {
    collapseMaxSv.set(collapseMax);
  }, [collapseMax, collapseMaxSv]);
  // 头部收起量 = 当前页滚动量（夹在 0 ~ collapseMax）；换页时新页已对齐，不跳
  const collapse = useDerivedValue(() => Math.min(Math.max(activeY.get(), 0), collapseMaxSv.get()));
  // 原 useProfileHeaderAnimationsTs6：revealStart = 信息区高度（stickyOffset 默认 0）；scrollY ≥ revealStart → 1，否则 0
  const revealProgress = useDerivedValue<number>(() => {
    const max = collapseMaxSv.get();
    if (max <= 0) return 0;
    return collapse.get() >= max ? 1 : 0;
  });
  // 下拉判定用的当前页滚动量（m3331 的 scrollY 来自 useProfileTabScrollSync 的活动页）
  const activeScrollY = useDerivedValue(() => Math.max(activeY.get(), 0));
  const searchActiveSv = useSharedValue(false);
  useEffect(() => {
    searchActiveSv.set(searchActive);
  }, [searchActive, searchActiveSv]);
  const headerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -collapse.get() }] }));

  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const [index, setIndex] = useState(WORKS_PAGE);
  const indexRef = useRef(WORKS_PAGE);

  /**
   * 把 page 对齐到头部收起量 headerOffset（原 scrollSync）：两边头部位置已经一样（含都已收起到底）就不动，
   * 保留各页自己滚过的位置；否则滚到 headerOffset。没挂出来的页（没有文章）只记滚动量。
   */
  const alignPage = (page: number, headerOffset: number) => {
    const { y, listRef } = pages[page]!;
    const own = Math.min(Math.max(y.get(), 0), collapseMax);
    // 都在顶上、或两边都收起到底且自己滚得更深：不用动。其余即使记的量一样也真滚一次——
    // 列表可能是后挂出来的（文章页、换样式重挂），记的量不代表它真在那儿
    if (Math.abs(own - headerOffset) < 0.5 && (headerOffset < 0.5 || y.get() > collapseMax)) return;
    listRef.current?.scrollToOffset({ offset: headerOffset, animated: false });
    y.set(headerOffset);
  };
  const headerOffsetOf = (page: number) => Math.min(Math.max(pages[page]!.y.get(), 0), collapseMax);
  /** 其他页对齐到当前页的头部位置：当前页停下滚动、开始横滑、点标签换页前调 */
  const syncInactiveLists = () => {
    const from = indexRef.current;
    const headerOffset = headerOffsetOf(from);
    pages.forEach((_, p) => {
      if (p !== from) alignPage(p, headerOffset);
    });
  };
  syncInactiveListsRef.current = syncInactiveLists;

  // 翻页落定：保险再对齐一次新页（横滑开始时已对齐，正常不会动），头部改跟新页
  const onIndexChange = useCallback(
    (page: number) => {
      const prev = indexRef.current;
      if (page !== prev) {
        alignPage(page, headerOffsetOf(prev));
        // 多选只在一页里：换页就退出多选
        onLeavePageRef.current();
      }
      indexRef.current = page;
      activePageSv.set(page);
      setIndex(page);
    },
    // alignPage / headerOffsetOf 只读 shared value 和 ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collapseMax],
  );
  /** 点标签 / 上传后切页：先对齐再翻 */
  const goToPage = (page: number) => {
    syncInactiveLists();
    pagerRef.current?.goToPage(page);
  };

  return {
    onInfoLayout,
    onHeaderLayout,
    headerHeight,
    pagerX,
    works,
    saved,
    collections,
    articles,
    headerTop,
    collapse,
    collapseMax,
    revealProgress,
    activeScrollY,
    searchActiveSv,
    headerStyle,
    listRefOf: (page: number) => pages[page]!.listRef,
    pagerRef,
    index,
    onIndexChange,
    goToPage,
    syncInactiveLists,
  };
}
