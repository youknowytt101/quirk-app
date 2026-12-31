/**
 * 画布上的一个格子（m2751 PlaceholderRect + 图片淡入）。2026-12-06 从 InfiniteCanvas 原样拆出来。
 */
import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { tileThumbnailPlaceholder } from '../shared/tiles/tileImage';
import { ATLAS_PAGE_FADE_MS, type CanvasInstance } from './canvasLayout';

/**
 * m2751 PlaceholderRect + 图片淡入（m2733 buildCanvasRenderState）：
 * - 底色 = 元素平均色（blurHash DC，原 renderPlaceholderColor），没有就 emptyCardBackground；图到了淡入 280ms
 * - skeleton（聚焦锁期间、不是被点的格子，原 replaceSurroundingWithPlaceholders）：整格画 emptyCardBackground 灰卡，不画图
 * 组件按视图槽位复用（canvasLayout assignViewSlots）。什么时候下图由调度器定（canvasScheduler）。
 */
export const CanvasTile = memo(function CanvasTile({
  instance,
  onReady,
  emptyColor,
  skeleton = false,
  load = true,
  high = true,
  sharp = false,
}: {
  instance: CanvasInstance;
  onReady: (elementId: string) => void;
  emptyColor: string;
  skeleton?: boolean;
  /** 假：先只画平均色（快速划过时） */
  load?: boolean;
  /** 屏幕上或落点那一屏，先下 */
  high?: boolean;
  /** 放大看时按原始像素解码 */
  sharp?: boolean;
}) {
  const { element } = instance;
  // 【本版 2026-11-21】用网格缩略图（和首页格子共用缓存）：原来每格都下原图，几十张几 MB
  const source = tileThumbnailPlaceholder(element.id, element.image) ?? element.image;
  // 没有图（已下架等）的格子永远等不到 onLoadEnd：挂上就算备好
  const hasImage = source != null && !(typeof source === 'object' && 'uri' in source && !source.uri);
  useEffect(() => {
    if (!hasImage) onReady(element.id);
  }, [hasImage, element.id, onReady]);
  const frame = { left: instance.worldX, top: instance.worldY, width: instance.width, height: instance.height };
  return (
    <View style={[styles.tile, frame, { backgroundColor: skeleton ? emptyColor : (instance.placeholderColor ?? emptyColor) }]}>
      <Image
        source={load && !skeleton ? source : null}
        style={styles.image}
        contentFit="cover"
        transition={ATLAS_PAGE_FADE_MS}
        // 按格位：槽位换了地方先清旧图；同一格位换内容（相似画布）不清，旧图渐变到新图
        recyclingKey={instance.instanceKey}
        // 同一个元素的各重复份共用一张解码好的图
        cachePolicy="memory-disk"
        priority={high ? 'high' : 'low'}
        allowDownscaling={!sharp}
        onLoadEnd={() => onReady(element.id)}
      />
    </View>
  );
});

const styles = StyleSheet.create((theme) => ({
  tile: {
    position: 'absolute',
    borderRadius: theme.borderRadius.element,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
}));
