/**
 * 底部动态栏（m2056 DynamicBar + m2063 useContentAnimation + m2064 DefaultTabsContent + m2108 / m2195 / m2197 各内容）。
 *
 * 和参考版一样渲染在导航器外层（标签 props 由 m3494 TabBarBridge 送进 tabBarStore），推栈时栏不卸载。
 *
 * 本版 2026-11-29 用户要求（偏离参考版）：
 * - 默认态是一条长胶囊，从左到右 首页 / 探索 / +（新建）/ 消息 / 我的；参考版右侧独立的放大镜圆钮（m2068 DynamicBarSearchAction）去掉
 * - 第二格 2026-11-29 ～ 12-16 是「搜索」动作格（推主栈 Search；搜索输入框在搜索页顶部，栏不再变形成搜索框，m2178 global-search 态去掉）；
 *   2026-11-30 曾换成社区标签、搜索挪到首页顶栏右上角；2026-12-05 社区功能整个去掉，搜索放回底栏；
 *   2026-12-16 用户要求改回探索页：第二格是标签 Discover（features/discover），搜索挪到首页右上角（12-21 搜索回到底栏，首页右上角按钮已去掉）
 * - + 也是动作格：开「照片 / 链接 + 新建合集」面板（features/create/GlobalCreateFlow；12-02 ～ 12-05 曾是全屏发帖页，2026-12-05 用户要求回到参考版样式），不切页面；
 *   2026-11-30 起 + 号放在灰色超椭圆方块里（sheetElevated 底、primary 的 +）。12-17 起 + 格没有了，见下一条
 * - 2026-12-17 用户要求（参考同类产品底栏中间的 AI 格）：中间格改成 AI 标签 Assistant（features/assistant，图标是应用图标的标志，AssistantTabIcon），
 *   + 号改成栏右上方的发帖浮钮（PostFab：蓝色圆钮、白色 +，右边和栏的右边对齐）。浮钮只在 首页 / 探索 / 我的 三个标签的根页、栏是主导航态且没收起、
 *   主栈顶上没盖别的页面（搜索页等）时出现；AI 页底部是输入框、消息页右上角已有新消息加号，都不放。
 *   2026-12-18 用户要求去掉发帖浮钮：发布一律在 AI 页让 AI 发（AI 页「发布内容」卡片 / 直接说）
 * - 底栏现在是首页 / 搜索 / AI / 探索 / 消息。个人主页仍能从侧边栏进入。
 *   搜索页在主栈，前台时只亮搜索格，再点聚焦搜索框。点其余格先 popTo MainTabs 再切标签。
 *
 * - 2026-12-15 用户要求底栏统一毛玻璃：药丸底换成 GlassBackdrop（模糊主栈，MainNavigator 把主栈包进 BlurTargetView）
 *   + 一层半透明底色（surfaceGlass）。所有内容态共用这一个底；元素栏两侧圆钮、回顶钮同样改毛玻璃。
 *   半透明底色还有一个作用：手势库安卓端把没底色的容器当透明，点栏里空隙会点到下面的格子；有底色就停在栏这层
 * - 2026-12-30 用户要求：主导航五格跟应用主题，浅色主题是白色毛玻璃 + 黑色选中、灰色未选中（12-16 ～ 12-30 曾固定深色）
 * - 2026-12-24 元素栏只出现在图片页 / 视频页（固定黑底）：栏底和底部渐变按深色画（内容层自己用深色值，见 ElementBar）。
 *   颜色内联：栏常驻不卸载，套 / 拆 ScopedTheme 会重挂整条栏、动画断掉
 *
 * 动画照m2056 syncAnimatedState / getBarTargets：
 * - 所有内容态共用一个药丸容器；宽、高、水平位移都 withSpring（TAB_BAR_SIZE_SPRING_CONFIG）到目标
 * - 内容态序号变化时 contentTransition = {from, to}，activeContentIndex withTiming(to, BAR_CONTENT_SHOW_DURATION)；
 *   每层 progress = interpolate(activeContentIndex, [from, to], [0, 1]) 取正 / 反，
 *   opacity = progress，scale 0.92→1（BAR_CONTENT_MIN_SCALE），只有 to 层接收触摸
 * - 收起 / 露出：visibility withTiming（露出 BAR_SHOW_DURATION，收起 BAR_HIDE_DURATION），
 *   opacity = visibility，translateY 10→0（BAR_ENTER_TRANSLATE_Y）
 * - 几何：default 宽 getDefaultBarWidth（手机左右各缩进 20）、高 62、居中；
 *   element 162×62；cluster 280×60（整理态 / 传入宽度）；scroll-to-top 62×62；都居中
 */
