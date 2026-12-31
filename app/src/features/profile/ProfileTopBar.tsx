/**
 * 对应m3319 ProfileSearchHeader：主页顶部固定栏（背景 colors.surfacePage，paddingTop 顶部安全区，
 * 内容高 HEADER_CONTENT_HEIGHT（参考版 64，本版 48）、左右 16）。
 * - 左：主页标签根（自己的主页）是三道杠，点了开左边栏（2026-12-02 用户要求，四个底栏主页面一致；
 *   原来这里是分享按钮，分享挪到了资料区的按钮行）；别处推进来的是返回按钮。按钮都是纯图标 40、图标 24
 *   （HeaderIconButton，2026-12-18 用户定全站顶栏按钮不要圆底；之前是 IconButton secondary 灰圆底）
 * - 底色（2026-12-22 加背景图后）：在顶上时透明、浮在背景图上；往上滚时渐显成 colors.surfacePage（backgroundProgress），
 *   资料区滚到它下面、分栏吸在它下方时是实底
 * - 右：搜索按钮 + 设置（自己）/ 更多（别人），间距 8
 * - 个人信息收起后，搜索按钮展开成搜索框（原 revealedSearchButton：elevated 底、全圆角、参考版高 46，本版按用户要求改 40）；
 *   收起时只是放大镜图标，elevated 底随展开进度淡入（2026-12-18 起，收起态不再是灰圆钮）：
 *   左侧是带头像和用户名的 SearchScopePill（高 32），后面是 "Search" 占位文字（500 14/18 tertiary）。
 *   展开开关 searchRevealProgress（0/1）由主页滚动驱动（m3330 Ts6）。
 * 形变照m3321 useMorphingSearchAction（常量 m3322）：
 * - morphProgress = withTiming(开关, SEARCH_MORPH_TRANSITION_DURATION, Easing.out(cubic))
 * - 外框宽 40 → 展开宽（右缘固定）；高 40 → 40（参考版 46）；左内距 12 → 4（带头像徽标，参考版 6）；右内距 12 → 15
 * - 放大镜：宽 16 → 0、透明度 1 → 0、translateX 0 → -1
 * - 内容：进度 0.35 之前全透明，之后 → 1；translateX 8 → 0
 */
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderIconButton } from '../../components/HeaderIconButton';
import { ScrollToTopLayer } from '../../components/ScrollToTopLayer';
import { SearchScopePill } from '../../components/SearchInput';
import { SearchIcon } from '../../components/icons/AppIcons';
import { ChevronLeftIcon, GearIcon, HamburgerIcon, MoreIcon } from '../../components/icons/SvgIcons';
import type { ImageSource } from '@quirk/data';
import { HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, HEADER_ICON_SIZE } from '../../theme/barConstants';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

const BUTTON_SIZE = 40;
const BUTTON_GAP = 8;
/** m3322 */
const SEARCH_MORPH_COLLAPSED_SIZE = 40;
/** m3322 为 46；按用户要求改成 40（偏离参考版） */
const SEARCH_MORPH_EXPANDED_HEIGHT = 40;
const SEARCH_MORPH_COLLAPSED_HORIZONTAL_PADDING = 12;
/** 和 SearchInput 带胶囊时的左内距一样，点进搜索页胶囊不跳 */
const SEARCH_MORPH_EXPANDED_LEFT_PADDING_WITH_BADGE = 4;
const SEARCH_MORPH_EXPANDED_HORIZONTAL_PADDING = 15;
const SEARCH_MORPH_ICON_WIDTH = 16;
const SEARCH_MORPH_ICON_TRANSLATE_X = -1;
const SEARCH_MORPH_CONTENT_REVEAL_THRESHOLD = 0.35;
const SEARCH_MORPH_CONTENT_TRANSLATE_X = 8;
const SEARCH_MORPH_TRANSITION_DURATION = MOTION_DURATION.base;
/** 展开后搜索框左边紧贴左按钮：16 + 40 + 4（量自设计参考 [158,160][912,280]） */
const REVEALED_LEFT_GAP = 4;

type Props = {
  topInset: number;
  isMyProfile: boolean;
  username: string;
  avatar: ImageSource | null;
  revealProgress: SharedValue<number>;
  /** 底色的不透明度：0 = 浮在背景图上，1 = 页面底色 */
  backgroundProgress: SharedValue<number>;
  /** 左按钮：'menu' = 三道杠开左边栏（主页标签根），'back' = 返回（别处推进来的，含自己的主页） */
  leftKind: 'menu' | 'back';
  onLeftPress: () => void;
  onSearchPress: () => void;
  onRightPress: () => void;
};

