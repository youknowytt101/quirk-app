/**
 * 元素页多图的缩略图条（本版 2026-12-13 用户要求，代替参考版 m2685 MediaPageIndicator 的圆点页码 + 拖动刷页）：
 * 主图下面一排小缩略图，正中那张是当前页（描边、不压暗），其余压暗；描边粗细、透明度和亮度随离正中的距离连续变（StripThumb）。
 *
 * 交互（2026-12-13 第二版，用户要求「拖住动态滚动、始终选中居中的那张」）：
 * - 整排按位移 offset 平移：第 i 张的中心在 视口中心 + i × 间隔 − offset，offset = k × 间隔 时第 k 张正好在正中。
 * - 拖动：RNGH Pan 跟手改 offset（两端超出部分打折，有阻尼）；松手按速度往前推一段（PROJECTION_S 秒）再吸附到最近一张，弹簧过去。
 * - 拖动和吸附动画中，正中那张一变就让主图翻过去（onRequestPage → 图片页 usePhotoGestures 的 goToPage；2026-12-14 起 'instant' 瞬切，之前是 'fast' 横滑），
 *   并给一下选择触感（同参考版 m2685 刷页每换一页触发 selection）。
 * - 主图被横滑 / 点了某一张时，缩略图条跟着主图进度连续走（offset = progress × 间隔）；缩略图条自己被拖 / 在吸附时不跟，免得互相拉扯。
 * - 不用 ScrollView：和图片页的手势同走 RNGH Pan。
 *
 * - 图源用网格缩略图档（gridThumbnailSource，和瀑布流格子同一个 URL + 同一个键），组里每张就是组里那个元素的格子缩略图，多半已在磁盘；
 *   不下原图。一帖多图（没有 mediaElementIds）第一张和格子同键，其余按「格子键:第几张」。
 * - 行高固定 MEDIA_THUMBNAIL_STRIP_HEIGHT（图片页的文案给它让位，media/PhotoPage）。
 *
 * 位置和外观（2026-12-14 用户要求）：不再跟在主图下面，固定在页面底部操作栏上方（元素页挂在列表外面，不随页面滚动）；
 * 每个小格子是毛玻璃底（GlassBackdrop，模糊背后的页面），缩略图半透明叠在上面：正中那张透光弱（ACTIVE_IMAGE_OPACITY），
 * 其余更透（INACTIVE_IMAGE_OPACITY），随离正中的距离连续变。
 */
import type { ImageSource } from '@quirk/data';
import type { RefObject } from 'react';
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type LayoutChangeEvent, type ViewInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { darkTheme } from '@quirk/tokens/theme';

import { borderRadius } from '@quirk/tokens/tokens';
import { AppImage } from '../../components/AppImage';
import { CustomPressable } from '../../components/CustomPressable';
import { GlassBackdrop } from '../../components/GlassBackdrop';
import { useHapticsEnabled } from '../../state/preferences';
import { CONTENT_BLUR_RADIUS } from '../shared/tiles/useContentTreatment';

/** 缩略图条占的高度（含上下留白）；沿用原圆点页码触控区的 48，主图尺寸不变 */
export const MEDIA_THUMBNAIL_STRIP_HEIGHT = 48;
const THUMB_SIZE = 40;
const THUMB_GAP = 6;
const THUMB_RADIUS = borderRadius.xxs;
/** 相邻两张中心的距离 = 吸附间隔 */
const INTERVAL = THUMB_SIZE + THUMB_GAP;
/** 缩略图叠在毛玻璃上的不透明度：正中那张透光弱，其余更透 */
const ACTIVE_IMAGE_OPACITY = 0.92;
const INACTIVE_IMAGE_OPACITY = 0.4;
/** 拖过两端时的阻尼（超出部分按这个比例跟手） */
const EDGE_RESISTANCE = 0.35;
/** 松手后按速度往前推的时长（秒）：投影位置 = 当前 − 速度 × 这个值，再吸附到最近一张 */
const PROJECTION_S = 0.18;
/** 横向 6 激活，竖向 10 先动就让给别的手势（m2699） */
const ACTIVE_OFFSET_X = 6;
const FAIL_OFFSET_Y = 10;
const SNAP_SPRING = { mass: 1, damping: 120, stiffness: 900, overshootClamping: true };
/** 选中描边的粗细：正中那张 BORDER_WIDTH；离开正中时同步变细到一条线（BORDER_LINE_WIDTH）并淡出到消失 */
const BORDER_WIDTH = 2;
const BORDER_LINE_WIDTH = 0.5;

