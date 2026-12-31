/**
 * 首页频道栏（ChannelBar）那一行文字标签。原型是 m2675 ScrollableTopTabBar + m2676 Tab。
 * 其他标签栏一律用 ExpandingIconTabBar；这里原来的指示条、平分、居中、右端控件、其他字号、小图标（探索分类）2026-12-23 随各页统一删掉。
 * - 标签：文字 typography.bodyMedium，上下 spacing.sm、左右 spacing.sm，整条 44 高；没有底色、没有指示条（2026-12-15 用户要求）
 * - 颜色随 pagerX 在 tertiary / primary 之间插值；当前标签加粗，字重不能插值，按 shownPage 切（2026-12-16 起横滑过半页就换）；
 *   文字按加粗的宽占位（2026-12-22），切换加粗标签宽度不变
 * - 页面横滑时标签行全程同步平移（2026-12-22 用户要求照 X 重做，位置计算在 ./tabFollow）：
 *   - 当前标签尽量在行正中；靠两头的不留空白，行停在边上。全部放得下就整组居中、不滚
 *   - 行能用手指横滑；之后页面再横滑，拖开的距离随这次横滑补回来，不跳
 * - 标签用手势库的 Pressable：标签栏浮在列表上（顶栏透明），RN 自带的手势库看不见，点标签会同时点到下面的格子（见 TabTitleHeader 文件头）
 * - onTabLongPress（2026-11-28）：长按标签，回传标签在窗口里的位置
 * - rowWidth：标签行实际宽度，当前标签按它居中。layoutWidth 是分页宽度，颜色按它插值
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View, type ViewInstance } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  runOnJS,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { gapLeft, tabRowOffset, type TabRow } from './tabFollow';

export type ScrollableTab = {
  key: string;
  title: string;
};

const AnimatedGestureScrollView = Animated.createAnimatedComponent(GestureScrollView);

type Props = {
  tabs: ScrollableTab[];
  pagerX: SharedValue<number>;
  layoutWidth: number;
  /** 标签行实际宽度（见文件头） */
  rowWidth: number;
  activeIndex: number;
  onTabPress: (index: number) => void;
  /** 本版：长按标签（2026-11-28 探索页弹「管理分类 / 移除」浮框）；rect = 标签在窗口里的位置 */
  onTabLongPress?: (index: number, rect: TabRect) => void;
};

export type TabRect = { x: number; y: number; width: number; height: number };

