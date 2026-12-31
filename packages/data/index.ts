/**
 * 数据层入口。页面只通过这里拿数据，不直接发网络请求。
 * 各域都是 api/Api*Repository（自有后端，走参考版 GraphQL schema 形状，Document 原文见 app/docs/api/）；端点由 EXPO_PUBLIC_API_URL 配置（见 @quirk/core/dataSource）。
 * 2026-12-05 删掉 mock 数据层（用户定）：Mock*Repository、mock 场景、按域切换数据源都没了。
 */
import { ApiActivityRepository } from './api/ApiActivityRepository';
import { ApiAuthRepository } from './api/ApiAuthRepository';
import { ApiChatRepository } from './api/ApiChatRepository';
import { ApiCommentRepository } from './api/ApiCommentRepository';
import { ApiContactsRepository } from './api/ApiContactsRepository';
import { ApiNearbyRepository } from './api/ApiNearbyRepository';
import { ApiSearchRepository } from './api/ApiSearchRepository';
import { ApiElementRepository, ApiExploreRepository, ApiFeatureFlagRepository, ApiFeedRepository, ApiPremiumRepository } from './api/ApiContentRepositories';
import { ApiAccountRepository, ApiClusterRepository, ApiProfileRepository } from './api/ApiSocialRepositories';
import type { AccountRepository } from './repositories/AccountRepository';
import type { ActivityRepository } from './repositories/ActivityRepository';
import type { AuthRepository } from './repositories/AuthRepository';
import type { ChatRepository } from './repositories/ChatRepository';
import type { CommentRepository } from './repositories/CommentRepository';
import type { ClusterRepository } from './repositories/ClusterRepository';
import type { ContactsRepository } from './repositories/ContactsRepository';
import type { NearbyRepository } from './repositories/NearbyRepository';
import type { ElementRepository } from './repositories/ElementRepository';
import type { ExploreRepository } from './repositories/ExploreRepository';
import type { FeatureFlagRepository } from './repositories/FeatureFlagRepository';
import type { FeedRepository } from './repositories/FeedRepository';
import type { PremiumRepository } from './repositories/PremiumRepository';
import type { ProfileRepository } from './repositories/ProfileRepository';
import type { SearchRepository } from './repositories/SearchRepository';
import { useSessionStore } from './state/session';

export type Repositories = {
  auth: AuthRepository;
  flags: FeatureFlagRepository;
  feed: FeedRepository;
  explore: ExploreRepository;
  profile: ProfileRepository;
  search: SearchRepository;
  cluster: ClusterRepository;
  element: ElementRepository;
  activity: ActivityRepository;
  account: AccountRepository;
  /** 付费墙 = Pro 会员（2026-11-21，models/pro） */
  premium: PremiumRepository;
  /** 通讯录同步（m3450 SyncContactsBatch） */
  contacts: ContactsRepository;
  /** 【本版新增】聊天（参考版没有，docs/CHAT_PLAN.md） */
  chat: ChatRepository;
  /** 【本版新增】元素评论（2026-11-27，元素页互动面板） */
  comments: CommentRepository;
  /** 【本版新增】附近的人（2026-12-06，聊天页） */
  nearby: NearbyRepository;
};

const flags = new ApiFeatureFlagRepository();

export const repositories: Repositories = {
  auth: new ApiAuthRepository(),
  flags,
  feed: new ApiFeedRepository(),
  explore: new ApiExploreRepository(),
  profile: new ApiProfileRepository(),
  search: new ApiSearchRepository(flags),
  cluster: new ApiClusterRepository(),
  element: new ApiElementRepository(),
  activity: new ApiActivityRepository(),
  account: new ApiAccountRepository(),
  premium: new ApiPremiumRepository(),
  contacts: new ApiContactsRepository(),
  chat: new ApiChatRepository(),
  comments: new ApiCommentRepository(),
  nearby: new ApiNearbyRepository(),
};

/** 当前登录用户（未登录为 null） */
export function useCurrentUser() {
  return useSessionStore((s) => s.user);
}

export * from './models/content';
export * from './models/feed';
export * from './models/explore';
export * from './models/profile';
export * from './models/auth';
export * from './models/search';
export * from './models/cluster';
export * from './models/element';
export * from './models/activity';
export * from './models/account';
export * from './models/contacts';
export * from './models/premium';
export * from './models/pro';
export * from './models/flags';
export * from './models/contentFiltering';
export * from './models/chat';
export * from './models/nearby';

// 页面要用的几个数据层工具（2026-12-05：页面只从这里拿，不直接引 data/api/*）
export { ApiError } from './api/apiError';
// 登录失效回调：宿主接成会话登出 + 提示（app/src/platform/hostBindings.ts）
export { setAuthFailureHandler } from './api/transport';
// 游客发了要登录的写操作（urql 本地拦下）：宿主接成弹登录页（app/src/navigation/requireSignIn.ts）
export { setLoginRequiredHandler } from './api/transport';
// 不该发生的请求失败：宿主接到错误追踪（app/src/platform/hostBindings.ts）
export { setRequestErrorHandler } from './urql/requestErrorExchange';
// 同一个操作短时间反复发：宿主接到错误追踪
export { setRequestStormHandler } from './urql/requestStormExchange';
export { signupSession } from './api/signupSession';
export { tokenStore } from './api/tokenStore';
export { fetchWebPreview, type WebPreview } from './api/webPreview';
