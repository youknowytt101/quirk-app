/**
 * 底栏标签根页共用的顶栏（首页、商城、聊天），本版自有设计（用户要求，2026-11-17；聊天 2026-11-23 起也用）。
 * 由m3464 HomeHeader + m2265 HeaderShell 演变而来：
 * - 标题行高 HEADER_CONTENT_HEIGHT（参考版 64，本版按用户要求 48），左右 HEADER_HORIZONTAL_INSET(16)；
 *   左三道杠（onMenuPress，打开侧边栏）/ 中间大写标题（heading.lg）/ 右 Logo 按钮（onLogoPress，点了去画布）；
 *   按钮 HEADER_CONTROL_SIZE 40、图标 HEADER_ICON_SIZE 24，不传就留等宽空位让标题居中。只有首页传，商城两边都空。
 *   endAccessory：右侧换成自定义控件（聊天页的动态闪电按钮），给了就不画 Logo；startAccessory：左侧换成自定义控件（聊天页「新消息」），给了就不画三道杠。
 *   （2026-11-21 起 Logo 从左挪到右、左边换三道杠；右侧更早是闪电（动态）按钮，2026-11-17 挪到消息页）
 * - children：标题行下面的分类栏插槽
 * - center（2026-12-15 首页）：标题行中间换成自定义控件（首页频道栏），给了就不画 title；撑满两侧按钮之间的宽度
 * - transparent（2026-12-15 首页，用户要求同短视频类产品首页）：整块不垫底色（状态栏那段、标题行、副栏都透明），内容滑到顶栏下面直接露出来
 * - 标题行和副栏都没有分割线（2026-11-24 用户要求去掉所有标题栏 / 副标题栏的分割线（11-23 加的））。
 *
 * 绝对定位浮在列表上（zIndex 2），标准「折叠标题 + 吸顶标签」两层（首页、商城都随滚动收起，收起逻辑见 components/collapsibleHeader；
 * 聊天页没有列表，不传 rootStyle / contentStyle，顶栏固定）：
 * - collapsible：paddingTop 状态栏高 + 标题行 + children，整体上移，最多一个标题行高（rootStyle，m3469 Ts7）；
 * - statusBarBackdrop：状态栏高的白底盖在最上面，标题行滑到它下面藏起来，children 收满后正好停在它下方。
 * contentStyle 让标题行图标和文字渐隐（m3469 Ts8），白底不动。
 * collapseStatusBar（本版 2026-11-29，首页用）：状态栏那段底色跟着整块一起滑走，不留固定白底——收起后最顶上也不挡，
 * 内容一直透到状态栏下面（同帖子详情页）；调用方的收起距离要把状态栏高算进去。
 * onLayout 给出整块顶栏展开时的高度（含状态栏），页面拿它做列表顶部留白。
 *
 * 点顶部回顶（2026-12-19 用户要求，state/scrollToTop）：标题行按钮以外的地方点一下，当前页主列表回到最顶；
 * 顶栏随滚动收起时（collapsed），状态栏下面留一条 COLLAPSED_TAP_BAND_HEIGHT 高的透明感应带，点了先放出顶栏（onRevealHeader）再回顶。
 * 安卓状态栏上的触摸 App 收不到，所以感应带在状态栏下面，不在状态栏上。
 *
 * 按钮用手势库的 Pressable（不是 RN 自带的）：顶栏浮在列表上，列表格子是手势库的按钮（CustomPressable）。
 * 手势库安卓端判定点到谁时，没有底色的容器算透明、接着往下面的兄弟视图找；RN 自带的 Pressable 它看不见，
 * transparent 时点顶栏按钮会同时点开下面的格子（2026-12-15 用户报）。换成手势库的按钮，命中就停在顶栏这层
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, View, type ViewStyle } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Logo } from './icons/Logo';
import { ScrollToTopLayer } from './ScrollToTopLayer';
import { HamburgerIcon } from './icons/SvgIcons';
import { HEADER_CONTENT_HEIGHT, HEADER_CONTROL_HIT_SLOP, HEADER_CONTROL_SIZE, HEADER_HORIZONTAL_INSET, HEADER_ICON_SIZE } from '../theme/barConstants';

type Props = {
  /** 标题行中间的文字（按原样显示，调用方给大写）；给了 center 就不用 */
  title?: string;
  /** 标题行中间换成自定义控件（首页频道栏），见文件头 */
  center?: ReactNode;
  topInset: number;
  /** 右上角画布 Logo；不传就不显示（商城），留等宽空位，标题仍居中 */
  onLogoPress?: () => void;
  /** 画布 Logo 的 testID（冒烟脚本用） */
  logoTestID?: string;
  /** 三道杠的 testID（冒烟脚本用） */
  menuTestID?: string;
  /** 左上角三道杠（打开侧边栏，2026-11-21 首页）；不传就留空位 */
  onMenuPress?: () => void;
  /** 左侧自定义控件（聊天页的「新消息」）；给了就替代三道杠 */
  startAccessory?: ReactNode;
  /** 右侧自定义控件（聊天页的动态闪电按钮）；给了就替代 Logo */
  endAccessory?: ReactNode;
  /** 整体上移 headerOffset（m3469 rootStyle）；不随滚动收起的页面不传 */
  rootStyle?: AnimatedStyle<ViewStyle>;
  /** 标题行渐隐（m3469 contentStyle）；不随滚动收起的页面不传 */
  contentStyle?: AnimatedStyle<ViewStyle>;
  /** 标题行下面的分类栏 */
  children?: ReactNode;
  /** 状态栏那段底色跟着收起（不留固定白底），见文件头 */
  collapseStatusBar?: boolean;
  /** 整块不垫底色，见文件头 */
  transparent?: boolean;
  /** 顶栏已随滚动收起（useCollapsibleHeader collapsed）：显示状态栏下面的回顶感应带，见文件头 */
  collapsed?: boolean;
  /** 点感应带时先放出顶栏（useCollapsibleHeader revealHeader） */
  onRevealHeader?: () => void;
  onLayout?: (height: number) => void;
};

