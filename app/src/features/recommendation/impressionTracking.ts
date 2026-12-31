/**
 * 推荐的曝光 / 已看位置上报（docs/integration/RECOMMENDATION_PLAN.md 第 5 节）。
 *
 * - 曝光：参考版 m2646 useListImpressionTracking，列表 viewabilityConfig = IMPRESSION_VIEWABILITY_CONFIG
 *   `{ itemVisiblePercentThreshold: 1 }`（露出 1% 就算）；格子进入可见集合时记一次，离开后再进来再记一次
 *   （参考版按「当前曝光中」集合去重，失焦 / 切后台 clearActiveImpressionExposures 清空）。
 *   参考版攒批经 SignalR hub 发 RecordImpressionsBatch；本版攒批走 GraphQL（repositories.element.recordImpressions）。
 * - 已看位置：参考版 useAcknowledgeForYouViewedOnDeparture，离开 For You（失焦 / 切后台）时上报看到的那一张；
 *   本版取看到过的最大下标那一张，和上次报的一样就不报；另外滚动停下 / 下拉刷新时也报（见 useAcknowledgeForYouViewedOnDeparture）。
 * - 【本版 2026-11-25】推荐 V2 埋点（docs/integration/RECOMMENDATION_V2_PLAN.md 第一批）：
 *   每条曝光带名次（position = 列表下标）和页面上下文（contextId：种子 / 合集 / 主页 id）；
 *   另加一组有效曝光（VIEWABLE_IMPRESSION_CONFIG：50% 露出满 1 秒，IAB / MRC 标准，viewable = true），推荐统计的分母用它。
 *   各页面用 useImpressionTracking 拿到 viewabilityConfigCallbackPairs（两组都在里面），FlashList 和 onViewableItemsChanged 可以同时用。
 * 上报失败只丢掉，不影响页面。
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ViewToken } from '@shopify/flash-list';
import { AppState } from 'react-native';

import { repositories } from '@quirk/data';
import type { ImpressionInput } from '@quirk/data/models/interactions';
import { currentViewerId } from '@quirk/data/state/session';

/** m2646 IMPRESSION_VIEWABILITY_CONFIG */
export const IMPRESSION_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1 } as const;
/** 有效曝光：50% 露出满 1 秒（本版加的） */
export const VIEWABLE_IMPRESSION_CONFIG = { itemVisiblePercentThreshold: 50, minimumViewTime: 1000 } as const;

/** 攒多久发一次（毫秒）、攒够多少条马上发 */
const FLUSH_DELAY_MS = 5000;
const FLUSH_SIZE = 50;
/** 已看位置往后走了、停多久没再动就报一次（毫秒） */
const ACK_IDLE_MS = 5000;

type Queued = ImpressionInput & { userId: string };
let queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

/** 把队列发出去（只发当前账号的，换号前攒的丢掉） */
export function flushImpressions() {
  if (timer != null) {
    clearTimeout(timer);
    timer = null;
  }
  const userId = currentViewerId();
  const batch = queue.filter((q) => q.userId === userId).map(({ userId: _userId, ...rest }) => rest);
  queue = [];
  if (batch.length === 0) return;
  for (let i = 0; i < batch.length; i += 200) {
    repositories.element.recordImpressions(batch.slice(i, i + 200)).catch(() => {});
  }
}

export function queueImpressions(items: ImpressionInput[]) {
  const userId = currentViewerId();
  if (userId == null || items.length === 0) return;
  queue.push(...items.map((i) => ({ ...i, userId })));
  if (queue.length >= FLUSH_SIZE) flushImpressions();
  else if (timer == null) timer = setTimeout(flushImpressions, FLUSH_DELAY_MS);
}

// 切后台马上发（参考版 impression hub 断开前也会把队列推出去）
AppState.addEventListener('change', (state) => {
  if (state !== 'active') flushImpressions();
});

type Viewable = { viewableItems: ViewToken<unknown>[] };
const idOf = (token: ViewToken<unknown>) => (token.item as { id?: unknown } | null)?.id;

type TrackingInput = {
  enabled: boolean;
  userInteractionSource: string;
  /** 页面上下文：相关元素 / 画布 = 种子元素 id，合集页 = 合集 id，主页 = 用户 id */
  contextId?: string | null;
  /** 有效曝光那一组（viewable = true） */
  viewable?: boolean;
  /** 一行里有好几个元素时（Following 的分组条目）取出它们；缺省 = 行本身就是元素（item.id / item.slateId）。名次用行下标 */
  elementsOf?: (item: unknown) => readonly { id: string; slateId?: string | null }[];
};

const defaultElementsOf = (item: unknown) => {
  const el = item as { id?: unknown; slateId?: string | null; uploadPlaceholder?: boolean } | null;
  // 上传占位格（features/upload）不是元素，不上报
  if (el?.uploadPlaceholder) return [];
  return typeof el?.id === 'string' ? [{ id: el.id, slateId: el.slateId ?? null }] : [];
};