import { StackActions } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions, type ViewInstance } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import { darkTheme } from '@quirk/tokens/theme';

import { CustomPressable } from '../../../components/CustomPressable';
import { GlassBackdrop } from '../../../components/GlassBackdrop';
import { SearchIcon } from '../../../components/icons/AppIcons';
import {
  BAR_BLUR_REDUCTION,
  BAR_CONTENT_INDEX,
  BAR_CONTENT_MIN_SCALE,
  BAR_CONTENT_SHOW_DURATION,
  BAR_ENTER_TRANSLATE_Y,
  BAR_GRADIENT_HEIGHT,
  BAR_HIDE_DURATION,
  BAR_HORIZONTAL_INSET,
  BAR_PILL_RADIUS,
  BAR_SHADOW,
  BAR_SHOW_DURATION,
  TAB_BAR_CLUSTER_SEE_SIMILAR_HEIGHT,
  TAB_BAR_CLUSTER_SEE_SIMILAR_WIDTH,
  TAB_BAR_CLUSTER_USER_WIDTH,
  TAB_BAR_DEFAULT_ICON_SIZE,
  TAB_BAR_DEFAULT_TAB_STACK_PADDING,
  TAB_BAR_ELEMENT_ACTION_BAR_WIDTH,
  TAB_BAR_ELEMENT_SCROLL_TO_TOP_SIZE,
  TAB_BAR_HEIGHT_DEFAULT,
  TAB_BAR_HEIGHT_TALL,
  TAB_BAR_HOME_HEIGHT,
  TAB_BAR_SIZE_SPRING_CONFIG,
  getBarBottom,
  getDefaultBarWidth,
  type BarContentKey,
} from '../../../theme/barConstants';
import { ClusterBarContent } from './ClusterBarContent';
import { easeOpacityStops } from './easeGradient';
import { ClusterSeeSimilarBarContent } from './ClusterSeeSimilarBarContent';
import { ElementBarContent, ScrollToTopContent } from './ElementBar';
import { MessageBarContent, MessageBarMeasure, TAB_BAR_HEIGHT_MESSAGE, TAB_BAR_MAX_WIDTH_PERCENTAGE } from './MessageBarContent';
import { useTabBarStore } from '../../../state/tabBarStore';
import { isBottomTabRouteName, useTabReselectStore } from '../../../state/tabReselect';

const GRADIENT_STOPS = easeOpacityStops(0, 0x66 / 255);

type LayerKey = Extract<BarContentKey, 'default' | 'element' | 'cluster' | 'organize' | 'scroll-to-top' | 'cluster-see-similar' | 'message'>;

/** 原 useContentAnimationTs1 getContentTransitionProgress */
function getContentTransitionProgress(active: number, contentIndex: number, from: number, to: number) {
  'worklet';
  if (from === to) return contentIndex === to ? 1 : 0;
  if (contentIndex !== from && contentIndex !== to) return 0;
  const p = interpolate(active, [from, to], [0, 1], Extrapolation.CLAMP);
  return contentIndex === from ? 1 - p : p;
}

/** 一个内容层（原 useContentAnimationTs2 / Ts3） */
function ContentLayer({
  layer,
  from,
  to,
  active,
  children,
}: {
  layer: LayerKey;
  from: LayerKey;
  to: LayerKey;
  active: SharedValue<number>;
  children: ReactNode;
}) {
  const index = BAR_CONTENT_INDEX[layer];
  const fromIndex = BAR_CONTENT_INDEX[from];
  const toIndex = BAR_CONTENT_INDEX[to];
  const style = useAnimatedStyle(() => {
    const progress = getContentTransitionProgress(active.get(), index, fromIndex, toIndex);
    return {
      opacity: progress,
      transform: [{ scale: interpolate(progress, [0, 1], [BAR_CONTENT_MIN_SCALE, 1]) }],
    };
  });
  return (
    <Animated.View style={[styles.layer, style]} pointerEvents={layer === to ? 'box-none' : 'none'}>
      {children}
    </Animated.View>
  );
}

