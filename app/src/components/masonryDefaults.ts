/**
 * 瀑布流网格的列表缺省值（m2325 BaseFlashList / MasonryGrid）：
 * - drawDistance = max(drawDistance ?? 0, 窗口高 × minimumDrawDistanceViewports)，viewports 缺省 1（模块常量 slot26）
 * - removeClippedSubviews 缺省 true
 * - onEndReachedThreshold：有 onEndReached 时 = max(onEndReachedThreshold ?? 0.5, 1)（模块常量 slot27）；没有就是传入值或 0.5
 * 走 m2325 网格的页面从这里取（F16 先接 For You，其余页面随后逐页接）。
 */
import { useWindowDimensions } from 'react-native';

import type { FeedElement } from '@quirk/data';
import { getLinkFooterUrl } from './linkElementRules';

export const DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS = 1;
export const MINIMUM_END_REACHED_THRESHOLD = 1;
export const DEFAULT_END_REACHED_THRESHOLD = 0.5;
/** 首页各流离底部还有两屏就取下一页：一屏时快速甩动会先撞到骨架 */
export const HOME_END_REACHED_THRESHOLD = 2;

/** m2325 的 onEndReachedThreshold 规则 */
export function resolveEndReachedThreshold(threshold: number | undefined, hasOnEndReached: boolean): number {
  const base = threshold ?? DEFAULT_END_REACHED_THRESHOLD;
  return hasOnEndReached ? Math.max(base, MINIMUM_END_REACHED_THRESHOLD) : base;
}

/**
 * 回收池按结构分：换元素时沿用同一套原生视图（图片换源、文字换字），不在图片 / 文字 / 链接条之间拆了重建。
 * 不是元素的条目（游戏卡片等）都落在 media。
 */
export function gridItemType(item: unknown): string {
  const element = item as Partial<FeedElement> | null | undefined;
  if (element?.text != null) return 'text';
  if (element != null && getLinkFooterUrl(element) != null) return 'link';
  return 'media';
}

/** m2325 的 drawDistance / removeClippedSubviews，加回收池分类 */
export function useMasonryListProps(options?: { drawDistance?: number; minimumDrawDistanceViewports?: number; removeClippedSubviews?: boolean }) {
  const { height } = useWindowDimensions();
  const viewports = options?.minimumDrawDistanceViewports ?? DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS;
  return {
    drawDistance: Math.max(options?.drawDistance ?? 0, height * viewports),
    removeClippedSubviews: options?.removeClippedSubviews ?? true,
    getItemType: gridItemType,
  };
}
