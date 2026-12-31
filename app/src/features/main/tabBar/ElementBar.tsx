/**
 * 元素详情页的底部操作栏内容（m2108 ElementActionTabBarContent）和单个黑色回顶圆钮内容（m2195）。
 *
 * 参考版这两种内容都画在动态栏同一个容器里（m2056 getBarTargets）：
 * - element：容器 TAB_BAR_ELEMENT_ACTION_BAR_WIDTH 162 × TAB_BAR_HEIGHT_DEFAULT 62，正中居中，
 *   里面是黑色 Save 药丸；左右各一个 TAB_BAR_ELEMENT_ACTION_BAR_BUTTON_SIZE 60 的圆钮（分享 / 更多），
 *   本版右边圆钮是评论气泡（开互动面板）。2026-12-03 曾改成「评论」药丸 + 书签收藏，2026-12-05 用户要求换回：中间 Save 药丸、右边评论。
 *   距容器 TAB_BAR_ACTION_GAP 10，随内容层一起淡入 + 缩放（m2108 ElementActionTabBarContentTsx3）。
 *   设计参考量到 Save `[327,2132][753,2295]` = 162×62dp。
 * - scroll-to-top（合集相似页）：容器 62 见方，surfaceInverted 底 + ChevronUp 20。
 * 这里只负责铺满容器的内容；容器几何、淡入缩放由 DynamicBar 统一做。
 * 2026-12-15 用户要求底栏统一毛玻璃：两侧圆钮垫 GlassBackdrop + 半透明 surfaceGlass；两种回顶钮不再自带底色，直接露出容器的毛玻璃底
 * （scroll-to-top 原来是 surfaceInverted 深底 + inverted 箭头，跟着改成 primary 箭头）。中间黑色 Save 药丸是主操作，保持实心。
 * 2026-12-15 用户要求：左边圆钮不再分享，改开收藏者 / 合集面板（原来详情页左下角的收藏者头像列已去掉），图标是发布人头像
 * （OwnerAvatarIcon，样子同底栏「我的」TabBarProfileIcon：extraSmall 24 头像）；分享只留在互动面板里。
 * 2026-12-24 用户定图片页 / 视频页固定黑底：这套栏只在那两页出现，一律用深色主题的颜色（套 ScopedTheme 在动态栏里不生效）。
 * 别的页可以借用这套栏（ElementBarActions 的 left / right / saveLabels，2026-12-15 为漫画阅读页加的，漫画 2026-12-20 已删）。
 */
