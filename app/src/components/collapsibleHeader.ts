/**
 * 标签页顶栏（TabTitleHeader）随滚动收起，照m3469 useHomeChrome + m3470 homeHeaderDismissal（worklet 源码原文逐条对应）。
 * 参考版只有首页用；本版首页和商城（2026-11-17，用户要求和首页一致）共用，所以从 features/home 挪到 components，
 * 名字改成通用的 useCollapsibleHeader / useCollapsibleHeaderList / headerListId。
 *
 * headerOffset：0 = 完全展开，headerHeight = 完全收起。
 * - onBeginDrag（Ts1）：记 scrollY、停掉进行中的吸附动画、记时间戳，dragListId = 本列表
 * - onScroll（Ts2）：只有正在拖本页时 offset 才跟着滚动差走（clamp 0..height）；offset 不超过 scrollY（贴顶时一定展开）；
 *   往回露出时速度上限 MAX_HEADER_REVEAL_SPEED（px/s），两次事件间隔按 MAX_SCROLL_EVENT_GAP_MS 封顶
 * - onEndDrag（Ts3）：按速度投射 HOME_HEADER_FLING_PROJECTION_MS 后的位置算吸附目标，withSpring(HEADER_SPRING)
 * - onMomentumEnd（Ts4）：offset 超过 scrollY 就展开；停在半截再吸附一次
 * - 切页（Ts6）：参考版 For You ↔ Following 切换时，目标页 scrollY < headerHeight 就展开；本版不再这样（见下）
 * - 样式（Ts7/8）：rootStyle 上移 offset；contentStyle 在 [0, height × HEADER_FADE_END] 内 opacity 1 → 0（渐隐）
 *
 * 与参考版的差异（本版首页多了常驻分类栏，11-17）：
 * - 参考版 headerHeight = 状态栏 + 标题行，整块收走，状态栏那段透明，靠 Ts9 scrimStyle 渐变层托底。
 * - 本版状态栏保持白底常驻，收起距离只算标题行（HEADER_CONTENT_HEIGHT）：标题行滑到状态栏白底下面，
 *   分类栏跟在标题行下面，收满后正好停在状态栏下方。所以没有 scrim。
 * - 参考版按 pager 页码（0 / 1）区分列表；本版首页一个 pager 放 For You、Following 和各分类（见 HomePages），
 *   每页一条列表，所以改成字符串列表 id（headerListId(key)），activeListId = 当前在前台的那条。
 * - 页之间切换（横滑或点分类栏）不展开顶栏：收起就保持收起。为了守住「offset 不超过 scrollY」，
 *   目标列表 scrollY 不够 offset 时先无动画滚到 offset（useCollapsibleHeaderList 的 align），内容和吸顶的分类栏无缝衔接，
 *   否则目标列表一滚动顶栏就会被 Ts2 的贴顶判断拽出来。对齐时机：分类 pager 开始拖动时对齐所有后台分类列表、
 *   点分类前对齐目标列表、列表内容尺寸变化时对齐自己（刚挂载的分类首次有内容时）。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  Extrapolation,
  cancelAnimation,
  clamp,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import type { ScrollableHandle } from '../state/tabReselect';
import { MOTION_SPRING } from '../theme/motion';

/** m3469 slot5 */
const HEADER_FADE_END = 0.55;
/** m3469 slot6 */
const SETTLED_EPSILON = 0.5;
/** m3469 slot4（1000 / 30） */
const MAX_SCROLL_EVENT_GAP_MS = 33.333333333333336;
/** m3469 slot3：顶栏往回露出的最大速度（px/s） */
const MAX_HEADER_REVEAL_SPEED = 700;
/** m3469 slot7 */
const HEADER_SPRING = MOTION_SPRING.settle;
/** 收起多少算「已收起」（显示状态栏下面的回顶感应带，见 useCollapsibleHeader collapsed） */
const COLLAPSED_FRACTION = 0.9;
/** m3470 */
const HOME_HEADER_FLING_PROJECTION_MS = 180;
const HOME_HEADER_SHOW_VELOCITY_THRESHOLD = -0.1;
const HOME_HEADER_HIDE_VELOCITY_THRESHOLD = 0.3;

