/**
 * 画布底部种子条（m2718 CanvasSeedHistoryBar / CanvasSeedHistoryCard，6f-2b；2026-11-22 逐项对照源码重做）：
 * - 显示 items.slice(0, 5).reverse()（最新的在最右）；key `${elementId}:${createdAt}`（重新点成种子会重挂、从右边进场）
 * - overlay：absolute、左右 0、bottom = insets.bottom + 4、居中；pointerEvents box-none
 * - stack：row、alignItems center、padding 15；底板 background（pointerEvents none、absoluteFill、圆角 20、overflow hidden、
 *   0.5 边框 surfaceBorder、background 80% 不透明）
 * - cardFrame(index, rotation, pressed)：40×40，index ≠ 0 时 marginLeft −6，rotate = id 哈希（h = h*31 + charCode | 0；
 *   abs(h) % 1001 / 100 − 5，toFixed(2) 度），zIndex 按住时 100、否则 index + 1
 * - cardMotion（100%）：只有「条里不止一张且是最右那张」才带入场动画（isEntering）：opacity 0→1 300ms；
 *   translateX 20→0、scale 0.5→1 用 spring(damping 18, mass 1, stiffness 260, velocity 0.5)
 * - card（100%、圆角 xs、overflow hidden、2 边框 elevated、底 emptyCardBackground），accessible button；
 *   按住进度 pressProgress = spring(按住 ? 1 : 0, {damping 18, mass 1, stiffness 260})，translateY = p × −75、scale = 1 + p × 0.9
 * - 图：getElementLayoutInfo(element).imageUrls[0]（画布图集同一张 w=400 的图），expo-image cachePolicy memory-disk、cover、不自动播放；
 *   本版用画布格子同一张缩略图（`id:thumb` 键，格子刚显示过、已在缓存里），原来用原图会一直空白
 * - 手势（原 getItemAtPageX）：条宽 = 70 + max(0, n−1) × 34、按屏宽居中；x = pageX − 条左边 − 15；
 *   x < 3 或 x > (n−1) × 34 + 37 → 没按在卡上；否则 index = clamp(floor((x − 3) / 34), 0, n−1)。
 *   grant / move 更新按住的卡；松手清掉，按在卡上才 onItemPress；被抢走（terminate）清掉；不让出 responder
 */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { borderRadius } from '@quirk/tokens/tokens';
import type { FeedElement } from '@quirk/data';
import { concentricRadius } from '../../theme/radius';
import { tileThumbnailPlaceholder } from '../shared/tiles/tileImage';
import { MOTION_DURATION, MOTION_SPRING } from '../../theme/motion';

export type SeedHistoryItem = {
  createdAt: number;
  datasetKey: string;
  element: FeedElement;
  elementId: string;
  sourceIndex: number;
};

/** m2717 closure slot20 / m2718 slot13：种子历史最多 5 条 */
export const SEED_HISTORY_LIMIT = 5;

const CARD_SIZE = 40;
const CARD_MARGIN_LEFT = -6;
const CARD_STEP = 34;
const STACK_PADDING = 15;
const STACK_RADIUS = borderRadius.lg;
const PRESSED_SCALE = 1.9;
const PRESSED_TRANSLATE_Y = -75;
const PRESSED_Z_INDEX = 100;
const ENTERING_TRANSLATE_X = 20;
const ENTERING_SCALE = 0.5;
const ENTERING_SPRING = MOTION_SPRING.lively;
const PRESS_SPRING = MOTION_SPRING.lively;

/** 原 CanvasSeedHistoryCard 里内联的旋转哈希 */
function rotationFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 1001) / 100 - 5).toFixed(2);
}

/** 原 getStackWidth：两边 padding + 第一张 + 后面每张 34 */
function getStackWidth(count: number) {
  return STACK_PADDING * 2 + CARD_SIZE + Math.max(0, count - 1) * CARD_STEP;
}

/** 原 getItemAtPageX：没按在卡上返回 null */
function getItemAtPageX<T>(pageX: number, items: T[], screenWidth: number): T | null {
  const x = pageX - (screenWidth - getStackWidth(items.length)) / 2 - STACK_PADDING;
  const half = -CARD_MARGIN_LEFT / 2;
  if (x < half || x > (items.length - 1) * CARD_STEP + CARD_SIZE / 2 + 17) return null;
  const index = Math.min(items.length - 1, Math.max(0, Math.floor((x - half) / CARD_STEP)));
  return items[index] ?? null;
}