export function TabTitleHeader({
  title,
  center,
  topInset,
  onLogoPress,
  logoTestID,
  menuTestID,
  onMenuPress,
  startAccessory,
  endAccessory,
  rootStyle,
  contentStyle,
  children,
  onLayout,
  collapseStatusBar = false,
  transparent = false,
  collapsed = false,
  onRevealHeader,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const background = transparent ? null : styles.background;
  return (
    <View style={styles.floatingHeader} pointerEvents="box-none" onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.height) : undefined}>
      <Animated.View style={[{ paddingTop: topInset }, collapseStatusBar && background, rootStyle && WEB_MOVING_LAYER, rootStyle]} pointerEvents="box-none">
        <View style={[styles.headerContent, background]}>
          {/* 按钮以外的地方点了回顶（见文件头），垫在标题行下面 */}
          <ScrollToTopLayer />
          <Animated.View style={[styles.headerRow, contentStyle]} pointerEvents="box-none">
            {/* 各槽位 box-none：空白处的点击落到下面的回顶层 */}
            <View style={styles.iconContainer} pointerEvents="box-none">
              {startAccessory ??
                (onMenuPress ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('a11y.menu')}
                    hitSlop={HEADER_CONTROL_HIT_SLOP}
                    onPress={onMenuPress}
                    style={styles.logoButton}
                    testID={menuTestID}
                  >
                    <HamburgerIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
                  </Pressable>
                ) : null)}
            </View>
            {center != null ? (
              <View style={styles.centerContainer} pointerEvents="box-none">
                {center}
              </View>
            ) : (
              <View style={styles.titleContainer} pointerEvents="none">
                <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                  {title}
                </Text>
              </View>
            )}
            {/* 画布 Logo 2026-11-21 起在右边（原来在左边；更早右边是闪电按钮）；不传就留等宽空位，标题保持居中 */}
            <View style={styles.iconContainerEnd} pointerEvents="box-none">
              {endAccessory ??
                (onLogoPress ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('canvas.label')}
                    hitSlop={HEADER_CONTROL_HIT_SLOP}
                    onPress={onLogoPress}
                    style={styles.logoButton}
                    testID={logoTestID}
                  >
                    <Logo color={theme.colors.textPrimary} width={HEADER_ICON_SIZE} height={HEADER_ICON_SIZE} />
                  </Pressable>
                ) : null)}
            </View>
          </Animated.View>
        </View>
        {children != null ? <View style={background}>{children}</View> : null}
      </Animated.View>
      {collapsed ? (
        <View style={[styles.collapsedTapBand, { top: topInset }]}>
          <ScrollToTopLayer onPress={onRevealHeader} />
        </View>
      ) : null}
      {collapseStatusBar || transparent ? null : <View style={[styles.statusBarBackdrop, styles.background, { height: topInset }]} />}
    </View>
  );
}

/**
 * 网页版：随滚动收起的顶栏单独提成合成层（will-change: transform）。不提的话每帧改 transform 都要重画整块顶栏
 * （标题、图标、频道栏文字），iPhone Safari 上和滚动抢主线程、一顿一顿的；提了以后只是合成层平移。原生不需要
 */
const WEB_MOVING_LAYER = Platform.OS === 'web' ? ({ willChange: 'transform' } as ViewStyle) : null;

/** 顶栏收起后状态栏下面的回顶感应带高度（半个标题行） */
const COLLAPSED_TAP_BAND_HEIGHT = HEADER_CONTENT_HEIGHT / 2;

const styles = StyleSheet.create((theme) => ({
  collapsedTapBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: COLLAPSED_TAP_BAND_HEIGHT,
  },
  floatingHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
  },
  background: {
    backgroundColor: theme.colors.surfacePage,
  },
  statusBarBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headerContent: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
  },
  headerRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: HEADER_CONTROL_SIZE,
    flexShrink: 0,
    alignItems: 'flex-start',
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  centerContainer: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  logoButton: {
    width: HEADER_CONTROL_SIZE,
    height: HEADER_CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerEnd: {
    width: HEADER_CONTROL_SIZE,
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  title: {
    ...theme.typography.headline1,
    color: theme.colors.textPrimary,
  },
}));
