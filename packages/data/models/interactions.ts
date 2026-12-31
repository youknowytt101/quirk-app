/**
 * 推荐的行为上报（服务端 modules/recommendation/interactions.ts；docs/integration/RECOMMENDATION_PLAN.md）。
 * 字段照参考版：RecordImpressionsBatch（SignalR）/ ViewElement / RecordElementEvent。
 * 2026-11-25（docs/integration/RECOMMENDATION_V2_PLAN.md 第一批）本版加 contextId / position / viewable，收藏带归因。
 */

/** 参考版 UserInteractionSource 枚举里本版用到的值（work/data/constants.json） */
export const INTERACTION_SOURCE = {
  Unspecified: 'UNSPECIFIED',
  ForYou: 'FOR_YOU',
  Following: 'FOLLOWING',
  Explore: 'EXPLORE',
  Featured: 'FEATURED',
  Search: 'SEARCH',
  SimilarElements: 'SIMILAR_ELEMENTS',
  ClusterRecommendations: 'CLUSTER_RECOMMENDATIONS',
  Canvas: 'CANVAS',
  ProfileOwn: 'PROFILE_OWN',
  ProfileOther: 'PROFILE_OTHER',
  ProfileBrand: 'PROFILE_BRAND',
  CollectionOwn: 'COLLECTION_OWN',
  CollectionOther: 'COLLECTION_OTHER',
  AllElements: 'ALL_ELEMENTS',
  Activity: 'ACTIVITY',
} as const;

/**
 * 行为发生在哪：页面（source）+ 上下文（相关元素 / 画布 = 种子元素 id，合集页 = 合集 id，主页 = 用户 id）+ For You 批次。
 * 曝光、打开、停留、收藏都带同一份，服务端按它归因（Memboost、各页面效果看板）。
 */
export type InteractionContext = {
  source: string;
  contextId?: string | null;
  slateId?: string | null;
  /**
   * 本版（2026-11-25 组）：收的是合集网格里折叠成一格的组（格子 mediaCount > 1），整组一起收。
   * 不算归因，只是跟着收藏的 input 一起走（服务端 editConnections includeGroup）
   */
  includeGroup?: boolean;
};

/** 收藏（EditElementsConnectionsToClusters）input 的归因字段；没给就是 UNSPECIFIED（参考版其余调用的值） */
export const attributionInput = (a?: InteractionContext) => ({
  userInteractionSource: a?.source ?? INTERACTION_SOURCE.Unspecified,
  slateId: a?.slateId ?? null,
  contextId: a?.contextId ?? null,
  ...(a?.includeGroup ? { includeGroup: true } : {}),
});

/**
 * 参考版 ElementEventType；ELEMENT_SHARED 是本版 11-28 加的（系统分享，互动面板转发数），
 * ELEMENT_SWIPED_TO 是本版 12-15 加的（看图页左右滑到的元素，点开的那张仍走 ViewElement；服务端记 swipe，不算推荐的点开信号）
 */
export type ElementEventType =
  'ELEMENT_VIEWED' | 'ELEMENT_DOWNLOADED' | 'ELEMENT_LINK_COPIED' | 'ELEMENT_SITE_VISITED' | 'ELEMENT_SHARED' | 'ELEMENT_SWIPED_TO';

export type ImpressionInput = {
  /** 参考版 HubImpressionTargetType：ELEMENT / CLUSTER / PROFILE（本版目前只报 ELEMENT） */
  targetType: 'ELEMENT' | 'CLUSTER' | 'PROFILE';
  targetId: string;
  userInteractionSource?: string | null;
  slateId?: string | null;
  searchTerm?: string | null;
  searchRank?: number | null;
  contextId?: string | null;
  /** 列表里的名次（从 0 起），位置纠偏用 */
  position?: number | null;
  /** 有效曝光（50% 露出满 1 秒）；另报一条，参考版 1% 的那条照报 */
  viewable?: boolean | null;
};

/**
 * 瀑布流加载指标的一份汇总上报（2026-12-12，服务端 modules/analytics/feedLoad.ts，采集在 app 的 feedLoadMetrics.ts）。
 * 两个直方图都是 8 桶，桶界 100/250/500/1000/2000/4000/8000 毫秒，最后一桶是 ≥ 8000。
 */
export type FeedLoadReport = {
  platform: string;
  memoryLoads: number;
  diskLoads: number;
  networkLoads: number;
  errors: number;
  networkMsHist: number[];
  firstImageMsHist: number[];
  viewable: number;
  blankViewable: number;
};

export type ElementEventInput = {
  elementId: string;
  eventType: ElementEventType;
  /** ELEMENT_VIEWED 的停留毫秒 */
  viewTime?: number | null;
  userInteractionSource?: string | null;
  slateId?: string | null;
  contextId?: string | null;
  sourceUrl?: string | null;
};
