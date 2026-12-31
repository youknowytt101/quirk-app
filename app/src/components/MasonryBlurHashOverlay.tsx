/**
 * 网格加载中的 blurhash 占位遮罩（m2641 MasonryBlurHashOverlay）。
 *
 * 参考版：
 * - View overlay { ...absoluteFillObject, 底色：background 'tinted'（缺省）= colors.surfacePage + '10'，'opaque' = colors.surfacePage；
 *   overlayElevation 有值时加 elevation }，pointerEvents none，里面一个同列数、同 contentContainerStyle 的 m2325 MasonryGrid
 *   （元素同一批，所以格子位置和底下的真网格对齐）
 * - renderBlurHashPlaceholderItem：取 m1725 getElementImage 的 blurHash（或 hash）：
 *   有 → View placeholderTile { 宽高 100%, radius borderRadius.element, overflow hidden } >
 *        expo-image Image { source undefined, placeholder { blurhash }, contentFit cover, transition 0, style placeholderImage 宽高 100% }；
 *   没有 → View placeholderFallback { flex 1, elevated }
 * - 调用方：m2640 全部元素搜索（visible && 有搜索词 && (loading || isLoadingInitial) && 已有元素时挂，overlayElevation 2）、
 *   m3230 搜索结果 Elements（overlayElevation 2）、m3323 主页搜索（3 列，background 'opaque'）
 */
import { Image } from 'expo-image';
import type { ReactElement } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import { getLinkFooterHeight } from './linkElementRules';
import { ReanimatedFlashList } from './ReanimatedFlashList';

type Props = {
  elements: FeedElement[];
  numColumns: number;
  columnWidth: number;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** 格子外层（和真网格的 itemWrap 一致，保证对齐） */
  itemWrapStyle?: StyleProp<ViewStyle>;
  ListHeaderComponent?: ReactElement | null;
  background?: 'tinted' | 'opaque';
  overlayElevation?: number;
};

export function MasonryBlurHashOverlay({
  elements,
  numColumns,
  columnWidth,
  contentContainerStyle,
  itemWrapStyle,
  ListHeaderComponent,
  background = 'tinted',
  overlayElevation,
}: Props) {
  const { theme } = useUnistyles();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: background === 'opaque' ? theme.colors.surfacePage : `${theme.colors.surfacePage}10` },
        overlayElevation != null ? { elevation: overlayElevation } : null,
      ]}
    >
      <ReanimatedFlashList
        data={elements}
        masonry
        numColumns={numColumns}
        scrollEnabled={false}
        keyExtractor={(item: FeedElement) => item.id}
        ListHeaderComponent={ListHeaderComponent}
        contentContainerStyle={contentContainerStyle}
        renderItem={({ item }: { item: FeedElement }) => (
          <View style={itemWrapStyle}>
            {/* 高度同 MasonryTile（媒体高 + 链接条，笔记封顶） */}
            <View style={{ height: columnWidth / item.aspectRatio + getLinkFooterHeight(item) }}>
              {/* 原 renderBlurHashPlaceholderItem */}
              {item.blurHash ? (
                <View style={styles.placeholderTile}>
                  <Image placeholder={{ blurhash: item.blurHash }} contentFit="cover" transition={0} style={styles.placeholderImage} />
                </View>
              ) : (
                <View style={styles.placeholderFallback} />
              )}
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  placeholderTile: {
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.element,
    overflow: 'hidden',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
  },
  placeholderFallback: {
    flex: 1,
    backgroundColor: theme.colors.surfaceCard,
  },
}));