/**
 * 列表曝光（m2646 useListImpressionTracking）：返回给 onViewableItemsChanged 的回调；
 * enabled 变假（失焦 / 分页器切走）时清空「当前曝光中」集合，回来再看见要重新记。
 */
export function useListImpressionTracking({
  enabled,
  userInteractionSource,
  contextId = null,
  viewable = false,
  elementsOf = defaultElementsOf,
}: TrackingInput) {
  const active = useRef(new Set<string>());
  // 换了上下文（换了种子）：同一元素在新种子下再出现要重新记
  useEffect(() => {
    active.current = new Set();
  }, [contextId]);
  useEffect(() => {
    if (!enabled) active.current = new Set();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') active.current = new Set();
    });
    return () => sub.remove();
  }, [enabled]);

  return useCallback(
    ({ viewableItems }: Viewable) => {
      if (!enabled) return;
      const now = new Set<string>();
      const fresh: ImpressionInput[] = [];
      for (const token of viewableItems) {
        for (const { id, slateId } of elementsOf(token.item)) {
          if (now.has(id)) continue;
          now.add(id);
          if (active.current.has(id)) continue;
          fresh.push({
            targetType: 'ELEMENT',
            targetId: id,
            userInteractionSource,
            slateId: slateId ?? null,
            contextId,
            position: token.index ?? null,
            ...(viewable ? { viewable: true } : null),
          });
        }
      }
      active.current = now;
      queueImpressions(fresh);
    },
    [enabled, userInteractionSource, contextId, viewable, elementsOf],
  );
}

/**
 * 页面接曝光用这个（本版 2026-11-25）：返回给 FlashList 的 viewabilityConfigCallbackPairs，
 * 一组参考版 1% 露出（impression），一组 50% 满 1 秒（viewable）。页面自己的 onViewableItemsChanged（图片预取等）照用。
 */
export function useImpressionTracking({ enabled, userInteractionSource, contextId = null, elementsOf }: Omit<TrackingInput, 'viewable'>) {
  const onImpression = useListImpressionTracking({ enabled, userInteractionSource, contextId, elementsOf });
  const onViewable = useListImpressionTracking({ enabled, userInteractionSource, contextId, elementsOf, viewable: true });
  // FlashList 按下标取最新的回调，配置只在建列表时读一次：数组引用变了也没关系
  return useMemo(
    () => [
      { viewabilityConfig: IMPRESSION_VIEWABILITY_CONFIG, onViewableItemsChanged: onImpression },
      { viewabilityConfig: VIEWABLE_IMPRESSION_CONFIG, onViewableItemsChanged: onViewable },
    ],
    [onImpression, onViewable],
  );
}

/**
 * 报 For You 看到哪一张（原 useAcknowledgeForYouViewedOnDeparture）。
 * 返回给 onViewableItemsChanged 的回调；isActive 从真变假、或 App 切后台时上报。
 * 【本版 2026-11-24】另外两处也报：看到的位置往后走了、停 ACK_IDLE_MS 没再动时；下拉刷新换数据前（先报旧数据看到的那张再清下标）。
 * 参考版只在离开时报，metro 重载 / 热更新重启 / 强杀 / 闪退都不触发离开，服务端第一页就一直从老位置开始（服务端另按曝光兜底，见 forYou.ts page()）。
 */
export function useAcknowledgeForYouViewedOnDeparture(isActive: boolean, firstElementId: string | null | undefined) {
  const furthest = useRef<{ index: number; id: string } | null>(null);
  const acked = useRef<string | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const acknowledge = useCallback(() => {
    if (idleTimer.current != null) {
      clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
    const id = furthest.current?.id;
    if (id == null || id === acked.current) return;
    acked.current = id;
    repositories.feed.acknowledgeForYouViewed(id).catch(() => {
      acked.current = null;
    });
  }, []);

  // 下拉刷新整体换了数据：先报旧数据看到的那张，下标再从头算
  useEffect(() => {
    acknowledge();
    furthest.current = null;
  }, [firstElementId, acknowledge]);

  useEffect(() => {
    if (!isActive) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') acknowledge();
    });
    return () => {
      sub.remove();
      acknowledge();
    };
  }, [isActive, acknowledge]);

  return useCallback(
    ({ viewableItems }: Viewable) => {
      let advanced = false;
      for (const token of viewableItems) {
        const id = idOf(token);
        if (typeof id !== 'string' || token.index == null) continue;
        if (furthest.current == null || token.index > furthest.current.index) {
          furthest.current = { index: token.index, id };
          advanced = true;
        }
      }
      if (!advanced) return;
      if (idleTimer.current != null) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(acknowledge, ACK_IDLE_MS);
    },
    [acknowledge],
  );
}
