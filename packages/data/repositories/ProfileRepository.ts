import type { FeedElement, Page } from '../models/feed';
import type { InteractionContext } from '../models/interactions';
import type { ProfileCollection, ProfileConnection, ProfileDetails, ProfileSearchFilters } from '../models/profile';
import type { ReorderMove } from './ClusterRepository';

/** 个人主页数据。userId 为 null 表示当前登录用户。 */
export interface ProfileRepository {
  getProfile(userId: string | null): Promise<ProfileDetails>;
  getElements(userId: string | null, cursor: string | null, pageSize?: number): Promise<Page<FeedElement>>;
  /** 在某人的元素里搜索（m2648 useProfileSearchElements） */
  searchElements(userId: string | null, query: string, filters?: ProfileSearchFilters): Promise<Page<FeedElement>>;
  /** 在某人的合集里搜索（m3324 useProfileSearchClusters） */
  searchCollections(userId: string | null, query: string): Promise<ProfileCollection[]>;
  /** 把元素存到自己主页（m3094 submitDraftToProfile / runProfileConnect，Move 面板 Profile 行，6j-1a） */
  /** attribution 同 ClusterRepository.connectElements */
  saveElementsToProfile(ids: string[], attribution?: InteractionContext): Promise<void>;
  /**
   * 从自己主页移除元素（m2194 Remove → editElementsConnectionsToClusters 断开主页公开元素合集；
   * Move 也是先连目标合集再断主页，6 批 profile-elements）
   */
  removeElementsFromProfile(ids: string[]): Promise<void>;
  /** 主页元素排序（m3305 → m3258 onReorder → useReorderClusterElement，主页公开元素合集）：只提交被拖的那个（move），orderedIds 是完整新顺序 */
  reorderElements(orderedIds: string[], move: ReorderMove): Promise<void>;
  getCollections(userId: string | null): Promise<ProfileCollection[]>;
  setFollowing(userId: string, follow: boolean): Promise<void>;
  /** 关注者 / 正在关注列表（m3289 ConnectionsList，query 为搜索词） */
  getFollowers(userId: string | null, query: string): Promise<ProfileConnection[]>;
  getFollowing(userId: string | null, query: string): Promise<ProfileConnection[]>;
  /** 我关注的人，一页一页拿（发帖页 @ 候选横滑到头接着加载，2026-12-03） */
  getMyFollowingPage(cursor: string | null, pageSize: number): Promise<Page<ProfileConnection>>;
  /** 换头像（m2308 useSaveCoppedImage 的 profile-avatar 分支 → uploadAvatarImage + editProfilePhoto） */
  updateAvatar(imageUri: string): Promise<void>;
  /** 拉黑 / 解除拉黑（m3320 Block → blockOtherUser；m2955 unblockOtherUser） */
  setBlocked(userId: string, blocked: boolean): Promise<void>;
  /** 已拉黑的账号（m2955 useGetBlockedUsersQuery） */
  getBlocked(): Promise<ProfileConnection[]>;
  /** 举报用户（m3320 Report） */
  reportUser(userId: string): Promise<void>;
}
