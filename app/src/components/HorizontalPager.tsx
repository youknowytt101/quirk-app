/**
 * 横向分页容器（参考版 SwipeableTabView / Pager 底下是 react-native-pager-view，m2672 PagerView / m2674 RNCViewPager）。
 * - 安卓原生 ViewPager2：它的拖动阈值是子 View 的 2 倍，页面里的横向列表（轮播、货架、卡片行）
 *   会先认领横滑，外层只有在内层没认领时才翻页。RN 自带的 pagingEnabled ScrollView 做不到这点
 *   （外层先截获手势，内层滑不动），所以这里必须用 PagerView。
 * - onPageScroll 的 (position + offset) * 页宽 写进 pagerX，给顶部标签做颜色 / 指示条插值
 * - 页面按需挂载（只渲染访问过的页，offscreenPageLimit 0 的效果），翻页结束回调 onIndexChange
 * - ref.goToPage(i) 从外部（点标签）翻页
 */
import { useCallback, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { View, useWindowDimensions } from 'react-native';
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view';
import Animated, { useEvent, type SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

export type HorizontalPagerHandle = { goToPage: (index: number, animated?: boolean) => void };

type Props = {
  ref?: Ref<HorizontalPagerHandle>;
  pageCount: number;
  pagerX: SharedValue<number>;
  renderPage: (index: number, isActive: boolean) => ReactNode;
  /** 初始页（Profile 默认停在 Collections，index 1） */
  initialPage?: number;
  onIndexChange?: (index: number) => void;
  /** 只挂载访问过的页；false 时全部挂载 */
  lazy?: boolean;
  swipeEnabled?: boolean;
  /** 手指开始拖动翻页时（PagerView pageScrollState 变 dragging） */
  onDragStart?: () => void;
};

export function HorizontalPager({ ref, pageCount, pagerX, renderPage, initialPage = 0, onIndexChange, lazy = true, swipeEnabled = true, onDragStart }: Props) {
  const { width } = useWindowDimensions();
  const pagerRef = useRef<PagerView>(null);
  const [index, setIndex] = useState(initialPage);
  const indexRef = useRef(initialPage);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([initialPage]));

  const activate = useCallback(
    (page: number) => {
      setMounted((prev) => (prev.has(page) ? prev : new Set(prev).add(page)));
      if (page === indexRef.current) return;
      indexRef.current = page;
      setIndex(page);
      onIndexChange?.(page);
    },
    [onIndexChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      goToPage(page: number, animated = true) {
        setMounted((prev) => (prev.has(page) ? prev : new Set(prev).add(page)));
        if (animated) pagerRef.current?.setPage(page);
        else pagerRef.current?.setPageWithoutAnimation(page);
      },
    }),
    [],
  );

  const onPageScroll = useEvent<{ position: number; offset: number }>(
    (event) => {
      'worklet';
      pagerX.set((event.position + event.offset) * width);
    },
    ['onPageScroll'],
  );

  return (
    <AnimatedPagerView
      ref={pagerRef}
      style={styles.pager}
      initialPage={initialPage}
      scrollEnabled={swipeEnabled}
      overdrag={false}
      offscreenPageLimit={1}
      // Reanimated 的 worklet 事件处理器，类型和 PagerView 的 DirectEventHandler 不一致，运行时由 Reanimated 接管
      onPageScroll={onPageScroll as never}
      onPageScrollStateChanged={(e: { nativeEvent: { pageScrollState: string } }) => {
        if (e.nativeEvent.pageScrollState === 'dragging') onDragStart?.();
      }}
      onPageSelected={(e: PagerViewOnPageSelectedEvent) => activate(e.nativeEvent.position)}
    >
      {Array.from({ length: pageCount }, (_, i) => (
        <View key={i} style={styles.page} collapsable={false}>
          {!lazy || mounted.has(i) ? renderPage(i, i === index) : null}
        </View>
      ))}
    </AnimatedPagerView>
  );
}

const styles = StyleSheet.create(() => ({
  pager: { flex: 1 },
  page: { flex: 1 },
}));
