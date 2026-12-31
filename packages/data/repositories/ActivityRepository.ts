import type { ActivityItem, ActivityTabKey } from '../models/activity';
import type { Page } from '../models/feed';

/** 活动页每页条数（m3428 useActivityFeed pageSize 40） */
export const ACTIVITY_PAGE_SIZE = 40;

/** 活动页数据（m3390 ActivityScreen）。 */
export interface ActivityRepository {
  /**
   * 活动列表一页（m3428 useActivityFeed → useCursorPaginatedQuery(ActivityFeed)，pageSize 40）。
   * Follows 标签参考版把 { onlyFollows: true } 并进 filters 由服务端过滤（m3427）。按时间分组由页面做。
   */
  getActivityPage(tab: ActivityTabKey, cursor: string | null): Promise<Page<ActivityItem>>;
  /** All 标签末尾的推荐关注（m3391 useFollowSuggestions → GetUserFollowSuggestions） */
  getFollowSuggestions(): Promise<ActivityItem[]>;
  /** 进活动页聚焦时全部标记已读（m3390 useFocusEffect → MarkAllActivitiesAsRead({ input: { ownerId } })） */
  markAllRead(): Promise<void>;
  setFollowing(userId: string, follow: boolean): Promise<void>;
  /** 推荐关注卡片点 ×：服务端记下，以后不再推荐这个人（本版自有，2026-11-23，聊天页「发现用户」） */
  dismissSuggestion(userId: string): Promise<void>;
  // 参考版的协作邀请（acceptInvite / getInvite / declineInvite）随协作者功能删除（2026-11-18 用户要求）
}