import { useEffect, useRef, type RefObject } from 'react';
import { Text, View, type ViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { darkTheme } from '@quirk/tokens/theme';

import { Avatar } from '../../../components/Avatar';
import { CustomPressable } from '../../../components/CustomPressable';
import { GlassBackdrop } from '../../../components/GlassBackdrop';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { CheckIcon, ChevronUpIcon } from '../../../components/icons/SvgIcons';
import { useUserAvatarUrl } from '@quirk/data/queries/smallQueries';
import { BAR_PILL_RADIUS, BAR_SHADOW, TAB_BAR_ACTION_GAP, TAB_BAR_ELEMENT_ACTION_BAR_BUTTON_SIZE, TAB_BAR_HEIGHT_DEFAULT } from '../../../theme/barConstants';
import type { ElementBarActions } from '../../../state/tabBarStore';
import { MOTION_DURATION, MOTION_EASING } from '../../../theme/motion';

/** m1747 常量 */
const TAB_BAR_ELEMENT_SAVE_CROSSFADE_DURATION = MOTION_DURATION.slow;
const TAB_BAR_ELEMENT_SAVE_SHRINK_SCALE = 0.7;
const TAB_BAR_ELEMENT_SAVE_ICON_GAP = 6;
const TAB_BAR_ELEMENT_SAVED_CENTER_OFFSET = -2;

/**
 * Save ↔ Saved 交叉淡化（m2108 ElementActionTabBarContentTsx1/Tsx2 + m2175 getSaveCrossfadeStyle）。
 * 参考版 worklet 原文（m2175 saveCrossfadeTs2）：
 *   const clamped = Math.min(Math.max(progress, 0), 1);
 *   layer === 'save' ? (half = min(clamped, 0.5) * 2, {opacity: 1 - half, scale: lerp(1, 0.7, half)})
 *                    : (half = max(clamped - 0.5, 0) * 2, {opacity: half, scale: lerp(0.7, 1, half)});
 * 即前半程 Save 缩到 0.7 并淡出，后半程 Saved 从 0.7 放回 1 并淡入，两层不同时可见。
 * 进度：savedProgress 初值 = saved ? 1 : 0；
 *   m2108 的 effect 里 `savedProgress.set(animate ? withTiming(target, {duration: 375,
 *   easing: Easing.inOut(Easing.ease)}) : target)`；
 *   animate = !reducedMotion && m2175 shouldAnimateSaveCrossfade(prev, next)，
 *   后者要求 **同一个 elementId 且收藏态真的变了**，所以换元素、首次挂载都不播放，只是直接落到终值。
 */
function lerp(from: number, to: number, progress: number) {
  'worklet';
  return from + (to - from) * progress;
}

function SaveCrossfade({ saved, elementId, saveLabel, savedLabel }: { saved: boolean; elementId?: string; saveLabel: string; savedLabel: string }) {
  const theme = darkTheme;
  const reducedMotion = useReducedMotion();
  const savedProgress = useSharedValue(saved ? 1 : 0);
  const prev = useRef<{ elementId?: string; saved: boolean }>({ elementId, saved });

  useEffect(() => {
    const animate = !reducedMotion && elementId != null && prev.current.elementId === elementId && prev.current.saved !== saved;
    prev.current = { elementId, saved };
    const target = saved ? 1 : 0;
    savedProgress.set(
      animate
        ? withTiming(target, {
            duration: TAB_BAR_ELEMENT_SAVE_CROSSFADE_DURATION,
            easing: MOTION_EASING.standard,
          })
        : target,
    );
  }, [saved, elementId, reducedMotion, savedProgress]);

  const saveStyle = useAnimatedStyle(() => {
    const clamped = Math.min(Math.max(savedProgress.get(), 0), 1);
    const half = Math.min(clamped, 0.5) * 2;
    return { opacity: 1 - half, transform: [{ scale: lerp(1, TAB_BAR_ELEMENT_SAVE_SHRINK_SCALE, half) }] };
  });

  const savedStyle = useAnimatedStyle(() => {
    const clamped = Math.min(Math.max(savedProgress.get(), 0), 1);
    const half = Math.max(clamped - 0.5, 0) * 2;
    return { opacity: half, transform: [{ scale: lerp(TAB_BAR_ELEMENT_SAVE_SHRINK_SCALE, 1, half) }] };
  });

  return (
    <>
      <Animated.View style={[styles.crossfadeLayer, saveStyle]} pointerEvents="none">
        <Text style={styles.label} allowFontScaling={false} numberOfLines={1}>
          {saveLabel}
        </Text>
      </Animated.View>
      <Animated.View style={[styles.crossfadeLayer, styles.savedLayer, savedStyle]} pointerEvents="none">
        <CheckIcon size={24} color={theme.colors.onAction} />
        <Text style={styles.label} allowFontScaling={false} numberOfLines={1}>
          {savedLabel}
        </Text>
      </Animated.View>
    </>
  );
}

/** m2195 ScrollToTopTabBarContent：参考版 surfaceInverted 底、ChevronUp 20（inverted 色）；本版露出容器毛玻璃底、primary 箭头（见文件头） */
export function ScrollToTopContent({ onPress, label }: { onPress: () => void; label: string }) {
  // 回顶钮别的页也用，跟应用主题
  const { theme } = useUnistyles();
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.fill}>
      <ChevronUpIcon size={20} color={theme.colors.textPrimary} />
    </CustomPressable>
  );
}

