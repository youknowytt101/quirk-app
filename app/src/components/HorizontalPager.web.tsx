/**
 * 横向分页容器的 web 实现（对应参考版 m2672 PagerView / m2674 RNCViewPager，同原生版 HorizontalPager.tsx，接口一致）。
 * web 没有 react-native-pager-view：用横向 ScrollView + pagingEnabled（react-native-web 落成 CSS scroll-snap），
 * 嵌套的横向列表由浏览器按滚动容器层级自己分配手势，不需要原生那套拖动阈值。
 * - 页宽取容器实测宽度（onLayout），不取窗口宽度：web 版页面放在居中的窄栏里
 * - pagerX = 横向滚动距离，给顶部标签做颜色 / 指示条插值
 * - 翻页结算（onIndexChange、挂载新页）按 DOM 的 scrollend：手指 / 触控板松开且吸附停稳后才发，和原生 onPageSelected 一致；
 *   不支持 scrollend 的旧浏览器退回「最后一个滚动事件后 150ms」
 * - onDragStart：接 ScrollView 的 onScrollBeginDrag（platform/web/scrollView.tsx 按触摸 / 滚轮合成，手指拖动让本节点真滚了才发，
 *   goToPage / 量宽度复位这类代码滚动不发），同原生 onPageScrollStateChanged('dragging')。
 *   2026-12-12 以前按「一段滚动的第一个滚动事件」判断：RNW 在滚动停下 100ms 后补发的那次 onScroll 落在 scrollend 结算之后，
 *   被当成新一段拖动开始，首页白白再露出一次顶栏
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

export type HorizontalPagerHandle = { goToPage: (index: number, animated?: boolean) => void };

type Props = {
  ref?: Ref<HorizontalPagerHandle>;
  pageCount: number;
  pagerX: SharedValue<number>;
  renderPage: (index: number, isActive: boolean) => ReactNode;
  initialPage?: number;
  onIndexChange?: (index: number) => void;
  lazy?: boolean;
  swipeEnabled?: boolean;
  onDragStart?: () => void;
};

const SUPPORTS_SCROLLEND = typeof window !== 'undefined' && 'onscrollend' in window;
/** 不支持 scrollend 时的结算延迟 */
const FALLBACK_SETTLE_MS = 150;

export function HorizontalPager({ ref, pageCount, pagerX, renderPage, initialPage = 0, onIndexChange, lazy = true, swipeEnabled = true, onDragStart }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const [index, setIndex] = useState(initialPage);
  const indexRef = useRef(initialPage);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([initialPage]));
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastX = useRef(0);

  const scrollToX = useCallback((x: number, animated: boolean) => {
    scrollRef.current?.scrollTo({ x, y: 0, animated });
  }, []);

  const mount = useCallback((page: number) => setMounted((prev) => (prev.has(page) ? prev : new Set(prev).add(page))), []);

  const activate = useCallback(
    (page: number) => {
      mount(page);
      if (page === indexRef.current) return;
      indexRef.current = page;
      setIndex(page);
      onIndexChange?.(page);
    },
    [mount, onIndexChange],
  );

  const settle = useCallback(() => {
    const w = widthRef.current;
    if (w > 0) activate(Math.max(0, Math.min(pageCount - 1, Math.round(lastX.current / w))));
  }, [activate, pageCount]);

  useImperativeHandle(
    ref,
    () => ({
      goToPage(page: number, animated = true) {
        mount(page);
        scrollToX(page * widthRef.current, animated);
        activate(page);
      },
    }),
    [activate, mount, scrollToX],
  );

  useEffect(() => {
    if (!SUPPORTS_SCROLLEND) return undefined;
    // 类型按原生写成 number，web 实际返回 DOM 节点
    const node = scrollRef.current?.getScrollableNode?.() as unknown as HTMLElement | null | undefined;
    if (!node) return undefined;
    node.addEventListener('scrollend', settle);
    return () => node.removeEventListener('scrollend', settle);
  }, [settle]);

  useEffect(
    () => () => {
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    },
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w === widthRef.current) return;
    widthRef.current = w;
    setWidth(w);
    pagerX.set(indexRef.current * w);
  };

  // 首次量到宽度、或窗口变宽变窄后，停回当前页（indexRef 初值就是 initialPage；布局前 goToPage 过也以它为准）。
  // 要等按新页宽渲染的页面提交进 DOM 再滚：之前在 onLayout 里用 requestAnimationFrame，页面还没渲染出来时内容宽度是 0，
  // 滚动距离被浏览器夹回 0，打开元素页停在第一个元素（页面转场动画让渲染变慢时必现）
  useLayoutEffect(() => {
    if (width > 0) scrollToX(indexRef.current * width, false);
  }, [width, scrollToX]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    lastX.current = x;
    pagerX.set(x);
    if (!SUPPORTS_SCROLLEND) {
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      fallbackTimer.current = setTimeout(settle, FALLBACK_SETTLE_MS);
    }
  };

  return (
    <View style={styles.pager} onLayout={onLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled={swipeEnabled}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={onDragStart}
        style={styles.pager}
      >
        {width > 0
          ? Array.from({ length: pageCount }, (_, i) => (
              <View key={i} style={[styles.page, { width }]}>
                {!lazy || mounted.has(i) ? renderPage(i, i === index) : null}
              </View>
            ))
          : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  pager: { flex: 1 },
  page: { height: '100%' },
}));