type Props = {
  items: SeedHistoryItem[];
  onItemPress: (item: SeedHistoryItem) => void;
};

export function SeedHistoryBar({ items, onItemPress }: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [pressedId, setPressedId] = useState<string | null>(null);
  if (items.length === 0) return null;
  const visible = items.slice(0, SEED_HISTORY_LIMIT).reverse();

  // 原 updatePressedItem：手指下的卡变了才更新
  const updatePressedItem = (e: GestureResponderEvent) => {
    const id = getItemAtPageX(e.nativeEvent.pageX, visible, screenWidth)?.elementId ?? null;
    setPressedId((current) => (current === id ? current : id));
  };

  return (
    <View style={[styles.overlay, { bottom: insets.bottom + 4 }]} pointerEvents="box-none">
      <View
        style={styles.stack}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={updatePressedItem}
        onResponderMove={updatePressedItem}
        onResponderRelease={(e) => {
          const item = getItemAtPageX(e.nativeEvent.pageX, visible, screenWidth);
          setPressedId(null);
          if (item != null) onItemPress(item);
        }}
        onResponderTerminate={() => setPressedId(null)}
      >
        <View pointerEvents="none" style={styles.background} />
        {visible.map((item, index) => (
          <SeedCard
            key={`${item.elementId}:${item.createdAt}`}
            index={index}
            item={item}
            isEntering={items.length > 1 && index === visible.length - 1}
            isPressed={pressedId === item.elementId}
            onPress={onItemPress}
          />
        ))}
      </View>
    </View>
  );
}

function SeedCard({
  index,
  item,
  isEntering,
  isPressed,
  onPress,
}: {
  index: number;
  item: SeedHistoryItem;
  isEntering: boolean;
  isPressed: boolean;
  onPress: (item: SeedHistoryItem) => void;
}) {
  // 入场（原 CanvasSeedHistoryBarTsx1，Reanimated entering）：只在挂上时是 isEntering 才跑
  const [entering] = useState(isEntering);
  const opacity = useSharedValue(entering ? 0 : 1);
  const enterX = useSharedValue(entering ? ENTERING_TRANSLATE_X : 0);
  const enterScale = useSharedValue(entering ? ENTERING_SCALE : 1);
  useEffect(() => {
    if (!entering) return;
    opacity.set(withTiming(1, { duration: MOTION_DURATION.base }));
    enterX.set(withSpring(0, ENTERING_SPRING));
    enterScale.set(withSpring(1, ENTERING_SPRING));
  }, [entering, opacity, enterX, enterScale]);
  const motionStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: enterX.get() }, { scale: enterScale.get() }],
  }));

  // 按住（原 t2 + CanvasSeedHistoryBarTsx2）
  const pressProgress = useSharedValue(0);
  useEffect(() => {
    pressProgress.set(withSpring(isPressed ? 1 : 0, PRESS_SPRING));
  }, [isPressed, pressProgress]);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pressProgress.get() * PRESSED_TRANSLATE_Y }, { scale: 1 + pressProgress.get() * (PRESSED_SCALE - 1) }],
  }));

  const frame = {
    marginLeft: index !== 0 ? CARD_MARGIN_LEFT : 0,
    transform: [{ rotate: `${rotationFor(item.elementId)}deg` }],
    zIndex: isPressed ? PRESSED_Z_INDEX : index + 1,
  };
  const source = tileThumbnailPlaceholder(item.element.id, item.element.image);

  return (
    <View style={[styles.cardFrame, frame]}>
      <Animated.View style={[styles.cardMotion, motionStyle]}>
        <Animated.View accessible accessibilityRole="button" onAccessibilityTap={() => onPress(item)} style={[styles.card, pressStyle]}>
          {source != null ? <Image source={source} style={styles.image} autoplay={false} cachePolicy="memory-disk" contentFit="cover" /> : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  stack: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: STACK_PADDING,
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: STACK_RADIUS,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: `${theme.colors.surfacePage}CC`,
  },
  cardFrame: {
    width: CARD_SIZE,
    height: CARD_SIZE,
  },
  cardMotion: { width: '100%', height: '100%' },
  card: {
    width: '100%',
    height: '100%',
    // 同心：卡片贴着底板的角，底板圆角 STACK_RADIUS、内边距 STACK_PADDING（底板描边画在 padding 区里，不另加）
    borderRadius: concentricRadius(STACK_RADIUS, STACK_PADDING),
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: theme.colors.surfaceCard,
    backgroundColor: theme.colors.surfaceSheetCard,
  },
  image: { width: '100%', height: '100%' },
}));
