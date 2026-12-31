/**
 * 主页背景图（本版自有，2026-12-22 用户要求，类似 X）：从屏幕最顶上铺到头像中间，宽 3 : 高 1；顶栏浮在它上面，往上滚时顶栏底色渐显盖住它。
 * 没设过的显示一块纯色底，所有主页版式一致。上沿垫一层页面底色的渐变，状态栏和顶栏图标压在亮图上也看得清。
 * 下拉刷新时整页往下走，图的上沿留在屏幕顶、跟着放大填住空隙并变模糊，松手还原（2026-12-23 用户要求）：模糊用另一张固定模糊的同一张图淡进来，不逐帧改模糊半径。
 */
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data/models/content';
import { AppImage } from '../../components/AppImage';
import { REFRESH_MAX_PULL } from '../../components/CustomRefreshControl';
import { PROFILE_BANNER_ASPECT } from '../shared/profileBanner';
import { glassFill } from '../../theme/barConstants';
import { MOTION_DURATION } from '../../theme/motion';

/** 头像压在背景图上的高度（头像 80 的一半） */
export const PROFILE_BANNER_OVERLAP = 40;
/** 顶栏下面至少露出这么高（再加头像压住的一半） */
const MIN_BELOW_TOP_BAR = PROFILE_BANNER_OVERLAP + 16;
const SCRIM_ALPHA = 0.55;
/** 模糊图的半径 */
const PULL_BLUR = 24;
/** 渐变铺满：普通对象，网页上 unistyles 样式传给第三方组件不认 */
const FILL = { flex: 1 } as const;
const IMAGE_LAYER = { position: 'absolute', left: 0, right: 0, bottom: 0, transformOrigin: 'bottom' } as const;
const SCRIM_LAYER = { position: 'absolute', top: REFRESH_MAX_PULL, left: 0, right: 0 } as const;
const LAYER = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export const profileBannerHeight = (width: number, topBarHeight: number) =>
  Math.round(Math.max(width / PROFILE_BANNER_ASPECT, topBarHeight + MIN_BELOW_TOP_BAR));

/** 放在头部最上面：往上伸到顶栏后面，自己只占顶栏以下、头像以上的那一段 */
type Props = {
  source: ImageSource | null | undefined;
  height: number;
  topBarHeight: number;
  /** 下拉刷新拉开的距离（CustomRefreshControl stretch） */
  stretch: SharedValue<number>;
};

export function ProfileBanner({ source, height, topBarHeight, stretch }: Props) {
  const { theme } = useUnistyles();
  const page = theme.colors.surfacePage;
  // 以下沿为准放大：下沿跟着整页走，上沿正好留在屏幕顶
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ scale: (height + stretch.get()) / height }] }));
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -stretch.get() }] }));
  const blurStyle = useAnimatedStyle(() => ({ opacity: interpolate(stretch.get(), [0, REFRESH_MAX_PULL * 0.75], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View style={{ height: height - topBarHeight - PROFILE_BANNER_OVERLAP }} pointerEvents="none">
      {/* 上面多留一截给放大的图，左右超出的裁掉 */}
      <View testID="profile.banner" style={[styles.clip, { top: -topBarHeight - REFRESH_MAX_PULL, height: height + REFRESH_MAX_PULL }]}>
        <Animated.View style={[IMAGE_LAYER, { height, backgroundColor: theme.colors.surfaceCard }, zoomStyle]}>
          {source ? (
            <>
              <AppImage source={source} style={styles.image} contentFit="cover" transition={MOTION_DURATION.base} />
              <Animated.View style={[LAYER, blurStyle]}>
                <AppImage source={source} style={styles.image} contentFit="cover" blurRadius={PULL_BLUR} />
              </Animated.View>
            </>
          ) : null}
        </Animated.View>
        <Animated.View style={[SCRIM_LAYER, { height: topBarHeight }, pinStyle]}>
          <LinearGradient colors={[glassFill(page, SCRIM_ALPHA), glassFill(page, 0)]} style={FILL} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
});
