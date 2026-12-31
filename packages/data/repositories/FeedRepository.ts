import type { LandingProfile } from '../state/landingProfile';
import type { FeedElement, Page, UserSummary } from '../models/feed';

/** 首页 Feed + 当前用户。切换真实接口时只换实现，不动页面。 */
export interface FeedRepository {
  /** pageSize 缺省 20（首页网格）；画布一页要 120 个，传大页少发几次请求（服务端上限 100） */
  getForYouFeed(cursor: string | null, pageSize?: number): Promise<Page<FeedElement>>;
  /** 离开 For You 时确认看到哪一张（参考版 AcknowledgeForYouViewed） */
  acknowledgeForYouViewed(elementId: string): Promise<void>;
  /** 动态页是否有未读（m3466 useActivityUnreadState，决定闪电按钮上的蓝点） */
  getActivityUnread(): Promise<boolean>;
  /** 登录后的当前用户 */
  getMe(): Promise<UserSummary>;
  /** 冷启落点画像（m2211 从 me.statistics.numberOfElements / me.createdAt 取，写进 m1639） */
  getMyLandingProfile(): Promise<LandingProfile>;
  // 首次进 For You 前的就绪检查（m2760 ensureForYouFeedReady）2026-12-11 挪到 queries/forYouPage.ts
}
