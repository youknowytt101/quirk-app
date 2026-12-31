/**
 * 全工程的 FlashList 都从这里取：
 * - ReanimatedFlashList：用 Reanimated 包一层 FlashList，让 useAnimatedScrollHandler 能直接挂到 onScroll 上
 *   （flash-list 自带的 AnimatedFlashList 用的是 RN Animated，不认 Reanimated 的 handler）。
 * - AppFlashList：不需要 Reanimated 滚动处理器的普通 FlashList。
 *
 * 两者都默认关掉 maintainVisibleContentPosition（MVCP_DISABLED，调用方显式传了以调用方为准）。
 * FlashList v2 默认开着它：列表上方的内容变高时（表头晚到、骨架换成真实内容、缓存换成新数据），
 * 它会把滚动量加上差值，好让原来的第一格留在原处，结果列表一打开就不在顶部。
 * 2026-11-24 主页头部被顶栏盖住；2026-11-25 冷启动首页的精选轮播晚于格子到达，列表被推下去一截。
 * 本工程没有往列表顶部插数据的场景（聊天另用列表），所以全局关掉。
 * 2.0.2 的 autoscrollToTopThreshold 只有类型声明、没有实现，不能靠它。
 * 直接从 '@shopify/flash-list' 引 FlashList 会被 ESLint 拦住（eslint.config.js no-restricted-imports）。
 */
import { FlashList, type FlashListProps, type FlashListRef } from '@shopify/flash-list';
import { createElement, type ReactElement, type Ref } from 'react';
import Animated from 'react-native-reanimated';

export const MVCP_DISABLED = { disabled: true } as const;

type ScrollHandlerProp = { onScroll?: unknown; ref?: Ref<unknown> };

const AnimatedFlashList = Animated.createAnimatedComponent(FlashList);

export const ReanimatedFlashList = ((props: object) =>
  createElement(AnimatedFlashList as never, { maintainVisibleContentPosition: MVCP_DISABLED, ...props })) as unknown as <T>(
  props: Omit<FlashListProps<T>, 'onScroll'> & ScrollHandlerProp,
) => ReactElement;

export const AppFlashList = ((props: object) => createElement(FlashList as never, { maintainVisibleContentPosition: MVCP_DISABLED, ...props })) as unknown as <
  T,
>(
  props: FlashListProps<T> & { ref?: Ref<FlashListRef<T>> },
) => ReactElement;