export function ScrollableTopTabBar({ tabs, pagerX, layoutWidth, rowWidth, activeIndex, onTabPress, onTabLongPress }: Props) {
  const { theme } = useUnistyles();

  // 加粗（字重不能插值）在横滑过半页时就换（shownPage），不等页面停稳（activeIndex 要等 PagerView 落定才变）
  const [shownPage, setShownPage] = useState(activeIndex);
  useEffect(() => {
    setShownPage(activeIndex);
  }, [activeIndex]);
  useAnimatedReaction(
    () => (layoutWidth > 0 ? Math.round(pagerX.get() / layoutWidth) : 0),
    (page, prev) => {
      if (prev === null || page === prev) return;
      runOnJS(setShownPage)(page);
    },
    [layoutWidth],
  );

  // 标签位置按「文字宽 + 左右内距」算；按标签 key 记：删频道、换顺序时文字的 onLayout 不会再报，按下标记会对错位
  const [textWidths, setTextWidths] = useState<Record<string, number>>({});
  const tabPad = theme.spacing.sm;
  const row = useMemo<TabRow>(
    () => ({
      textWidths: tabs.map((tab) => textWidths[tab.key] ?? -1),
      tabPad,
      rowWidth,
    }),
    [tabs, textWidths, tabPad, rowWidth],
  );
  const followReady = row.textWidths.length > 0 && row.textWidths.every((w) => w >= 0);
  const followRef = useAnimatedRef<Animated.ScrollView>();
  /** 标签行当前滚动偏移 */
  const scrollX = useSharedValue(0);
  /** 手指正按着标签行拖 */
  const dragging = useSharedValue(false);
  /** 手指拖过标签行、页面还没再横滑 */
  const detached = useSharedValue(false);
  /** 拖开的距离，和从第几页开始补（gapLeft） */
  const gap = useSharedValue(0);
  const gapStart = useSharedValue(0);
  useAnimatedReaction(
    () => pagerX.get(),
    (x, prev) => {
      if (!followReady || layoutWidth <= 0 || dragging.get()) return;
      const page = x / layoutWidth;
      if (detached.get()) {
        // 页面真的动了才接管（重新注册、重渲染都不算），不然拖开的标签行会被拽回去
        if (prev === null || x === prev) return;
        detached.set(false);
        gapStart.set(prev / layoutWidth);
        gap.set(scrollX.get() - tabRowOffset(row, prev / layoutWidth));
      }
      let offset = tabRowOffset(row, page);
      if (gap.get() !== 0) {
        const left = gapLeft(gapStart.get(), page);
        if (left === 0) gap.set(0);
        else offset += gap.get() * left;
      }
      scrollTo(followRef, offset, 0, false);
    },
    [followReady, row, layoutWidth],
  );
  const followScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.set(e.contentOffset.x);
    },
    onBeginDrag: () => {
      dragging.set(true);
      detached.set(true);
    },
    onEndDrag: () => {
      dragging.set(false);
    },
  });

  const tabItems = tabs.map((tab, index) => (
    <Tab
      key={tab.key}
      title={tab.title}
      onTextWidth={(w) => setTextWidths((prev) => (prev[tab.key] === w ? prev : { ...prev, [tab.key]: w }))}
      index={index}
      pagerX={pagerX}
      layoutWidth={layoutWidth}
      bold={index === shownPage}
      onPress={() => onTabPress(index)}
      onLongPress={onTabLongPress ? (rect) => onTabLongPress(index, rect) : undefined}
    />
  ));

  // 放得下就整组居中；量好之前整行先透明
  return (
    <View style={[styles.row, !followReady && styles.hidden]}>
      <AnimatedGestureScrollView
        ref={followRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={followScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
      >
        {tabItems}
      </AnimatedGestureScrollView>
    </View>
  );
}

function Tab({
  title,
  onTextWidth,
  index,
  pagerX,
  layoutWidth,
  bold,
  onPress,
  onLongPress,
}: {
  title: string;
  /** 文字宽度（居中按它现算标签位置） */
  onTextWidth: (width: number) => void;
  index: number;
  pagerX: SharedValue<number>;
  layoutWidth: number;
  /** 当前标签加粗 */
  bold: boolean;
  onPress: () => void;
  onLongPress?: (rect: TabRect) => void;
}) {
  const { theme } = useUnistyles();
  const ref = useRef<ViewInstance | null>(null);
  const inactiveColor = theme.colors.textTertiary;
  const activeColor = theme.colors.textPrimary;
  const colorStyle = useAnimatedStyle(() => {
    const progress = 1 - Math.min(Math.abs(pagerX.get() / layoutWidth - index), 1);
    return { color: interpolateColor(progress, [0, 1], [inactiveColor, activeColor]) };
  });

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      onLongPress={onLongPress ? () => ref.current?.measureInWindow((x, y, width, height) => onLongPress({ x, y, width, height })) : undefined}
      style={styles.tab}
    >
      <View onLayout={(e) => onTextWidth(e.nativeEvent.layout.width)}>
        {/* 按加粗的宽占位：切换加粗时宽度不变，标签行不抖 */}
        <Text accessible={false} aria-hidden numberOfLines={1} style={[styles.tabText, styles.tabTextBold, styles.hidden]}>
          {title}
        </Text>
        <Animated.Text numberOfLines={1} style={[styles.tabText, styles.tabTextOver, bold && styles.tabTextBold, colorStyle]}>
          {title}
        </Animated.Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row' },
  scrollContent: { flexDirection: 'row', flexGrow: 1, justifyContent: 'center' },
  // 量好之前整行透明（位置还没算出来）；占位的加粗文字也用它
  hidden: { opacity: 0 },
  tab: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.sm,
  },
  tabText: { ...theme.typography.bodyMedium },
  tabTextBold: { ...theme.typography.bold },
  tabTextOver: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
}));
