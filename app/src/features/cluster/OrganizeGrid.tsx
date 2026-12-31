/**
 * 合集整理态的网格（m3255 OrganizeClusterElementsScreen 的 MasonryGrid + m2635 SelectableImageCard）。
 *
 * - 两列瀑布流，按"最短列优先"自己排位置（拖动时要知道每个格子的矩形）
 * - 卡片（m2635）：底 colors.surfacePage、padding 2；图片圆角 borderRadius.element（参考版另有 hairline surfaceBorder 描边，本版 2026-12-15 用户要求去掉）；
 *   右上角（top / right spacing.xs）未选中是白色 MenuIcon 24（拖动把手），选中是 primary 的 CheckIcon 16，
 *   并在内缩 2 的位置画 2px primary 描边
 * - 点一下切换选中；拖动排序照m3258 useMasonryGridReorder（2026-11-26 对齐）：
 *   长按 120ms 到时格子放大 1.02（预备，轻触觉），手指再动超过 2 才开拖：原位置留空、浮层（1.02）跟手；
 *   命中用手指点：还在当前目标格里不动，否则取手指所在格 / 中心最近的格；换格至少隔 200ms、跳回上一格隔 400ms（防来回闪），
 *   换格 selection 触觉，其他格子 LinearTransition 265ms ease-out-cubic 让位；松手顺序变了才提交，只交被拖的那个挪到谁后面
 * - 拖到列表上下边缘自动滚动（6j-3，m3258 useMasonryGridReorder）：getAutoScrollStep(pageY) 以列表可视框
 *   （measureSurfaceFrame）为准，离上 / 下边缘不足 AUTO_SCROLL_EDGE 96 时步长 = ceil((96 − max(距离, 0)) / 96 × 22)，
 *   上边缘取负；拖动中只要步长非 0 且没到边界就开 setInterval(16)：每次 scrollToOffset(animated false)，
 *   滚到 0 或 maxScrollY（内容底 − 可视框高）、或步长归 0 就 clearInterval；每步按新滚动量重算格位并对手指位置重新命中。
 *   拖动中列表本身不能手动滚动（参考版同样只靠自动滚）。
 */
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import Animated, { LinearTransition, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppImage } from '../../components/AppImage';
import { CheckIcon, MenuIcon } from '../../components/icons/SvgIcons';
import type { FeedElement } from '@quirk/data';
import type { ReorderMove } from '@quirk/data/repositories/ClusterRepository';
import { TextElementView } from '../shared/tiles/TextElementView';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../shared/tiles/useContentTreatment';
import { getBlurhashColorStyle } from '@quirk/core/blurhashColor';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { tileThumbCacheKey } from '../shared/tiles/tileImage';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

/** 默认两列（合集整理态）；主页元素多选传 3 */
const DEFAULT_COLUMNS = 2;
/** m2635 _closure0_slot6：卡片内距 / 选中描边内缩 */
const CARD_PADDING = 2;
/** m3258 slot7：Pan activateAfterLongPress */
const LONG_PRESS_MS = 120;
/** m3258 slot11：长按到时手指再动超过这么多才开拖 */
const DRAG_START_SLOP = 2;
/** m3258 slot10：拖起的格子 / 浮层放大 */
const DRAG_SCALE = 1.02;
/** m3258 slot8：两次换位最少间隔；跳回上一个格要 400（防在两格之间来回闪） */
const REORDER_MIN_INTERVAL_MS = 200;
const REORDER_BACK_INTERVAL_MS = 400;
/** m2459：换位让位动画 LinearTransition 265ms、Easing.out(cubic) */
const SHUFFLE_LAYOUT_ANIMATION = LinearTransition.duration(MOTION_DURATION.slow).easing(MOTION_EASING.decelerate);
/** m3258 slot12 / slot13 / slot14：边缘区高度、每步最大滚动量、定时器间隔（ms） */
const AUTO_SCROLL_EDGE = 96;
const AUTO_SCROLL_MAX_STEP = 22;
const AUTO_SCROLL_INTERVAL_MS = 16;