/** Search 走主栈，其余四格是标签路由名。 */
const SLOT_ORDER = ['Home', 'Search', 'Assistant', 'Discover', 'Chat'] as const;

/** m2064 DefaultTabsContent */
function DefaultTabs({ tabNavProps }: { tabNavProps: BottomTabBarProps }) {
  const { theme } = useUnistyles();
  const { t } = useTranslation();
  const focusSearchInput = useTabBarStore((s) => s.focusSearchInput);
  const { state, descriptors, navigation } = tabNavProps;
  // 标签导航的父栈 = 主栈（MainTabs / Search / Explore / 设置页……）
  const rootNav = navigation.getParent();
  /** 主栈顶上盖着别的页面（搜索页、借 Explore 栈打开的详情页）时先回到标签页；返回是否回退了 */
  const popToTabs = () => {
    const rootState = rootNav?.getState();
    if (rootNav == null || rootState == null || rootState.routes[rootState.index]?.name === 'MainTabs') return false;
    rootNav.dispatch(StackActions.popTo('MainTabs'));
    return true;
  };

  return (
    <View style={styles.tabs}>
      {SLOT_ORDER.map((slot) => {
        if (slot === 'Search') {
          const focused = focusSearchInput != null;
          return (
            <CustomPressable
              key={slot}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t('common.search')}
              testID="tab.Search"
              onPress={() => {
                if (focusSearchInput) focusSearchInput();
                else rootNav?.navigate('Search', undefined, { pop: true });
              }}
              style={styles.tab}
            >
              <SearchIcon size={TAB_BAR_DEFAULT_ICON_SIZE} color={focused ? theme.colors.textPrimary : theme.colors.textTertiary} focused={focused} />
            </CustomPressable>
          );
        }
        const index = state.routes.findIndex((r) => r.name === slot);
        const route = state.routes[index];
        if (route == null) return null;
        const isCurrentTab = state.index === index;
        const focused = isCurrentTab && focusSearchInput == null;
        const { options } = descriptors[route.key];
        const color = focused ? theme.colors.textPrimary : theme.colors.textTertiary;
        const onPressIn = () => {
          // 盖着搜索页等页面时先回标签页，这一下不算重复点当前标签
          const leftOverlay = popToTabs();
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          // m2064：已聚焦的底部标签再按 → useTabDoubleTapStore.trigger（6g；参考版另先 dismissGlobalSearchOverlays，
          // 关掉了浮层就不触发——本版 Explore 页内搜索浮层未做，KI-05）
          if (!leftOverlay && isCurrentTab && isBottomTabRouteName(route.name)) useTabReselectStore.getState().trigger(route.name);
          // 游客点消息直接进页面（2026-12-19 用户要求），页面里点具体功能时才弹登录（ChatScreen）
          if (!isCurrentTab && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <CustomPressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            testID={`tab.${route.name}`}
            onPressIn={onPressIn}
            style={styles.tab}
          >
            {options.tabBarIcon?.({ focused, color, size: TAB_BAR_DEFAULT_ICON_SIZE })}
          </CustomPressable>
        );
      })}
    </View>
  );
}

