/**
 * 画布放大后格子右上角的「打开」胶囊（m2750 getCanvasOpenPillItems + m2749 CanvasOpenPillOverlay / CanvasOpenPill，KI-54）。
 * 2026-12-06 从 InfiniteCanvas 拆出来：useCanvasOpenPills 算出哪些格子出胶囊、能不能点、透明度，
 * CanvasOpenPillOverlay 画在画布上层。
 */
import { useMemo, type MutableRefObject } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import type { CanvasInstance } from './canvasLayout';
import { MOTION_DURATION } from '../../theme/motion';

/** m2750（OPEN_PILL_RENDER_LIMIT 12 是 m2749 稳定列表用的上限；getCanvasOpenPillItems 自己 slice 24） */
const OPEN_PILL_CANDIDATE_LIMIT = 24;
const OPEN_PILL_SCALE = 2.5;
const OPEN_PILL_HIDE_SCALE = 2.32;
export const OPEN_PILL_MOUNT_SCALE = 2.15;
/** m2749 slot8 / 9 / 10、OPACITY_CONFIG */
const OPEN_PILL_WIDTH = 58;
const OPEN_PILL_HEIGHT = 30;
const OPEN_PILL_INSET = 10;
const OPEN_PILL_OPACITY_MS = MOTION_DURATION.fast;

export function useCanvasOpenPills({
  camera,
  instances,
  readyKeys,
  readyTick,
  scale,
  zoomOpenProgress,
}: {
  /** 最近一次镜头采样（canvasScheduler CameraSample） */
  camera: { x: number; y: number; scale: number };
  instances: CanvasInstance[];
  /** 图已加载的元素 id */
  readyKeys: MutableRefObject<Set<string>>;
  /** 图加载完的通知计数（触发重算用） */
  readyTick: number;
  scale: SharedValue<number>;
  zoomOpenProgress: SharedValue<number>;
}) {
  const bucketScale = Math.round(camera.scale * 4) / 4;
  /**
   * 「打开」胶囊（m2723 L690-878 → m2750 getCanvasOpenPillItems + m2749 CanvasOpenPillOverlay，KI-54）：
   * 相机缩放 ≥ OPEN_PILL_MOUNT_SCALE 时，取图已加载的可见实例，按实例中心到视口中心的距离排序，最多 OPEN_PILL_CANDIDATE_LIMIT 个；
   * isInteractive = 缩放 ≥ OPEN_PILL_SCALE。本版按缩放桶（0.25 一档）重算，参考版按 cameraSnapshot。
   */
  const openPillItems = useMemo(() => {
    if (bucketScale < OPEN_PILL_MOUNT_SCALE) return [];
    return instances
      .filter((it) => readyKeys.current.has(it.element.id))
      .map((it) => ({
        it,
        distance: Math.hypot(it.worldX + it.width / 2 - camera.x, it.worldY + it.height / 2 - camera.y),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, OPEN_PILL_CANDIDATE_LIMIT)
      .map((d) => d.it);
    // readyTick：图加载完的格子才能出胶囊
    // eslint-disable-next-line react-hooks/exhaustive-deps -- readyTick 是有意加的触发依赖（readyKeys 是 ref）
  }, [bucketScale, camera, instances, readyTick]);
  const openPillInteractive = bucketScale >= OPEN_PILL_SCALE;
  // 原 CanvasOpenPillOverlayTsx1 / Tsx2：开放进度 > 0.001 时隐藏；显示中缩放 < HIDE 才藏；没显示时缩放 ≥ OPEN_PILL_SCALE 才显
  const openPillVisible = useSharedValue(false);
  useAnimatedReaction(
    () => ({ s: scale.value, zoom: zoomOpenProgress.value }),
    ({ s, zoom }) => {
      const visible = openPillVisible.get();
      if (zoom > 0.001) {
        if (visible) openPillVisible.set(false);
        return;
      }
      if (visible) {
        if (s < OPEN_PILL_HIDE_SCALE) openPillVisible.set(false);
        return;
      }
      if (s >= OPEN_PILL_SCALE) openPillVisible.set(true);
    },
  );
  const openPillOpacity = useDerivedValue<number>(() => withTiming(openPillVisible.get() ? 1 : 0, { duration: OPEN_PILL_OPACITY_MS }));
  return { openPillItems, openPillInteractive, openPillOpacity };
}

export function CanvasOpenPillOverlay({
  openPillItems,
  openPillInteractive,
  openPillOpacity,
  camX,
  camY,
  scale,
  width,
  height,
  label,
  onOpenElement,
}: {
  openPillItems: CanvasInstance[];
  openPillInteractive: boolean;
  openPillOpacity: SharedValue<number>;
  camX: SharedValue<number>;
  camY: SharedValue<number>;
  scale: SharedValue<number>;
  width: number;
  height: number;
  label: string;
  onOpenElement: (element: CanvasInstance['element']) => void;
}) {
  return (
    <>
      {/* m2749：absoluteFill，没有胶囊时 pointerEvents none，否则 box-none */}
      <View pointerEvents={openPillItems.length > 0 ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
        {openPillItems.map((it) => (
          <CanvasOpenPill
            key={`open-pill:${it.instanceKey}`}
            instance={it}
            camX={camX}
            camY={camY}
            scale={scale}
            opacity={openPillOpacity}
            viewportWidth={width}
            viewportHeight={height}
            interactive={openPillInteractive}
            label={label}
            onPress={() => onOpenElement(it.element)}
          />
        ))}
      </View>
    </>
  );
}

/**
 * m2749 CanvasOpenPill：pillWrap 58×30 绝对定位（CanvasOpenPillOverlayTsx4：
 * translateX = panX + (item.x + item.width) × scale − OPEN_PILL_WIDTH − OPEN_PILL_INSET，
 * translateY = panY + item.y × scale + OPEN_PILL_INSET）；pill：全圆角、primary 底、左右 sm；
 * 文字 captionPlus、background 色；Pressable hitSlop 8，disabled = !isInteractive。
 * 本版镜头是「视口中心对着的世界坐标」，panX = W/2 − camX × scale。
 */
function CanvasOpenPill({
  instance,
  camX,
  camY,
  scale,
  opacity,
  viewportWidth,
  viewportHeight,
  interactive,
  label,
  onPress,
}: {
  instance: CanvasInstance;
  camX: SharedValue<number>;
  camY: SharedValue<number>;
  scale: SharedValue<number>;
  opacity: SharedValue<number>;
  viewportWidth: number;
  viewportHeight: number;
  interactive: boolean;
  label: string;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const s = scale.value;
    const panX = viewportWidth / 2 - camX.value * s;
    const panY = viewportHeight / 2 - camY.value * s;
    return {
      opacity: opacity.get(),
      transform: [
        { translateX: panX + (instance.worldX + instance.width) * s - OPEN_PILL_WIDTH - OPEN_PILL_INSET },
        { translateY: panY + instance.worldY * s + OPEN_PILL_INSET },
      ],
    };
  });
  return (
    <Animated.View style={[styles.pillWrap, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!interactive} hitSlop={8} onPress={onPress} style={styles.pill}>
        <Text style={styles.pillLabel}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  pillWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: OPEN_PILL_WIDTH,
    height: OPEN_PILL_HEIGHT,
  },
  pill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
    paddingHorizontal: theme.spacing.sm,
  },
  pillLabel: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.surfacePage,
  },
}));