/** m3470 homeHeaderDismissalTs1 getHomeHeaderSnapTarget */
function getHomeHeaderSnapTarget({
  headerHeight,
  headerOffset,
  projectedScrollY,
  velocityY,
}: {
  headerHeight: number;
  headerOffset: number;
  projectedScrollY: number;
  velocityY: number;
}) {
  'worklet';
  if (headerHeight <= 0) return 0;
  if (projectedScrollY <= headerHeight || velocityY < HOME_HEADER_SHOW_VELOCITY_THRESHOLD) return 0;
  if (velocityY > HOME_HEADER_HIDE_VELOCITY_THRESHOLD) return headerHeight;
  return headerOffset > headerHeight / 2 ? headerHeight : 0;
}

export type ChromeScrollHandler = ReturnType<typeof useAnimatedScrollHandler>;

/**
 * 接顶栏收起的列表一律用这个 scrollEventThrottle（参考版首页 m3455 显式传 16，每帧报一次）。
 * 不要用 CustomRefreshControl 递过来的 64：顶栏 15 帧 / 秒一跳一跳地跟，往回露出还按 MAX_SCROLL_EVENT_GAP_MS 封顶，
 * 事件间隔 64ms 时露出速度只剩一半（2026-12-03 社区页「收起展开慢、会出 bug」就是这个）。
 */
export const HEADER_SCROLL_EVENT_THROTTLE = 16;

export const headerListId = (pageKey: string) => `list:${pageKey}`;

type ChromeList = { scrollY: SharedValue<number>; align?: () => void };

/** 各 feed 的滚动处理器共用的状态 */
export type HeaderChrome = {
  activeListId: SharedValue<string>;
  /** 正在拖的列表，'' = 没有 */
  dragListId: SharedValue<string>;
  headerHeight: SharedValue<number>;
  headerOffset: SharedValue<number>;
  lastScrollTimestamp: SharedValue<number>;
  /** 登记列表（scrollY + 对齐函数），返回注销函数 */
  registerList: (id: string, list: ChromeList) => () => void;
};

type FeedHandlerArgs = Omit<HeaderChrome, 'registerList'> & {
  listId: string;
  /** 这条列表自己的滚动位置 */
  scrollY: SharedValue<number>;
};

/**
 * m3469 useFeedHeaderScrollHandler。参考版按页码判断本页是不是前台页，本版换成列表 id（见文件头）。
 */