export type MediaThumbnail = { source: ImageSource | { uri: string }; cacheKey: string };

type Props = {
  thumbnails: MediaThumbnail[];
  /** 当前页 */
  page: number;
  /** 主图的连续页位（0 → 张数 − 1，图片页手势的 progress）；缩略图条跟着它走 */
  progress: SharedValue<number>;
  /** 不是当前元素 / 内容被模糊时不响应 */
  enabled: boolean;
  blurred: boolean;
  /** 安卓毛玻璃要模糊的内容（元素页把整页包在 BlurTargetView 里） */
  blurTarget?: RefObject<ViewInstance | null>;
  /** 挂不挂毛玻璃底（元素页在条隐去后卸掉，免得看不见的毛玻璃跟着页面滚动每帧重新模糊） */
  glass: boolean;
  onRequestPage: (page: number) => void;
};

export function MediaThumbnailStrip({ thumbnails, page, progress, enabled, blurred, blurTarget, glass, onRequestPage }: Props) {
  const { t } = useTranslation();
  const theme = darkTheme;
  const hapticsEnabled = useHapticsEnabled();
  const [viewportWidth, setViewportWidth] = useState(0);
  const count = thumbnails.length;
  const maxOffset = Math.max(count - 1, 0) * INTERVAL;
  // 整排位移（见文件头）；初值对准当前页
  const offset = useSharedValue(page * INTERVAL);
  // 缩略图条说了算的阶段：从按下拖动到「主图翻到位」为止，这期间不跟主图进度（见 releaseIfSettled）
  const driving = useSharedValue(false);
  // 吸附弹簧已停（只剩等主图到位）
  const snapDone = useSharedValue(false);
  // 缩略图条要主图去的那一页（-1 = 没有）
  const targetPage = useSharedValue(-1);
  const dragStart = useSharedValue(0);
  // 描边锁定的那一张：拖动 / 点按后到主图翻到位之前固定在目标上，不随主图翻页途中经过的页闪（null = 跟主图当前页）
  const [lockedPage, setLockedPage] = useState<number | null>(null);
  // 主图实际停在 / 经过的那一页（按 progress 取整，不用外面传的 page：两边各自初始化，热重载 / 换元素时可能对不上）
  const [currentPage, setCurrentPage] = useState(page);
  useAnimatedReaction(
    () => Math.round(progress.get()),
    (value, previous) => {
      if (value !== previous) runOnJS(setCurrentPage)(value);
    },
  );
  const selected = lockedPage ?? currentPage;
  // 选中描边：深色主题纯白，浅色主题 tertiary（同原圆点页码的 onBackground）
  const activeBorder = theme.isDark ? darkTheme.colors.onMedia : darkTheme.colors.textTertiary;

  const onCenterChange = (index: number) => {
    setLockedPage(index);
    onRequestPage(index);
    if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
  };
  const unlock = () => setLockedPage(null);

  /**
   * 交回控制权：吸附弹簧停了，并且主图已经翻到目标页（主图换页带动画时可能比缩略图条的吸附慢得多，例如原来的 fast 弹簧阻尼很大、尾巴长），
   * 或者主图正在离目标越来越远（用户转去拖主图了）。之前吸附一停就跟主图进度，主图还在半路，缩略图条被拽回去再追上来，就是来回弹。
   */
  const settle = () => {
    'worklet';
    driving.set(false);
    snapDone.set(false);
    targetPage.set(-1);
    runOnJS(unlock)();
  };

  // 主图翻页 / 横滑时跟着走；缩略图条说了算时只看主图到没到位
  useAnimatedReaction(
    () => progress.get(),
    (position, previous) => {
      const target = targetPage.get();
      if (driving.get()) {
        if (!snapDone.get() || target < 0) return;
        const distance = Math.abs(position - target);
        const movingAway = previous != null && distance > Math.abs(previous - target) + 0.001;
        if (distance < 0.01 || movingAway) settle();
        else return;
      } else if (target >= 0 && Math.abs(position - target) < 0.01) {
        // 点按翻页到位：解开描边锁
        targetPage.set(-1);
        runOnJS(unlock)();
      }
      offset.set(position * INTERVAL);
    },
  );

  // 缩略图条自己在动时，正中那张一变就翻主图
  useAnimatedReaction(
    () => Math.min(count - 1, Math.max(0, Math.round(offset.get() / INTERVAL))),
    (center, previous) => {
      if (driving.get() && previous != null && center !== previous) {
        targetPage.set(center);
        runOnJS(onCenterChange)(center);
      }
    },
  );

  // 手势对象按配置记住：拖动中重渲染（描边变了）不换新对象。回调里只读 shared value / progress（稳定）和 count / maxOffset
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled && count > 1)
        .activeOffsetX([-ACTIVE_OFFSET_X, ACTIVE_OFFSET_X])
        .failOffsetY([-FAIL_OFFSET_Y, FAIL_OFFSET_Y])
        .onStart(() => {
          cancelAnimation(offset);
          driving.set(true);
          snapDone.set(false);
          dragStart.set(offset.get());
        })
        .onUpdate((event) => {
          const raw = dragStart.get() - event.translationX;
          // 两端外打折
          const next = raw < 0 ? raw * EDGE_RESISTANCE : raw > maxOffset ? maxOffset + (raw - maxOffset) * EDGE_RESISTANCE : raw;
          offset.set(next);
        })
        .onEnd((event) => {
          const projected = offset.get() - event.velocityX * PROJECTION_S;
          const index = Math.min(count - 1, Math.max(0, Math.round(projected / INTERVAL)));
          offset.set(
            withSpring(index * INTERVAL, SNAP_SPRING, (finished) => {
              if (!finished) return;
              snapDone.set(true);
              // 拖了又放回原页（正中那张没变过）：没有要等的主图翻页
              if (targetPage.get() < 0 || Math.abs(progress.get() - targetPage.get()) < 0.01) settle();
            }),
          );
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 见上：其余依赖都是稳定的 shared value / worklet
    [enabled, count, maxOffset],
  );

  // 视口宽也放进 shared value 给 rowStyle 读：只靠 state 时，条在详情回来那一刻挂上，动画样式偶尔还拿着量到之前的 0，整排偏左半格
  const viewportWidthSV = useSharedValue(0);
  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (viewportWidthSV.get() - THUMB_SIZE) / 2 - offset.get() }],
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    viewportWidthSV.set(event.nativeEvent.layout.width);
    setViewportWidth(event.nativeEvent.layout.width);
  };

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.viewport} onLayout={onLayout} accessibilityLabel={t('element.mediaPages')}>
        {viewportWidth > 0 ? (
          <Animated.View style={[styles.track, rowStyle]}>
            {thumbnails.map((thumb, index) => (
              <StripThumb
                key={thumb.cacheKey}
                thumb={thumb}
                index={index}
                offset={offset}
                borderColor={activeBorder}
                blurred={blurred}
                blurTarget={blurTarget}
                glass={glass}
                enabled={enabled}
                accessibilityLabel={t('element.mediaPagePosition', { page: index + 1, count })}
                selected={index === selected}
                onPress={() => {
                  if (index === selected) return;
                  targetPage.set(index);
                  setLockedPage(index);
                  onRequestPage(index);
                }}
              />
            ))}
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/**
 * 一张缩略图：毛玻璃底 + 半透明缩略图 + 选中描边。描边和缩略图不透明度按它离正中的距离连续插值（2026-12-13 用户要求「选中描边动态显示、动态消失」）：
 * 距离 0 → 描边全显、缩略图 ACTIVE_IMAGE_OPACITY；距离 ≥ 1 个间隔 → 描边消失、缩略图 INACTIVE_IMAGE_OPACITY（更透，透出毛玻璃）。
 * 描边粗细和显隐用同一个 nearness 同步插值（2026-12-21 用户要求「变细的同时逐渐隐藏，划入时从隐藏自然到显示」）：
 * nearness 1 → 0 时，粗细从 BORDER_WIDTH 收到一条线（BORDER_LINE_WIDTH），不透明度同时从 1 淡到 0；
 * 划入时反过来，同一条进度上同步淡入、加粗，不分成先变细再淡出两段。
 * 拖动、吸附、跟主图翻页时 offset 都在连续变，描边就跟着变，不另起定时动画。
 */
function StripThumb({
  thumb,
  index,
  offset,
  borderColor,
  blurred,
  blurTarget,
  glass,
  enabled,
  accessibilityLabel,
  selected,
  onPress,
}: {
  thumb: MediaThumbnail;
  index: number;
  offset: SharedValue<number>;
  borderColor: string;
  blurred: boolean;
  blurTarget?: RefObject<ViewInstance | null>;
  glass: boolean;
  enabled: boolean;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  const nearness = useDerivedValue(() => 1 - Math.min(1, Math.abs(offset.get() / INTERVAL - index)));
  const imageStyle = useAnimatedStyle(() => ({ opacity: INACTIVE_IMAGE_OPACITY + (ACTIVE_IMAGE_OPACITY - INACTIVE_IMAGE_OPACITY) * nearness.get() }));
  const borderStyle = useAnimatedStyle(() => {
    const n = nearness.get();
    return {
      borderWidth: interpolate(n, [0, 1], [BORDER_LINE_WIDTH, BORDER_WIDTH], Extrapolation.CLAMP),
      opacity: interpolate(n, [0, 1], [0, 1], Extrapolation.CLAMP),
    };
  });
  return (
    <CustomPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled: !enabled }}
      disabled={!enabled}
      haptics={false}
      onPress={onPress}
      style={styles.thumb}
    >
      {glass ? <GlassBackdrop blurTarget={blurTarget} borderRadius={THUMB_RADIUS} /> : null}
      <Animated.View style={[styles.image, imageStyle]}>
        <AppImage
          source={thumb.source}
          cacheKey={thumb.cacheKey}
          style={styles.image}
          contentFit="cover"
          transition={0}
          blurRadius={blurred ? CONTENT_BLUR_RADIUS : 0}
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.border, { borderColor }, borderStyle]} />
    </CustomPressable>
  );
}

const styles = StyleSheet.create({
  viewport: {
    height: MEDIA_THUMBNAIL_STRIP_HEIGHT,
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: THUMB_GAP,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_RADIUS,
    overflow: 'hidden',
  },
  /** 选中描边：盖在图上，粗细和透明度随离正中的距离变（StripThumb borderStyle） */
  border: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: THUMB_RADIUS,
    borderWidth: BORDER_WIDTH,
  },
  /** 图片自己也带圆角并裁切：Android 上外层 Pressable（带缩放 transform）的 overflow hidden 裁不住圆角，直角会从描边外露出来 */
  image: {
    width: '100%',
    height: '100%',
    borderRadius: THUMB_RADIUS,
    overflow: 'hidden',
  },
});
