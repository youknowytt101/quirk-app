/**
 * For You 骨架（m3455 ForYouFeedSkeleton，配合 m2466 Skeleton）。
 *
 * - 两列，常量（m3455 slot23）：left 高宽比 [4/3, 1.25]，right [1, 2/3]
 * - 格子高 = 列宽 × 高宽比 − DEFAULT_GRID_GAP，列宽 = (窗口宽 − DEFAULT_GRID_GAP) / 2（原 t2）；宽 '100%'、圆角 0
 * - fillsWindow：重复 ceil(窗口高 / 两列里较短一列的总高) 组，否则只画一组
 * - 样式（m3455 styles）：skeleton = 横排、gap / paddingHorizontal / paddingTop = GAP、GAP/2、GAP/2；skeletonColumn = flex 1、gap GAP
 *
 * 目前只用作加载下一页时的列表尾部（m3455 ListFooterComponent：showTailSkeletons 时渲染不铺满窗口的一组）。
 * 首屏加载仍是 FeedStates.MasonrySkeleton（和这里的比例 / 圆角不同，待对照，见 docs/archive/CONTENT_LIFECYCLE_IMPLEMENTATION_PLAN.md S3 行）。
 */
import { View, useWindowDimensions } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Skeleton } from '../../components/Skeleton';
import { DEFAULT_GRID_GAP } from '../../theme/barConstants';

const SKELETON_COLUMNS = [
  { id: 'left', aspectRatios: [4 / 3, 1.25] },
  { id: 'right', aspectRatios: [1, 2 / 3] },
];

export function ForYouFeedSkeleton({ fillsWindow = false }: { fillsWindow?: boolean }) {
  const { width, height } = useWindowDimensions();
  const columnWidth = (width - DEFAULT_GRID_GAP) / 2;
  const tileHeight = (aspectRatio: number) => columnWidth * aspectRatio - DEFAULT_GRID_GAP;
  const shortestColumn = Math.min(...SKELETON_COLUMNS.map((column) => column.aspectRatios.reduce((sum, ratio) => sum + tileHeight(ratio), 0)));
  const repeats = fillsWindow ? Math.ceil(height / shortestColumn) : 1;
  const groups = Array.from({ length: repeats }, (_, index) => index);
  return (
    <View style={styles.skeleton}>
      {SKELETON_COLUMNS.map((column) => (
        <View key={column.id} style={styles.skeletonColumn}>
          {groups.flatMap((group) =>
            column.aspectRatios.map((ratio) => <Skeleton key={`${group}-${ratio}`} height={tileHeight(ratio)} width="100%" borderRadius={0} />),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    flexDirection: 'row',
    gap: DEFAULT_GRID_GAP,
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingTop: DEFAULT_GRID_GAP / 2,
  },
  skeletonColumn: { flex: 1, gap: DEFAULT_GRID_GAP },
});
