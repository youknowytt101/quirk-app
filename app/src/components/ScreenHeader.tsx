/**
 * 通用页头（m2250 ScreenHeader）。设置类页面也用它（m2285 SettingsHeader 2026-12-23 合并进来，见 transparent / embedded）。
 * - root：zIndex 110 + 底色 colors.surfacePage，paddingTop 顶部安全区
 * - 内容行：高 HEADER_CONTENT_HEIGHT 48（参考版 64）、左右 HEADER_HORIZONTAL_INSET 16、
 *   space-between、gap spacing.xxs
 * - 左边 HEADER_CONTROL_SIZE 40 的返回按钮：纯图标、无底色（HeaderBackButton，2026-12-18 用户定全站顶栏按钮一律纯图标；
 *   之前是 IconButton secondary 灰圆底，11-24 用户曾要求恢复参考版圆底，以 12-18 为准）
 * - 底色 colors.surfacePage（标题页：顶栏底色同页面底色；页面底色不是 colors.surfacePage 的用 containerStyle 改）
 * - 标题绝对居中（headerTitleContainer），typography.headline2、maxWidth 60%
 * - 右边放 actions，没有时用一个同宽的占位撑住布局
 * - 没有底部分割线（2026-11-24 用户要求去掉所有标题栏 / 副标题栏的分割线（11-23 加的））
 * - 按钮以外的地方点一下：当前页主列表回顶（2026-12-19 用户要求「点屏幕顶部回顶」，state/scrollToTop，ScrollToTopLayer 垫在最下层）；
 *   pointerEvents="box-none"（浮在内容上、空白处要点穿）时不接
 */
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { HEADER_CONTENT_HEIGHT, HEADER_CONTROL_SIZE, HEADER_HORIZONTAL_INSET } from '../theme/barConstants';
import { HeaderBackButton } from './HeaderIconButton';
import { ScrollToTopLayer } from './ScrollToTopLayer';

export function ScreenHeader({
  title,
  onBack,
  backLabel,
  actions,
  containerStyle,
  pointerEvents,
  transparent = false,
  embedded = false,
}: {
  title?: string;
  onBack?: () => void;
  /** 不传是「返回」 */
  backLabel?: string;
  actions?: ReactNode;
  /** m2250 containerStyle（画布页传透明底、绝对定位浮在内容上） */
  containerStyle?: StyleProp<ViewStyle>;
  pointerEvents?: 'box-none' | 'auto';
  /** 不垫底色，跟着页面容器走（设置类分组页） */
  transparent?: boolean;
  /** 页面容器已经给了顶部安全区和左右边距时传，也不垫底色 */
  embedded?: boolean;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.root, transparent || embedded ? styles.clear : null, { paddingTop: embedded ? 0 : insets.top }, containerStyle]}
      pointerEvents={pointerEvents}
    >
      <View style={[styles.content, embedded ? styles.flush : null]} pointerEvents={pointerEvents}>
        {/* 按钮以外的地方点了回顶，垫在最下层；box-none（空白处要点穿）时不垫 */}
        {pointerEvents === 'box-none' ? null : <ScrollToTopLayer />}
        {onBack ? <HeaderBackButton onPress={onBack} accessibilityLabel={backLabel} /> : <View style={styles.spacer} />}

        {title ? (
          <View style={styles.headerTitleContainer} pointerEvents="none">
            <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
          </View>
        ) : null}

        {actions ?? <View style={styles.spacer} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    zIndex: 110,
    backgroundColor: theme.colors.surfacePage,
  },
  content: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xxs,
  },
  clear: { backgroundColor: 'transparent' },
  flush: { paddingHorizontal: 0 },
  headerTitleContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  headerTitle: {
    ...theme.typography.headline2,
    maxWidth: '60%',
    color: theme.colors.textPrimary,
  },
  spacer: {
    width: HEADER_CONTROL_SIZE,
    height: HEADER_CONTROL_SIZE,
  },
}));