export function useFeedHeaderScrollHandler({ listId, scrollY, activeListId, dragListId, headerHeight, headerOffset, lastScrollTimestamp }: FeedHandlerArgs) {
  return useAnimatedScrollHandler({
    // 原 useHomeChromeTs1
    onBeginDrag: (event) => {
      scrollY.set(Math.max(event.contentOffset.y, 0));
      if (activeListId.get() !== listId) return;
      cancelAnimation(headerOffset);
      lastScrollTimestamp.set((event as { timestamp?: number }).timestamp ?? 0);
      dragListId.set(listId);
    },
    // 原 useHomeChromeTs2
    onScroll: (event) => {
      const nextScrollY = Math.max(event.contentOffset.y, 0);
      const previousScrollY = scrollY.get();
      scrollY.set(nextScrollY);
      if (activeListId.get() !== listId) return;
      const height = headerHeight.get();
      if (height <= 0) return;
      let nextOffset = headerOffset.get();
      if (dragListId.get() === listId) {
        nextOffset = clamp(nextOffset + nextScrollY - previousScrollY, 0, height);
      }
      if (nextOffset > nextScrollY) {
        cancelAnimation(headerOffset);
        nextOffset = nextScrollY;
      }
      const now = (event as { timestamp?: number }).timestamp ?? 0;
      if (nextOffset < headerOffset.get()) {
        const elapsedMs = clamp(now - lastScrollTimestamp.get(), 0, MAX_SCROLL_EVENT_GAP_MS);
        const maxRevealDistance = MAX_HEADER_REVEAL_SPEED * (elapsedMs / 1000);
        headerOffset.set(Math.max(nextOffset, headerOffset.get() - maxRevealDistance));
      } else if (nextOffset > headerOffset.get()) {
        headerOffset.set(nextOffset);
      }
      lastScrollTimestamp.set(now);
    },
    // 原 useHomeChromeTs3
    onEndDrag: (event) => {
      scrollY.set(Math.max(event.contentOffset.y, 0));
      if (dragListId.get() === listId) dragListId.set('');
      if (activeListId.get() !== listId) return;
      const height = headerHeight.get();
      const currentScrollY = Math.max(event.contentOffset.y, 0);
      const velocityY = -(event.velocity?.y ?? 0);
      const projectedScrollY = Math.max(0, currentScrollY + velocityY * HOME_HEADER_FLING_PROJECTION_MS);
      const target = getHomeHeaderSnapTarget({ headerHeight: height, headerOffset: headerOffset.get(), projectedScrollY, velocityY });
      headerOffset.set(withSpring(target, HEADER_SPRING));
    },
    // 原 useHomeChromeTs4
    onMomentumEnd: (event) => {
      scrollY.set(Math.max(event.contentOffset.y, 0));
      if (activeListId.get() !== listId) return;
      const height = headerHeight.get();
      const currentScrollY = Math.max(event.contentOffset.y, 0);
      const currentOffset = headerOffset.get();
      if (currentOffset > currentScrollY + SETTLED_EPSILON) {
        headerOffset.set(withSpring(0, HEADER_SPRING));
        return;
      }
      if (currentOffset <= SETTLED_EPSILON || currentOffset >= height - SETTLED_EPSILON) return;
      const target = getHomeHeaderSnapTarget({ headerHeight: height, headerOffset: currentOffset, projectedScrollY: currentScrollY, velocityY: 0 });
      headerOffset.set(withSpring(target, HEADER_SPRING));
    },
  });
}

/**
 * 首页里一条参与顶栏收起的列表：建滚动处理器、登记 scrollY 和对齐函数。
 * 返回的 onContentSizeChange 接到列表上：刚挂载的分类首次有内容时对齐一次。
 */
export function useCollapsibleHeaderList(chrome: HeaderChrome, listId: string, listRef: MutableRefObject<ScrollableHandle | null>) {
  const scrollY = useSharedValue(0);
  const { registerList, headerOffset, ...handlerChrome } = chrome;
  const scrollHandler = useFeedHeaderScrollHandler({ ...handlerChrome, headerOffset, listId, scrollY });
  // 无动画滚到 offset：只往下补，scrollY 够了不动
  const align = useCallback(() => {
    const offset = headerOffset.get();
    if (offset <= SETTLED_EPSILON || scrollY.get() >= offset) return;
    listRef.current?.scrollToOffset?.({ offset, animated: false });
  }, [headerOffset, listRef, scrollY]);
  useEffect(() => registerList(listId, { scrollY, align }), [align, listId, registerList, scrollY]);
  // 内容尺寸变化时的对齐只给「刚挂载、还没滚过」的列表（切到新分类，首次有内容）。滚过的不能再对齐（2026-12-23 用户报点首页回不到顶）：
  // 顶栏露出有限速（MAX_HEADER_REVEAL_SPEED），回顶时列表已经到 0、顶栏还没放完，这时内容高度一变就会把列表又滚回收起位置
  const { headerHeight, dragListId } = chrome;
  const hasScrolled = useSharedValue(false);
  useAnimatedReaction(
    () => dragListId.get() === listId || (headerHeight.get() > 0 && scrollY.get() >= headerHeight.get()),
    (now) => {
      if (now) hasScrolled.set(true);
    },
  );
  const onContentSizeChange = useCallback(() => {
    if (!hasScrolled.get()) align();
  }, [align, hasScrolled]);
  return { scrollHandler, onContentSizeChange };
}