export function DynamicBar({ blurTarget }: { blurTarget?: RefObject<ViewInstance | null> }) {
  const { theme: appTheme } = useUnistyles();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabNavProps = useTabBarStore((s) => s.tabNavProps);
  const clusterActions = useTabBarStore((s) => s.clusterActions);
  const clusterBarWidth = useTabBarStore((s) => s.clusterBarWidth);
  const clusterBarVariant = useTabBarStore((s) => s.clusterBarVariant);
  const elementActions = useTabBarStore((s) => s.elementActions);
  const scrollToTopBar = useTabBarStore((s) => s.scrollToTopBar);
  const hidden = useTabBarStore((s) => s.hidden);
  const barMessage = useTabBarStore((s) => s.barMessage);
  const [messageWidth, setMessageWidth] = useState(0);

  // 原 getBarTargets：messageConfig 不为空 → message，优先于其它内容态（6h-2）
  const layer: LayerKey = barMessage
    ? 'message'
    : scrollToTopBar
      ? 'scroll-to-top'
      : elementActions
        ? 'element'
        : clusterActions
          ? clusterBarVariant === 'organize'
            ? 'organize'
            : clusterBarVariant === 'see-similar'
              ? 'cluster-see-similar'
              : 'cluster'
          : 'default';

  // 退场中的内容层要用离开前的数据把淡出画完
  const lastClusterActions = useRef(clusterActions);
  const lastElementActions = useRef(elementActions);
  const lastScrollToTop = useRef(scrollToTopBar);
  const lastBarMessage = useRef(barMessage);
  if (barMessage) lastBarMessage.current = barMessage;
  if (clusterActions) lastClusterActions.current = clusterActions;
  if (elementActions) lastElementActions.current = elementActions;
  if (scrollToTopBar) lastScrollToTop.current = scrollToTopBar;

  // ---- 目标几何（原 getBarTargets / getSize / getTranslateX） ----
  const defaultWidth = getDefaultBarWidth(windowWidth);
  const clusterWidth = Math.min(clusterBarWidth ?? TAB_BAR_CLUSTER_USER_WIDTH, windowWidth - 2 * BAR_HORIZONTAL_INSET);
  let target: { width: number; height: number; offsetX: number };
  switch (layer) {
    case 'element':
      target = {
        width: TAB_BAR_ELEMENT_ACTION_BAR_WIDTH,
        height: TAB_BAR_HEIGHT_DEFAULT,
        offsetX: 0,
      };
      break;
    case 'scroll-to-top':
      target = { width: TAB_BAR_ELEMENT_SCROLL_TO_TOP_SIZE, height: TAB_BAR_HEIGHT_DEFAULT, offsetX: 0 };
      break;
    case 'cluster':
    case 'organize':
      target = { width: clusterWidth, height: TAB_BAR_HEIGHT_TALL, offsetX: 0 };
      break;
    case 'cluster-see-similar':
      target = { width: TAB_BAR_CLUSTER_SEE_SIMILAR_WIDTH, height: TAB_BAR_CLUSTER_SEE_SIMILAR_HEIGHT, offsetX: 0 };
      break;
    case 'message':
      target = {
        width: Math.min(messageWidth || windowWidth * TAB_BAR_MAX_WIDTH_PERCENTAGE, windowWidth * TAB_BAR_MAX_WIDTH_PERCENTAGE),
        height: TAB_BAR_HEIGHT_MESSAGE,
        offsetX: 0,
      };
      break;
    default:
      target = { width: defaultWidth, height: TAB_BAR_HOME_HEIGHT, offsetX: 0 };
  }

  const width = useSharedValue(target.width);
  const height = useSharedValue(target.height);
  const offsetX = useSharedValue(target.offsetX);
  const visibility = useSharedValue(hidden ? 0 : 1);
  const activeContentIndex = useSharedValue<number>(BAR_CONTENT_INDEX[layer]);
  const [transition, setTransition] = useState<{ from: LayerKey; to: LayerKey }>({ from: layer, to: layer });
  const prevLayer = useRef(layer);

  useEffect(() => {
    const prev = prevLayer.current;
    prevLayer.current = layer;
    if (prev !== layer) {
      setTransition({ from: prev, to: layer });
      activeContentIndex.set(withTiming(BAR_CONTENT_INDEX[layer], { duration: BAR_CONTENT_SHOW_DURATION }));
    }
    width.set(withSpring(target.width, TAB_BAR_SIZE_SPRING_CONFIG));
    height.set(withSpring(target.height, TAB_BAR_SIZE_SPRING_CONFIG));
    offsetX.set(withSpring(target.offsetX, TAB_BAR_SIZE_SPRING_CONFIG));
    const duration = hidden ? BAR_HIDE_DURATION : BAR_SHOW_DURATION;
    visibility.set(withTiming(hidden ? 0 : 1, { duration }));
  }, [layer, hidden, target.width, target.height, target.offsetX, width, height, offsetX, visibility, activeContentIndex]);

  const bottom = getBarBottom(insets.bottom);

  // 原 DynamicBarTsx1（本版没有搜索态，栏不再跟键盘抬起）
  const barStyle = useAnimatedStyle(() => {
    const w = width.get();
    return {
      width: w,
      height: height.get(),
      left: (windowWidth - w) / 2 + offsetX.get(),
      bottom,
      opacity: visibility.get(),
      transform: [{ translateY: interpolate(visibility.get(), [0, 1], [BAR_ENTER_TRANSLATE_Y, 0]) }],
    };
  });
  // 原 DynamicBarTsx3
  const gradientStyle = useAnimatedStyle(() => ({ opacity: visibility.get() }));

  const renderLayer = (key: LayerKey) => {
    switch (key) {
      case 'default':
        return tabNavProps ? <DefaultTabs tabNavProps={tabNavProps} /> : null;
      case 'cluster':
      case 'organize':
        return lastClusterActions.current ? (
          <ClusterBarContent actions={lastClusterActions.current} variant={key === 'organize' ? 'organize' : 'cluster'} />
        ) : null;
      case 'message':
        return lastBarMessage.current ? <MessageBarContent message={lastBarMessage.current} /> : null;
      case 'cluster-see-similar': {
        const action = lastClusterActions.current?.[0];
        return action ? <ClusterSeeSimilarBarContent label={action.label} onPress={action.onPress} /> : null;
      }
      case 'element':
        return lastElementActions.current ? <ElementBarContent actions={lastElementActions.current} t={t} blurTarget={blurTarget} /> : null;
      case 'scroll-to-top':
        return lastScrollToTop.current ? <ScrollToTopContent onPress={lastScrollToTop.current.onPress} label={t('common.back')} /> : null;
    }
  };

  // 元素栏压在黑底的图片页 / 视频页上，固定深色；其他内容态跟应用主题。底部渐变是页面底色淡出
  const onMedia = layer === 'element';
  const pageColor = onMedia ? darkTheme.colors.mediaBackground : appTheme.colors.surfacePage;
  const barTheme = onMedia ? darkTheme : appTheme;

  const layers = transition.from === transition.to ? [transition.to] : [transition.from, transition.to];

  return (
    <>
      <Animated.View style={[styles.bottomGradient, gradientStyle]} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
              {GRADIENT_STOPS.map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={pageColor} stopOpacity={stop.opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#barGradient)" />
        </Svg>
      </Animated.View>

      {/* 原 getBarTargets 的 message 宽度是内容实测宽：栏外放一份透明副本量自然宽度（6h-2） */}
      {barMessage ? <MessageBarMeasure message={barMessage} onWidth={setMessageWidth} /> : null}
      <Animated.View testID="dynamic-bar" style={[styles.container, barStyle]} pointerEvents={hidden ? 'none' : 'box-none'}>
        <View style={styles.shadow} />
        <GlassBackdrop blurTarget={blurTarget} borderRadius={BAR_PILL_RADIUS} blurReduction={BAR_BLUR_REDUCTION} dark={onMedia} />
        <View style={[styles.content, { backgroundColor: barTheme.colors.surfaceGlass }]} />
        <View style={[styles.innerBorder, { borderColor: barTheme.colors.border }]} />
        {layers.map((key) => (
          <ContentLayer key={key} layer={key} from={transition.from} to={transition.to} active={activeContentIndex}>
            {renderLayer(key)}
          </ContentLayer>
        ))}
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  bottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: BAR_GRADIENT_HEIGHT,
  },
  container: {
    position: 'absolute',
    borderRadius: BAR_PILL_RADIUS,
  },
  content: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: BAR_PILL_RADIUS,
    // backgroundColor 内联（surfaceGlass；元素栏取深色主题，见 barTheme）
  },
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  innerBorder: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: BAR_PILL_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    // borderColor 内联（border，同上）
    pointerEvents: 'none',
  },
  // m2064 DefaultTabsContent
  tabs: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    marginHorizontal: TAB_BAR_DEFAULT_TAB_STACK_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
