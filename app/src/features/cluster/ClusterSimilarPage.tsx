/**
 * 合集相似页（m3262 UserClusterScreen 的 activePage 'similar' + m3263 ClusterBodyPager + ClusterSimilarElementsGrid；
 * 设计参考、similar_mode.png）。
 *
 * - 页面关系（m3263）：合集页和相似页上下排，transitionProgress 0 → 1；合集内容 translateY = -progress × pageDistance、
 *   opacity 1 → 0；切换用 withTiming 280ms（PAGE_TRANSITION_DURATION_MS）。
 * - 顶栏（合集页的透明悬浮页头）盖在本页上面：网格顶部留 contentTopInset，往上滚时从顶栏下面滚过，
 *   不再整页下移、在顶上留一条底色（2026-12-18 用户报「顶部仍有一个遮盖的顶栏」，全站内容页顶栏透明规则）。
 * - 加载中：居中 Logo 转圈（similar_loading.png）；加载完：2 列瀑布流。
 * - 回到合集（m3263 useSimilarPageReturnGesture，worklet Tsx1–Tsx6）：网格在顶部时向下拉，
 *   先过 6dp 判断方向（横向超过 16dp 放弃），拉动时 progress = 1 - dy / pageDistance；
 *   松手时 dy ≥ 96，或 dy ≥ 56 且速度 ≥ 1000 → 回合集，否则弹回。
 *   这几个常量是按 m3263 里常量（64 / 280 / 6 / 96 / 56 / 1000 / 16）和 worklet 变量名对出来的，64 的用途没对上（待确认）。
 * - 底栏换成黑色回顶钮（m2195），点了回合集；返回键也回合集（这两条在 UserClusterScreen 里接）。
 * - 数据：repositories.cluster.getSimilarElements（m3272 SimilarElementsForCluster）。
 * - 空列表：m3271 ListEmptyComponent = EmptyState「No similar elements / Check back later.」（cluster.noSimilarElements*）。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { LogoSpinner } from '../../components/LogoSpinner';
import { useWebVerticalPull } from '../../components/useWebVerticalPull';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { repositories, type FeedElement } from '@quirk/data';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { DEFAULT_GRID_GAP, getBarReservedSpace } from '../../theme/barConstants';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { useImagePrefetch } from '../shared/useImagePrefetch';
import { prefetchDisk } from '../../utils/imagePrefetch';
import { GRID_PREFETCH_START_INDEX, tilePrefetchSource } from '../shared/tiles/tileImage';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { MOTION_DURATION } from '../../theme/motion';

const EMPTY_ELEMENTS: FeedElement[] = [];

export const SIMILAR_PAGE_TRANSITION_MS = MOTION_DURATION.slow;
const EDGE_DRAG_DECISION_DISTANCE = 6;
const EDGE_DRAG_HORIZONTAL_FAIL_DISTANCE = 16;
const EDGE_DRAG_COMPLETE_DISTANCE = 96;
const EDGE_DRAG_VELOCITY_MIN_DISTANCE = 56;
const EDGE_DRAG_COMPLETE_VELOCITY = 1000;
const COLUMNS = 2;

export function ClusterSimilarPage({
  clusterId,
  progress,
  pageDistance,
  onReturn,
  onElementPress,
  active,
  contentTopInset,
}: {
  clusterId: string;
  /** 顶栏（含状态栏）高度：网格顶部留白，加载 / 空态也按它下移居中 */
  contentTopInset: number;
  /** 正在显示（推荐 V2 埋点：这时才记曝光） */
  active: boolean;
  progress: SharedValue<number>;
  pageDistance: number;
  /** 下拉松手确认回合集（progress 已在回落动画中） */
  onReturn: () => void;
  /** list：元素页轮播用的来源列表（KI-55） */
  onElementPress: (element: FeedElement, list?: FeedElement[]) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (COLUMNS + 1)) / COLUMNS;
  // 长按保存（m3271 t16 → m2643 useElementMoveLongPress，6j-2）
  const moveLongPress = useElementMoveLongPress({
    attribution: { source: INTERACTION_SOURCE.ClusterRecommendations, contextId: clusterId },
    notInterested: true,
  });
  // 推荐 V2 埋点（本版 2026-11-25）：合集推荐曝光，上下文 = 合集 id
  const impressionPairs = useImpressionTracking({ enabled: active, userInteractionSource: INTERACTION_SOURCE.ClusterRecommendations, contextId: clusterId });
  const [items, setItems] = useState<FeedElement[] | null>(null);
  // m3271：相似网格前 6 张落盘预取（F11）
  // 【本版 2026-11-21】取格子显示的缩略图 + `id:thumb` 键（原来取原图 URL，MasonryTile 用不上，见 home/tileImage）
  useImagePrefetch(items ?? EMPTY_ELEMENTS, {
    enabled: (items?.length ?? 0) > 0,
    startIndex: GRID_PREFETCH_START_INDEX,
    getUri: (e: FeedElement) => tilePrefetchSource(e),
    prefetch: prefetchDisk,
  });
  const atTop = useSharedValue(true);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const decided = useSharedValue(false);

  useEffect(() => {
    let active = true;
    // m3272 useClusterSimilarElements → SimilarElementsForCluster（clusterRecommendations.elementsV2）。
    // 以前误用元素相关接口、拿「合集 id-similar」当元素 id，api 下必定报错 → 空白页（2026-11-24 用户反馈）
    repositories.cluster
      .getSimilarElements(clusterId)
      .then((list) => active && setItems(list))
      .catch(() => active && setItems([]));
    return () => {
      active = false;
    };
  }, [clusterId]);

  // 判定 / 拖动 / 松手：原生手势和网页触摸（useWebVerticalPull）共用
  const shouldPull = (dx: number, dy: number) => {
    'worklet';
    const verticalPull = Math.abs(dy) > Math.abs(dx) && Math.abs(dx) <= EDGE_DRAG_HORIZONTAL_FAIL_DISTANCE;
    return verticalPull && dy > 0 && atTop.value;
  };
  const movePull = (translationY: number) => {
    'worklet';
    progress.value = Math.min(1, Math.max(0, 1 - translationY / pageDistance));
  };
  const endPull = (translationY: number, velocityY: number) => {
    'worklet';
    const back = translationY >= EDGE_DRAG_COMPLETE_DISTANCE || (translationY >= EDGE_DRAG_VELOCITY_MIN_DISTANCE && velocityY >= EDGE_DRAG_COMPLETE_VELOCITY);
    progress.value = withTiming(back ? 0 : 1, { duration: SIMILAR_PAGE_TRANSITION_MS });
    if (back) runOnJS(onReturn)();
  };
  // 网页版（2026-12-10）：手势库的容器会让手机浏览器里列表滑不动，改听原生触摸事件；App 端为 undefined
  const webPullRef = useWebVerticalPull({ decisionDistance: EDGE_DRAG_DECISION_DISTANCE, shouldActivate: shouldPull, onMove: movePull, onEnd: endPull });

  const pull = Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((e, state) => {
      const touch = e.changedTouches[0];
      startX.value = touch?.x ?? 0;
      startY.value = touch?.y ?? 0;
      decided.value = false;
      state.begin();
    })
    .onTouchesMove((e, state) => {
      if (decided.value) return;
      const touch = e.changedTouches[0];
      if (touch == null) return;
      const dx = touch.x - startX.value;
      const dy = touch.y - startY.value;
      if (Math.abs(dx) < EDGE_DRAG_DECISION_DISTANCE && Math.abs(dy) < EDGE_DRAG_DECISION_DISTANCE) return;
      decided.value = true;
      if (shouldPull(dx, dy)) state.activate();
      else state.fail();
    })
    .onUpdate((e) => {
      movePull(e.translationY);
    })
    .onEnd((e) => {
      endPull(e.translationY, e.velocityY);
    });

  if (items == null) {
    return (
      <View style={[styles.loading, { paddingTop: contentTopInset }]}>
        <LogoSpinner size={24} />
      </View>
    );
  }

  if (items.length === 0) {
    // m3271 ListEmptyComponent：EmptyState「No similar elements / Check back later.」；整页可下拉回合集（atTop 恒真）
    const empty = (
      <View ref={webPullRef} style={styles.fill}>
        <EmptyState topInset={contentTopInset} title={t('cluster.noSimilarElements')} description={t('cluster.noSimilarElementsHint')} />
      </View>
    );
    return webPullRef ? empty : <GestureDetector gesture={pull}>{empty}</GestureDetector>;
  }

  const list = (
    <View ref={webPullRef} style={styles.fill}>
      <ReanimatedFlashList
        // m3271 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
        {...masonryListProps}
        data={items}
        viewabilityConfigCallbackPairs={impressionPairs}
        masonry
        numColumns={COLUMNS}
        keyExtractor={(item: FeedElement) => item.id}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          atTop.value = e.nativeEvent.contentOffset.y <= 1;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: contentTopInset, paddingHorizontal: DEFAULT_GRID_GAP / 2, paddingBottom: getBarReservedSpace(insets.bottom) }}
        renderItem={({ item }: { item: FeedElement }) => (
          <View style={styles.itemWrap}>
            <MasonryTile
              element={item}
              width={columnWidth}
              onPress={(el) => onElementPress(el, items)}
              onLongPress={(el) => moveLongPress.onLongPressElement(el.id)}
            />
          </View>
        )}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
  return webPullRef ? list : <GestureDetector gesture={pull}>{list}</GestureDetector>;
}

const styles = StyleSheet.create(() => ({
  fill: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  itemWrap: { paddingHorizontal: DEFAULT_GRID_GAP / 2, paddingVertical: DEFAULT_GRID_GAP / 2 },
}));