/** m3258 getAutoScrollStep：frame 是列表在窗口里的可视框 */
function getAutoScrollStep(pageY: number, frame: { y: number; height: number } | null) {
  if (frame == null || frame.height <= 0) return 0;
  const fromTop = pageY - frame.y;
  if (fromTop < AUTO_SCROLL_EDGE) {
    return -Math.ceil(((AUTO_SCROLL_EDGE - Math.max(fromTop, 0)) / AUTO_SCROLL_EDGE) * AUTO_SCROLL_MAX_STEP);
  }
  const fromBottom = frame.y + frame.height - pageY;
  if (fromBottom < AUTO_SCROLL_EDGE) {
    return Math.ceil(((AUTO_SCROLL_EDGE - Math.max(fromBottom, 0)) / AUTO_SCROLL_EDGE) * AUTO_SCROLL_MAX_STEP);
  }
  return 0;
}

type Rect = { x: number; y: number; width: number; height: number };

const pointInRect = (x: number, y: number, r: Rect) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** m3259 findClosestTargetSlot：手指所在格；不在任何格里取中心离手指最近的格。没有格子返回 -1 */
function findClosestSlot(slots: Rect[], x: number, y: number): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < slots.length; i++) {
    const r = slots[i]!;
    if (pointInRect(x, y, r)) return i;
    const distance = (r.x + r.width / 2 - x) ** 2 + (r.y + r.height / 2 - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

/** 最短列优先排位置（同 MasonryTile） */
function layoutMasonry(items: FeedElement[], columnWidth: number, gap: number, columns: number) {
  const heights = Array(columns).fill(0) as number[];
  const rects: Rect[] = items.map((item) => {
    const column = heights.indexOf(Math.min(...heights));
    const height = columnWidth / item.aspectRatio;
    const rect = { x: gap + column * (columnWidth + gap), y: heights[column], width: columnWidth, height };
    heights[column] += height + gap;
    return rect;
  });
  return { rects, height: Math.max(0, ...heights) };
}

export function OrganizeGrid({
  elements,
  columnWidth,
  gap,
  selectedIds,
  header,
  contentPaddingTop = 0,
  contentPaddingBottom,
  onToggle,
  onReorder,
  columns = DEFAULT_COLUMNS,
  scrollY,
  initialScrollY = 0,
}: {
  /** 列数（主页元素多选 3 列，profile-elements 批） */
  columns?: number;
  /** 外部要跟随的滚动量（主页头部折叠靠它） */
  scrollY?: SharedValue<number>;
  /** 首次显示时的滚动位置（从主页 FlashList 切过来保持原位） */
  initialScrollY?: number;
  elements: FeedElement[];
  columnWidth: number;
  gap: number;
  selectedIds: Set<string>;
  header: ReactNode;
  /** 内容上留白：页面有悬浮页头时给它让位（合集页），滚动量才和普通网格对得上 */
  contentPaddingTop?: number;
  contentPaddingBottom: number;
  onToggle: (id: string) => void;
  /** 拖完一次且顺序变了：完整新顺序 + 被拖的那个挪到谁后面（m3258 createReorderCommit，只提交这一个） */
  onReorder: (orderedIds: string[], move: ReorderMove) => void;
}) {
  const [order, setOrder] = useState<FeedElement[]>(elements);
  /** 长按到时、还没开拖的格子（m3258 armedItemId → 网格 emphasizedItemIds：放大到 1.02） */
  const [armedId, setArmedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{ item: FeedElement; rect: Rect } | null>(null);

  // 外部列表变了（移除 / 移动之后）就重置本地顺序
  const elementsKey = elements.map((e) => e.id).join('|');
  const [lastKey, setLastKey] = useState(elementsKey);
  if (lastKey !== elementsKey) {
    setLastKey(elementsKey);
    setOrder(elements);
  }

  // 拖动中顺序同步记在 ref 里（命中判断要马上用到新顺序，不等重渲染）
  const orderRef = useRef(order);
  orderRef.current = order;
  const slotRects = (items: FeedElement[]) => layoutMasonry(items, columnWidth, gap, columns).rects;

  const { rects, height } = useMemo(() => layoutMasonry(order, columnWidth, gap, columns), [order, columnWidth, gap, columns]);

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  // ---- 自动滚动（6j-3）----
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollYRef = useRef(initialScrollY);
  const initialScrollAppliedRef = useRef(initialScrollY <= 0);
  const contentHeightRef = useRef(0);
  const frameRef = useRef<{ y: number; height: number } | null>(null);
  /** 长按到时记下的格子和手指点（内容坐标）；手指再动超过 DRAG_START_SLOP 才开拖（m3258 beginReorderAtAbsolutePoint / beginPendingDragIfNeeded） */
  const pendingRef = useRef<{ item: FeedElement; rect: Rect; touchX: number; touchY: number } | null>(null);
  /**
   * 当前拖动：起始格、手指起点（内容坐标）、手指位移、窗口坐标 Y、开拖时的滚动量、开拖时的顺序，
   * 当前目标格（下标 + 命中时的矩形，手指还在这个矩形里就不换位）、上一个目标格、上次换位时间（m3258 updateReorderTarget）
   */
  const dragStateRef = useRef<{
    id: string;
    rect: Rect;
    touchX: number;
    touchY: number;
    tx: number;
    ty: number;
    pageY: number;
    startScroll: number;
    startingIds: string[];
    targetIndex: number;
    targetRect: Rect;
    previousTargetIndex: number | null;
    lastMoveAt: number;
  } | null>(null);
  const autoScrollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopAutoScroll = () => {
    if (autoScrollTimer.current != null) {
      clearInterval(autoScrollTimer.current);
      autoScrollTimer.current = null;
    }
  };
  useEffect(() => stopAutoScroll, []);

  const getMaxScrollY = () => Math.max(contentHeightRef.current - (frameRef.current?.height ?? 0), 0);

  /**
   * m3258 updateReorderTarget：手指点还在当前目标格（命中时的矩形）里就不动；否则取手指所在格，不在任何格里取中心最近的（m3259 findClosestTargetSlot）。
   * 换格节流（防来回闪）：离上次换位不到 REORDER_MIN_INTERVAL_MS 不换，跳回上一个格要 REORDER_BACK_INTERVAL_MS；force（松手、自动滚动）不节流。
   * 换了就把被拖的挪到那个下标（m3259 moveReorderableItemToSlotIndex），触觉 selection。
   */
  const updateReorderTarget = (x: number, y: number, force: boolean) => {
    const d = dragStateRef.current;
    if (d == null) return;
    if (pointInRect(x, y, d.targetRect)) return;
    const current = orderRef.current;
    const slots = slotRects(current);
    const target = findClosestSlot(slots, x, y);
    if (target < 0 || target === d.targetIndex) return;
    const now = Date.now();
    if (!force) {
      const minGap = target === d.previousTargetIndex ? REORDER_BACK_INTERVAL_MS : REORDER_MIN_INTERVAL_MS;
      if (now - d.lastMoveAt < minGap) return;
    }
    const from = current.findIndex((e) => e.id === d.id);
    if (from < 0) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(target, 0, moved!);
    orderRef.current = next;
    setOrder(next);
    d.previousTargetIndex = d.targetIndex;
    d.targetIndex = target;
    d.targetRect = slots[target]!;
    d.lastMoveAt = now;
    Haptics.selectionAsync().catch(() => {});
  };

  /** 手指位移 → 浮层位置和手指点（内容坐标，加上拖动期间滚过的量），再命中 */
  const applyDragPosition = (force: boolean) => {
    const d = dragStateRef.current;
    if (d == null) return;
    const scrollDelta = scrollYRef.current - d.startScroll;
    dragX.set(d.tx);
    dragY.set(d.ty + scrollDelta);
    updateReorderTarget(d.touchX + d.tx, d.touchY + d.ty + scrollDelta, force);
  };

  const autoScrollTick = () => {
    const d = dragStateRef.current;
    const step = d == null ? 0 : getAutoScrollStep(d.pageY, frameRef.current);
    const current = scrollYRef.current;
    const maxY = getMaxScrollY();
    if (step === 0 || (step < 0 && current <= 0) || (step > 0 && current >= maxY)) {
      stopAutoScroll();
      return;
    }
    const next = Math.max(Math.min(current + step, maxY), 0);
    if (next === current) {
      stopAutoScroll();
      return;
    }
    scrollYRef.current = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
    scrollY?.set(next);
    // m3258 自动滚动每步 updateReorderTarget(…, true)：不节流
    applyDragPosition(true);
  };

  const maybeStartAutoScroll = () => {
    const d = dragStateRef.current;
    if (d == null || autoScrollTimer.current != null) return;
    const step = getAutoScrollStep(d.pageY, frameRef.current);
    const current = scrollYRef.current;
    if (step === 0 || (step < 0 && current <= 0) || (step > 0 && current >= getMaxScrollY())) return;
    autoScrollTimer.current = setInterval(autoScrollTick, AUTO_SCROLL_INTERVAL_MS);
  };

  /** 长按到时（m3258 beginReorderAtAbsolutePoint）：记下格子和手指点、轻触觉、格子放大（armed），还不开拖 */
  const arm = (item: FeedElement, localX: number, localY: number) => {
    const index = orderRef.current.findIndex((e) => e.id === item.id);
    const rect = slotRects(orderRef.current)[index];
    if (rect == null) return;
    pendingRef.current = { item, rect, touchX: rect.x + localX, touchY: rect.y + localY };
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setArmedId(item.id);
  };

  /** 手指动了（m3258 onUpdate）：预备态动超过 DRAG_START_SLOP 就开拖；拖动中更新浮层、命中、自动滚动 */
  const move = (tx: number, ty: number, pageY: number) => {
    const pending = pendingRef.current;
    if (pending != null && dragStateRef.current == null) {
      if (Math.abs(tx) <= DRAG_START_SLOP && Math.abs(ty) <= DRAG_START_SLOP) return;
      pendingRef.current = null;
      const index = orderRef.current.findIndex((e) => e.id === pending.item.id);
      dragStateRef.current = {
        id: pending.item.id,
        rect: pending.rect,
        touchX: pending.touchX,
        touchY: pending.touchY,
        tx: 0,
        ty: 0,
        pageY,
        startScroll: scrollYRef.current,
        startingIds: orderRef.current.map((e) => e.id),
        targetIndex: index,
        targetRect: pending.rect,
        previousTargetIndex: null,
        lastMoveAt: 0,
      };
      // m3258 拖动开始时 measureSurfaceFrame：列表可视框（窗口坐标）
      // RNGH ScrollView 的类型没带 measureInWindow，底层是原生 ScrollView，按 View 调用
      (scrollRef.current as unknown as ViewInstance | null)?.measureInWindow((_x, y, _w, h) => {
        frameRef.current = { y, height: h };
      });
      dragX.set(0);
      dragY.set(0);
      setArmedId(null);
      setDragging({ item: pending.item, rect: pending.rect });
    }
    const d = dragStateRef.current;
    if (d == null) return;
    d.tx = tx;
    d.ty = ty;
    d.pageY = pageY;
    applyDragPosition(false);
    maybeStartAutoScroll();
  };

  /**
   * 松手（m3258 finishReorder）：最后不节流命中一次；顺序变了才提交，
   * 只交被拖的那个挪到谁后面（createReorderCommit / m3259 getInsertAfterItemId，最前为 null）
   */
  const finish = () => {
    pendingRef.current = null;
    setArmedId(null);
    const d = dragStateRef.current;
    if (d == null) return;
    stopAutoScroll();
    applyDragPosition(true);
    dragStateRef.current = null;
    setDragging(null);
    const nextIds = orderRef.current.map((e) => e.id);
    if (nextIds.join('|') === d.startingIds.join('|')) return;
    const at = nextIds.indexOf(d.id);
    onReorder(nextIds, { elementId: d.id, insertAfterElementId: at > 0 ? nextIds[at - 1]! : null });
  };

  const previewStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.get() }, { translateY: dragY.get() }, { scale: DRAG_SCALE }],
  }));

  return (
    <ScrollView
      ref={scrollRef}
      scrollEnabled={dragging == null}
      contentOffset={{ x: 0, y: initialScrollY }}
      onScroll={(e) => {
        scrollYRef.current = e.nativeEvent.contentOffset.y;
        scrollY?.set(e.nativeEvent.contentOffset.y);
      }}
      scrollEventThrottle={16}
      onContentSizeChange={(_w, h) => {
        contentHeightRef.current = h;
        // contentOffset 在安卓上内容还没量好时会被夹回 0（底部长按进整理 / 多选跳到顶部，2026-11-26）：内容第一次有高度时再滚一次
        if (!initialScrollAppliedRef.current && h > 0) {
          initialScrollAppliedRef.current = true;
          scrollRef.current?.scrollTo({ y: initialScrollY, animated: false });
        }
      }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: contentPaddingTop, paddingBottom: contentPaddingBottom }}
    >
      {header}
      <View style={{ height }}>
        {order.map((item, index) => {
          const rect = rects[index];
          return (
            <OrganizeTile
              key={item.id}
              item={item}
              rect={rect}
              hidden={dragging?.item.id === item.id}
              emphasized={armedId === item.id}
              selected={selectedIds.has(item.id)}
              onTap={() => onToggle(item.id)}
              onArm={(x, y) => arm(item, x, y)}
              onDragMove={move}
              onDragEnd={finish}
            />
          );
        })}
        {dragging ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.dragPreview,
              {
                left: dragging.rect.x - CARD_PADDING,
                top: dragging.rect.y - CARD_PADDING,
                width: dragging.rect.width + CARD_PADDING * 2,
                height: dragging.rect.height + CARD_PADDING * 2,
              },
              previewStyle,
            ]}
          >
            <TileContent item={dragging.item} selected={selectedIds.has(dragging.item.id)} />
          </Animated.View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function OrganizeTile({
  item,
  rect,
  hidden,
  emphasized,
  selected,
  onTap,
  onArm,
  onDragMove,
  onDragEnd,
}: {
  item: FeedElement;
  rect: Rect;
  hidden: boolean;
  /** 长按到时还没开拖：放大 1.02（m2459 MasonryGridMeasuredTile emphasized） */
  emphasized: boolean;
  selected: boolean;
  onTap: () => void;
  /** 长按到时，手指在格子里的位置 */
  onArm: (x: number, y: number) => void;
  /** 手指位移 + 窗口坐标 Y（自动滚动按它判断离边缘多远） */
  onDragMove: (tx: number, ty: number, pageY: number) => void;
  onDragEnd: () => void;
}) {
  // m3258：Pan 单指、activateAfterLongPress(120)、出界不取消；点一下（没到长按）切换选中
  const tap = Gesture.Tap().onEnd((_e, success) => {
    if (success) runOnJS(onTap)();
  });
  const pan = Gesture.Pan()
    .maxPointers(1)
    .activateAfterLongPress(LONG_PRESS_MS)
    .shouldCancelWhenOutside(false)
    .onStart((e) => {
      runOnJS(onArm)(e.x, e.y);
    })
    .onUpdate((e) => {
      runOnJS(onDragMove)(e.translationX, e.translationY, e.absoluteY);
    })
    .onFinalize(() => {
      runOnJS(onDragEnd)();
    });
  const gesture = Gesture.Race(pan, tap);
  // m2459 MasonryGridMeasuredTileTsx1：scale withTiming(emphasized ? 1.02 : 1, { duration: emphasized ? 90 : 140 })；时长 2026-12-22 起统一 fast
  const emphasisStyle = useAnimatedStyle(
    () => ({ transform: [{ scale: withTiming(emphasized ? DRAG_SCALE : 1, { duration: MOTION_DURATION.fast }) }] }),
    [emphasized],
  );

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        layout={SHUFFLE_LAYOUT_ANIMATION}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        style={[
          styles.tile,
          {
            // 卡片内距 2 往外扩：图片位置和普通态一致（设计参考里两态图片完全重合）
            left: rect.x - CARD_PADDING,
            top: rect.y - CARD_PADDING,
            width: rect.width + CARD_PADDING * 2,
            height: rect.height + CARD_PADDING * 2,
            opacity: hidden ? 0 : 1,
          },
          emphasisStyle,
        ]}
      >
        <TileContent item={item} selected={selected} />
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * m2635 SelectableImageCard 的内容。
 * 本版：文字 / 笔记元素没有图，照 MasonryTile 画文字（之前整理态里是空白格子，KI-80⑥）
 */
function TileContent({ item, selected }: { item: FeedElement; selected: boolean }) {
  const { theme } = useUnistyles();
  // 内容过滤为 Blur 的元素在整理 / 多选网格里也要模糊（同 MasonryTile；m2375 showBlurredChrome）
  const treatment = useContentTreatment(item.id, item);
  // 画文字的格子是浅底，拖动图标用深色，否则白图标看不见
  const showText = item.text != null && treatment !== 'Blur';
  return (
    <View style={styles.card}>
      <View style={styles.mediaContainer}>
        {showText && item.text != null ? (
          <TextElementView text={item.text} />
        ) : (
          // 和普通网格（MasonryTile）同一张缩略图、同一个缓存键：进整理态直接命中缓存，不再下原图（2026-11-26 用户反馈长按后重新加载）
          <AppImage
            source={gridThumbnailSource(item.image)}
            cacheKey={tileThumbCacheKey(item.id)}
            style={[styles.cardImage, getBlurhashColorStyle(item.blurHash)]}
            contentFit="cover"
            transition={0}
            blurRadius={treatment === 'Blur' ? CONTENT_BLUR_RADIUS : 0}
          />
        )}
      </View>
      {selected ? <View style={styles.selectionBorder} /> : null}
      <View pointerEvents="none" style={styles.selectionIcon}>
        {selected ? (
          <CheckIcon size={16} color={theme.colors.textPrimary} />
        ) : (
          <MenuIcon size={24} color={showText ? theme.colors.textPrimary : theme.colors.onMedia} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  tile: {
    position: 'absolute',
  },
  dragPreview: {
    position: 'absolute',
    zIndex: 10,
    filter: [{ dropShadow: theme.shadows.raised }],
  },
  card: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
    width: '100%',
    padding: CARD_PADDING,
  },
  mediaContainer: {
    flex: 1,
    width: '100%',
    borderRadius: theme.borderRadius.element,
    overflow: 'hidden',
  },
  // 同 MasonryTile tileInner 的 elevated 底
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
  },
  selectionBorder: {
    position: 'absolute',
    top: CARD_PADDING,
    right: CARD_PADDING,
    bottom: CARD_PADDING,
    left: CARD_PADDING,
    borderWidth: 2,
    borderColor: theme.colors.actionPrimary,
    borderRadius: theme.borderRadius.element,
  },
  selectionIcon: {
    position: 'absolute',
    top: theme.spacing.xs,
    right: theme.spacing.xs,
  },
}));

/**
 * m3259 reconcileGridItems：查询结果（next）回来时保留本地顺序（previous）——还在的按本地顺序、换成新数据，
 * 本地没有的新元素插在它在 next 里的前一个元素后面（最前的放最前）；next 里没有的去掉。
 * 拖动排序的提交还在路上时用它，免得查询重发把刚拖好的顺序冲回去。
 */
export function reconcileGridItems<T extends { id: string }>(previous: T[], next: T[]): T[] {
  const byId = new Map(next.map((item) => [item.id, item]));
  const known = new Set(previous.map((item) => item.id));
  const insertedAfter = new Map<string | null, T[]>();
  let anchor: string | null = null;
  for (const item of next) {
    if (!known.has(item.id)) {
      const list = insertedAfter.get(anchor);
      if (list) list.push(item);
      else insertedAfter.set(anchor, [item]);
      continue;
    }
    anchor = item.id;
  }
  const out: T[] = [...(insertedAfter.get(null) ?? [])];
  for (const item of previous) {
    const fresh = byId.get(item.id);
    if (fresh == null) continue;
    out.push(fresh, ...(insertedAfter.get(item.id) ?? []));
  }
  return out;
}