export function ProfileTopBar({
  topInset,
  isMyProfile,
  username,
  avatar,
  revealProgress,
  backgroundProgress,
  leftKind,
  onLeftPress,
  onSearchPress,
  onRightPress,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();

  // 搜索按钮右缘固定（右边还有一个 40 的按钮 + 8 间距）
  const right = HEADER_HORIZONTAL_INSET + BUTTON_SIZE + BUTTON_GAP;
  const revealedLeft = HEADER_HORIZONTAL_INSET + BUTTON_SIZE + REVEALED_LEFT_GAP;
  const expandedWidth = width - right - revealedLeft;

  // useMorphingSearchActionTs2
  const morphProgress = useDerivedValue(() =>
    withTiming(revealProgress.get(), {
      duration: SEARCH_MORPH_TRANSITION_DURATION,
      easing: MOTION_EASING.decelerate,
    }),
  );
  const clampInterpolate = (value: number, input: number[], output: number[]) => {
    'worklet';
    return interpolate(value, input, output, Extrapolation.CLAMP);
  };
  // Ts3 + Ts4
  const searchStyle = useAnimatedStyle(() => {
    const p = morphProgress.get();
    const height = clampInterpolate(p, [0, 1], [SEARCH_MORPH_COLLAPSED_SIZE, SEARCH_MORPH_EXPANDED_HEIGHT]);
    return {
      width: clampInterpolate(p, [0, 1], [SEARCH_MORPH_COLLAPSED_SIZE, expandedWidth]),
      height,
      top: (HEADER_CONTENT_HEIGHT - height) / 2,
      paddingLeft: clampInterpolate(p, [0, 1], [SEARCH_MORPH_COLLAPSED_HORIZONTAL_PADDING, SEARCH_MORPH_EXPANDED_LEFT_PADDING_WITH_BADGE]),
      paddingRight: clampInterpolate(p, [0, 1], [SEARCH_MORPH_COLLAPSED_HORIZONTAL_PADDING, SEARCH_MORPH_EXPANDED_HORIZONTAL_PADDING]),
    };
  });
  const backgroundStyle = useAnimatedStyle(() => ({ opacity: backgroundProgress.get() }));
  // 搜索框底色：收起时透明（纯图标），展开时 elevated
  const fillStyle = useAnimatedStyle(() => ({ opacity: morphProgress.get() }));
  // Ts5
  const iconStyle = useAnimatedStyle(() => {
    const p = morphProgress.get();
    return {
      width: clampInterpolate(p, [0, 1], [SEARCH_MORPH_ICON_WIDTH, 0]),
      opacity: clampInterpolate(p, [0, 1], [1, 0]),
      transform: [{ translateX: clampInterpolate(p, [0, 1], [0, SEARCH_MORPH_ICON_TRANSLATE_X]) }],
    };
  });
  // Ts6
  const contentStyle = useAnimatedStyle(() => {
    const p = morphProgress.get();
    return {
      opacity: clampInterpolate(p, [0, SEARCH_MORPH_CONTENT_REVEAL_THRESHOLD, 1], [0, 0, 1]),
      transform: [{ translateX: clampInterpolate(p, [0, 1], [SEARCH_MORPH_CONTENT_TRANSLATE_X, 0]) }],
    };
  });

  return (
    <View style={[styles.headerNav, { paddingTop: topInset }]} pointerEvents="box-none">
      <Animated.View style={[styles.background, backgroundStyle]} pointerEvents="none" />
      <View style={styles.content}>
        {/* 按钮以外的地方点了回顶（2026-12-19，state/scrollToTop），垫在最下层 */}
        <ScrollToTopLayer />
        <View style={styles.leftGroup}>
          <HeaderIconButton
            accessibilityLabel={leftKind === 'menu' ? t('a11y.menu') : t('common.back')}
            onPress={onLeftPress}
            Icon={
              leftKind === 'menu' ? (
                <HamburgerIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
              ) : (
                <ChevronLeftIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
              )
            }
          />
        </View>
        <Animated.View style={[styles.searchButton, { right }, searchStyle]}>
          <Animated.View style={[styles.searchFill, fillStyle]} pointerEvents="none" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('common.search')}, ${username}`}
            onPress={onSearchPress}
            style={styles.searchPressable}
          >
            <Animated.View style={[styles.searchIconLayer, iconStyle]} pointerEvents="none">
              <SearchIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
            </Animated.View>
            <Animated.View style={[styles.revealedSearchContent, contentStyle]} pointerEvents="none">
              <View style={styles.badgeContainer}>
                <SearchScopePill avatar={avatar} name={username} />
              </View>
              <Text style={styles.revealedSearchText} numberOfLines={1}>
                {t('common.search')}
              </Text>
            </Animated.View>
          </Pressable>
        </Animated.View>
        <HeaderIconButton
          accessibilityLabel={isMyProfile ? t('settings.title') : t('a11y.more')}
          onPress={onRightPress}
          Icon={
            isMyProfile ? (
              <GearIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
            ) : (
              <MoreIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
            )
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  headerNav: { zIndex: 10 },
  background: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.surfacePage },
  leftGroup: { flexDirection: 'row', alignItems: 'center', gap: BUTTON_GAP },
  content: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchButton: {
    position: 'absolute',
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  searchFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.surfaceCard,
  },
  searchPressable: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  // 原 Ts5：宽 16 的图标槽，24 的放大镜居中溢出（收起时 12 + 16 + 12 = 40）
  searchIconLayer: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  revealedSearchContent: {
    flex: 1,
    alignSelf: 'stretch',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  badgeContainer: {
    flexShrink: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  revealedSearchText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textTertiary,
    marginLeft: theme.spacing.xs,
  },
}));