/**
 * m3469 useHomeChrome。collapseDistance = 收起距离（本版 = 标题行高 HEADER_CONTENT_HEIGHT，常量）。
 * 各页列表经 useCollapsibleHeaderList 自己建滚动处理器、自己登记。
 */
export function useCollapsibleHeader(collapseDistance: number, initialListId: string) {
  const headerOffset = useSharedValue(0);
  const headerHeight = useSharedValue(collapseDistance);
  // 收起距离会变（首页 11-29 起把状态栏高也算进去，安全区高度可能晚一帧才有）：跟着更新
  useEffect(() => {
    headerHeight.set(collapseDistance);
  }, [collapseDistance, headerHeight]);
  const activeListId = useSharedValue(initialListId);
  const dragListId = useSharedValue('');
  const lastScrollTimestamp = useSharedValue(0);
  const listsRef = useRef(new Map<string, ChromeList>());

  const registerList = useCallback((id: string, list: ChromeList) => {
    listsRef.current.set(id, list);
    return () => {
      if (listsRef.current.get(id) === list) listsRef.current.delete(id);
    };
  }, []);
  const headerChrome = useMemo<HeaderChrome>(
    () => ({ activeListId, dragListId, headerHeight, headerOffset, lastScrollTimestamp, registerList }),
    [activeListId, dragListId, headerHeight, headerOffset, lastScrollTimestamp, registerList],
  );

  /** 换前台列表，顶栏保持原样：目标列表对齐到当前收起位置（见文件头） */
  const activateList = useCallback(
    (id: string) => {
      if (activeListId.get() === id) return;
      activeListId.set(id);
      dragListId.set('');
      listsRef.current.get(id)?.align?.();
    },
    [activeListId, dragListId],
  );

  /** 对齐某条列表（点分类前对齐目标） */
  const alignList = useCallback((id: string) => listsRef.current.get(id)?.align?.(), []);
  /** 对齐所有后台列表（pager 开始拖动时，相邻页一露出就和顶栏衔接） */
  const alignInactiveLists = useCallback(() => {
    const active = activeListId.get();
    listsRef.current.forEach((list, id) => {
      if (id !== active) list.align?.();
    });
  }, [activeListId]);

  const revealHeader = useCallback(() => headerOffset.set(withSpring(0, HEADER_SPRING)), [headerOffset]);

  // 收到 COLLAPSED_FRACTION 以上算收起（TabTitleHeader collapsed：状态栏下面的回顶感应带，见 state/scrollToTop）；只在越线时回 JS 一次。
  // 不按一半算：消息页的收起距离含搜索副栏，收到一半时副栏还露在感应带的位置，感应带会盖住它
  const [collapsed, setCollapsed] = useState(false);
  useAnimatedReaction(
    () => headerHeight.get() > 0 && headerOffset.get() >= headerHeight.get() * COLLAPSED_FRACTION,
    (next, prev) => {
      if (next !== prev) runOnJS(setCollapsed)(next);
    },
  );

  // 原 useHomeChromeTs7：{ top: -headerOffset }（本版用 translateY，效果相同）
  const rootStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -headerOffset.get() }] }));
  // 原 useHomeChromeTs8：标题行渐隐
  const contentStyle = useAnimatedStyle(() => {
    const height = headerHeight.get();
    return {
      opacity: height <= 0 ? 1 : interpolate(headerOffset.get(), [0, height * HEADER_FADE_END], [1, 0], Extrapolation.CLAMP),
    };
  });
  return { headerChrome, activateList, alignList, alignInactiveLists, revealHeader, rootStyle, contentStyle, collapsed };
}