/** 发布人头像（取法同 TabBarProfileIcon：GetUserProfile 缓存里的 avatarUrl；没有头像图时按 id 画默认头像） */
function OwnerAvatarIcon({ ownerId }: { ownerId?: string }) {
  const { avatarUrl, avatarSource } = useUserAvatarUrl(ownerId);
  return <Avatar key={`${ownerId ?? ''}-${avatarUrl}`} size="extraSmall" source={avatarSource} seed={ownerId} />;
}

export function ElementBarContent({
  actions,
  t,
  blurTarget,
}: {
  actions: ElementBarActions;
  t: (key: string) => string;
  /** 两侧圆钮毛玻璃模糊的内容（安卓，见 GlassBackdrop） */
  blurTarget?: RefObject<ViewInstance | null>;
}) {
  const theme = darkTheme;
  const saveLabel = actions.saveLabels?.save ?? t('element.saveAction');
  const savedLabel = actions.saveLabels?.saved ?? t('element.saved');

  return (
    <>
      <View style={[styles.side, styles.sideLeft]}>
        <View style={styles.shadow} />
        <GlassBackdrop blurTarget={blurTarget} borderRadius={SIDE / 2} dark />
        <CustomPressable
          accessibilityRole="button"
          accessibilityLabel={actions.left?.label ?? t('element.savedBy')}
          onPress={actions.onConnections}
          style={styles.roundButton}
        >
          {actions.left?.icon ?? <OwnerAvatarIcon ownerId={actions.ownerId} />}
        </CustomPressable>
      </View>

      <CustomPressable accessibilityRole="button" accessibilityLabel={savedLabel} onPress={actions.onSave} style={[styles.fill, styles.centerAction]}>
        <SaveCrossfade saved={actions.saved} elementId={actions.elementId} saveLabel={saveLabel} savedLabel={savedLabel} />
      </CustomPressable>

      <View style={[styles.side, styles.sideRight]}>
        <View style={styles.shadow} />
        <GlassBackdrop blurTarget={blurTarget} borderRadius={SIDE / 2} dark />
        {/* 点了开互动面板（评论 + 操作），所以用底栏消息那个气泡图标（2026-12-03 用户要求，原来是三个点 MoreIcon） */}
        <CustomPressable
          accessibilityRole="button"
          accessibilityLabel={actions.right?.label ?? t('comments.title')}
          onPress={actions.onMore}
          style={styles.roundButton}
        >
          {actions.right?.icon ?? <ChatTabIcon size={24} color={theme.colors.textPrimary} />}
        </CustomPressable>
      </View>
    </>
  );
}

const SIDE = TAB_BAR_ELEMENT_ACTION_BAR_BUTTON_SIZE;
const SIDE_OFFSET = -(TAB_BAR_ACTION_GAP + SIDE);

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: BAR_PILL_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  side: {
    position: 'absolute',
    top: (TAB_BAR_HEIGHT_DEFAULT - SIDE) / 2,
    width: SIDE,
    height: SIDE,
    borderRadius: SIDE / 2,
  },
  sideLeft: { left: SIDE_OFFSET },
  sideRight: { right: SIDE_OFFSET },
  shadow: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: BAR_PILL_RADIUS,
    boxShadow: BAR_SHADOW,
    pointerEvents: 'none',
  },
  roundButton: {
    width: '100%',
    height: '100%',
    borderRadius: SIDE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: darkTheme.colors.surfaceGlass,
  },
  // m2108 centerAction + background：黑底药丸
  centerAction: { backgroundColor: darkTheme.colors.actionPrimary },
  // m2108 crossfadeLayer：{...absoluteFill, row, 居中, gap TAB_BAR_ELEMENT_SAVE_ICON_GAP 6}
  crossfadeLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: TAB_BAR_ELEMENT_SAVE_ICON_GAP,
  },
  // m2108 savedLayer：left TAB_BAR_ELEMENT_SAVED_CENTER_OFFSET −2（带勾时整体往左挪 2）
  savedLayer: { left: TAB_BAR_ELEMENT_SAVED_CENTER_OFFSET },
  // m2108 label：typography.bodyMedium + colors.onAction
  label: {
    ...darkTheme.typography.bodyMedium,
    color: darkTheme.colors.onAction,
  },
});
