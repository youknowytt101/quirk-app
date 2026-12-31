/**
 * 活动页的数据模型（m3390 ActivityScreen / m3391 AllActivityTab / m3397 ActivityRow /
 * m3429 transformActivityToActivityItem）。
 *
 * 数据层只给结构和 i18n key，文案由页面翻译。行型照 m3429 的 type：
 * - follow：UserFollowedActivity 等（描述 activity.followedYou / followedYouBack，按钮 Follow back）
 * - cluster：ClusterCreateActivity / *ClusterCreatedActivity / ClusterFollowActivity（描述带加粗合集名，右侧合集封面）
 * - connection：UserConnectedYourElement* / ElementConnectionActivity（右侧元素缩略图）
 * - system：ImportCompleteAtomicActivity（没有 actor，标题 activity.importComplete）
 * - suggestion：推荐关注（m3391 appendSocialSuggestions）
 * 参考版还有协作类（ClusterCollaborateActivity、CollaborationInviteActivity 的 Accept 按钮、接受邀请），
 * 本版随协作者功能删除（2026-11-18 用户要求）。
 */
import type { ImageSource } from './content';

export type ActivityKind = 'follow' | 'cluster' | 'connection' | 'system' | 'suggestion';

/** 一段要翻译的文字：key + 插值参数 */
export type ActivityText = { key: string; params?: Record<string, string | number> };

/** 描述分段（原 descriptionSegments：leading 普通字、emphasis 加粗合集名 / 对象、trailing 普通字） */
export type ActivityDescriptionSegments = { leading: ActivityText; emphasis: string | ActivityText; trailing?: ActivityText };

export type ActivityPreview = { kind: 'cluster'; image: ImageSource | null; count?: number } | { kind: 'element'; image: ImageSource | null };

export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  /** 主 actor（system 行没有，userId 为空串） */
  userId: string;
  username: string;
  avatar: ImageSource | null;
  isVerified: boolean;
  isFollowed: boolean;
  /** 显示名（推荐关注带；聊天页「发现用户」卡片用，2026-11-23） */
  fullName?: string | null;
  /** 当前是 Pro（推荐关注带，卡片 @用户名后面的 PRO 徽章） */
  isPro?: boolean;
  /** 聚合类活动的第二个人（头像叠放，原 secondaryActor） */
  secondaryAvatar?: ImageSource | null;
  /** 第二个人的 id（默认头像取色用） */
  secondaryUserId?: string;
  /** system 行的标题（原 titleText） */
  title?: ActivityText;
  description: ActivityText;
  descriptionSegments?: ActivityDescriptionSegments;
  /** 服务端给的自定义说明（推荐关注的 "Creator of …"），有它就不用 description */
  descriptionText?: string;
  /** 右上角的相对时间，例如 "22d"；推荐关注没有 */
  timeAgo?: string;
  /** ISO 时间，用来分组 */
  createdAt?: string;
  action?: 'follow' | 'followBack';
  preview?: ActivityPreview;
  clusterId?: string;
  elementId?: string;
  /** 点整行去哪（原 pressTarget） */
  pressTarget: 'user' | 'cluster' | 'element' | 'credits' | 'none';
  /** pressTarget element 时进元素页顺手打开互动面板（评论通知，2026-11-27） */
  openComments?: boolean;
};

/** 分组 key：today / yesterday / lastSevenDays / last30Days / older / suggestions（翻译 activity.<key>） */
export type ActivityGroupKey = 'today' | 'yesterday' | 'lastSevenDays' | 'last30Days' | 'older' | 'suggestions';

export type ActivityGroup = {
  key: ActivityGroupKey;
  items: ActivityItem[];
};

/** 活动页的两个标签（设计参考） */
export type ActivityTabKey = 'all' | 'follows';

/** 按创建时间分组（今天 / 昨天 / 7 天内 / 30 天内 / 更早） */
export function activityGroupKeyOf(createdAt: string | undefined, now = Date.now()): ActivityGroupKey {
  if (!createdAt) return 'older';
  const day = 24 * 60 * 60 * 1000;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const t = new Date(createdAt).getTime();
  if (t >= startOfToday.getTime()) return 'today';
  if (t >= startOfToday.getTime() - day) return 'yesterday';
  if (now - t <= 7 * day) return 'lastSevenDays';
  if (now - t <= 30 * day) return 'last30Days';
  return 'older';
}

export function groupActivities(items: ActivityItem[]): ActivityGroup[] {
  const order: ActivityGroupKey[] = ['today', 'yesterday', 'lastSevenDays', 'last30Days', 'older'];
  const map = new Map<ActivityGroupKey, ActivityItem[]>();
  for (const item of items) {
    const key = activityGroupKeyOf(item.createdAt);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return order.filter((k) => map.has(k)).map((key) => ({ key, items: map.get(key)! }));
}
