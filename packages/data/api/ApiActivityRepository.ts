/**
 * 活动页 API 实现。行映射照m3429 transformActivityToActivityItem（参考版 15 种活动类型）。
 * 本版去掉协作者（2026-11-18 用户要求）：ClusterCollaborateActivity / UserConnectedElementToCollaborativeClusterAggregatableActivity /
 * CollaborationInviteActivity / UserAcceptedCollaborationInviteAtomicActivity 不成行；
 * 2026-12-01 起 ActivityFeedV2 里这四段内联片段也删了（取回来也是 default 返回 null，白占字段数，
 * 而这个查询的字段数贴着服务端 1200 限额 graphql/limits.ts）。
 */
import { trackFollowing } from '../state/relationships';
import { type ActivityItem, type ActivityTabKey } from '../models/activity';
import type { Page } from '../models/feed';
import { ACTIVITY_PAGE_SIZE, type ActivityRepository } from '../repositories/ActivityRepository';
import { formatTimeAgoShort } from '@quirk/core/timeAgo';
import { gql } from './graphqlClient';
import {
  ActivityFeedV2Document,
  DismissUserFollowSuggestionDocument,
  FollowUserDocument,
  GetUserFollowSuggestionsDocument,
  MarkAllActivitiesAsReadDocument,
  UnfollowUserDocument,
} from './documents';
import { type ElementTileDto, type PublicUserDto, imageFromUrl, mapElementTile, requireUserId, requireViewerId } from './mappers';
import { getSuggestionDescription, type SuggestionReasonDto } from './suggestionDescription';

export type ActivityUserDto = PublicUserDto & { isFollowed?: boolean | null };
type ActivityClusterDto = { id: string; name: string; coverImageUrl?: string | null };
export type ActivityDto = {
  __typename: string;
  id: string;
  createdAt: string;
  follower?: ActivityUserDto | null;
  lastFollower?: ActivityUserDto | null;
  secondToLastFollower?: ActivityUserDto | null;
  creator?: ActivityUserDto | null;
  lastConnectedUser?: ActivityUserDto | null;
  secondToLastConnectedUser?: ActivityUserDto | null;
  lastUserThatConnected?: ActivityUserDto | null;
  /** 本版自有：元素评论通知（2026-11-27，documents/own ActivityFeedV2） */
  lastCommenter?: ActivityUserDto | null;
  secondToLastCommenter?: ActivityUserDto | null;
  lastReplier?: ActivityUserDto | null;
  secondToLastReplier?: ActivityUserDto | null;
  /** 本版 2026-11-29：发布页正文 @ 了你 */
  mentioner?: ActivityUserDto | null;
  /** 本版 2026-12-04 帖子类型：引用了你的帖子 / 你的投票截止了 */
  quoter?: ActivityUserDto | null;
  /** 本版 2026-12-24：打赏了你 */
  lastTipper?: ActivityUserDto | null;
  numberOfTippers?: number | null;
  numberOfComments?: number | null;
  numberOfReplies?: number | null;
  cluster?: ActivityClusterDto | null;
  elementTile?: ElementTileDto | null;
  numberOfFollows?: number | null;
  numberOfClusters?: number | null;
  numberOfConnections?: number | null;
  numberOfConnectedElements?: number | null;
  numberOfElements?: number | null;
};

/** 参考版推荐条数（GetUserFollowSuggestions 的 count） */
export const SUGGESTION_COUNT = 10;

function person(u: ActivityUserDto | null | undefined) {
  return u ? { userId: u.id, username: u.username, avatar: imageFromUrl(u.avatarUrl), isVerified: !!u.verifiedProfile, isFollowed: !!u.isFollowed } : null;
}

function clusterPreview(c: ActivityClusterDto | null | undefined, count?: number | null) {
  return c ? { clusterId: c.id, preview: { kind: 'cluster' as const, image: imageFromUrl(c.coverImageUrl), count: count ?? undefined } } : {};
}

function elementPreview(e: ElementTileDto | null | undefined) {
  return e ? { elementId: e.id, preview: { kind: 'element' as const, image: mapElementTile(e).image } } : {};
}

/** m3429：活动 → 行 */
export function mapActivity(a: ActivityDto): ActivityItem | null {
  const base = { id: a.id, createdAt: a.createdAt, timeAgo: formatTimeAgoShort(a.createdAt) };
  const name = a.cluster?.name ?? '';
  switch (a.__typename) {
    case 'UserFollowedActivity': {
      const p = person(a.follower);
      if (!p) return null;
      return {
        ...base,
        ...p,
        kind: 'follow',
        description: { key: p.isFollowed ? 'activity.followedYouBack' : 'activity.followedYou' },
        action: 'followBack',
        pressTarget: 'user',
      };
    }
    case 'ClustersFollowedByUserActivity':
    case 'UserFollowedYourClustersAggregatableActivity': {
      const p = person(a.follower);
      if (!p) return null;
      const n = a.numberOfClusters ?? 1;
      return {
        ...base,
        ...p,
        kind: 'follow',
        description: n > 1 ? { key: 'activity.followedYourCollections', params: { count: n } } : { key: 'activity.followedYourCollection' },
        pressTarget: 'user',
      };
    }
    case 'ClusterFollowActivity':
    case 'UsersFollowedYourClusterAggregatableActivity': {
      const p = person(a.lastFollower);
      if (!p) return null;
      const others = (a.numberOfFollows ?? 1) - 1;
      return {
        ...base,
        ...p,
        kind: 'cluster',
        secondaryAvatar: person(a.secondToLastFollower)?.avatar,
        secondaryUserId: person(a.secondToLastFollower)?.userId,
        description:
          others > 0
            ? { key: 'activity.followedCollectionWithOthers', params: { count: others, collectionName: name } }
            : { key: 'activity.followedCollection', params: { collectionName: name } },
        descriptionSegments:
          others > 0
            ? undefined
            : { leading: { key: 'activity.followedCollectionLeading' }, emphasis: name, trailing: { key: 'activity.followedCollectionTrailing' } },
        ...clusterPreview(a.cluster),
        pressTarget: 'cluster',
      };
    }
    case 'ClusterCreateActivity':
    case 'ClusterFollowerClusterCreatedActivity':
    case 'UserFollowerClusterCreatedActivity': {
      const p = person(a.creator);
      if (!p) return null;
      return {
        ...base,
        ...p,
        kind: 'cluster',
        description: { key: 'activity.createdCollection', params: { collectionName: name } },
        descriptionSegments: { leading: { key: 'activity.createdCollectionLeading' }, emphasis: name },
        ...clusterPreview(a.cluster),
        pressTarget: 'cluster',
      };
    }
    // 本版去掉协作者（2026-11-18 用户要求）：ClusterCollaborateActivity / UserConnectedElementToCollaborativeClusterAggregatableActivity /
    // CollaborationInviteActivity / UserAcceptedCollaborationInviteAtomicActivity 都不再成行，落到 default 返回 null
    case 'UserConnectedYourElementAggregatableActivity':
    case 'ElementConnectionActivity': {
      const p = person(a.lastConnectedUser ?? a.lastUserThatConnected);
      if (!p) return null;
      return {
        ...base,
        ...p,
        kind: 'connection',
        secondaryAvatar: person(a.secondToLastConnectedUser)?.avatar,
        secondaryUserId: person(a.secondToLastConnectedUser)?.userId,
        description: { key: 'activity.connectedYourElement' },
        descriptionSegments: {
          leading: { key: 'activity.connectedYourElementLeading' },
          emphasis: { key: 'activity.connectedYourElementObject' },
        },
        ...elementPreview(a.elementTile),
        pressTarget: 'user',
      };
    }
    case 'UserConnectedElementThroughYouAggregatableActivity': {
      const p = person(a.lastConnectedUser);
      if (!p) return null;
      const others = (a.numberOfConnections ?? 1) - 1;
      return {
        ...base,
        ...p,
        kind: 'connection',
        secondaryAvatar: person(a.secondToLastConnectedUser)?.avatar,
        secondaryUserId: person(a.secondToLastConnectedUser)?.userId,
        description: others > 0 ? { key: 'activity.connectedThroughYouWithOthers', params: { count: others } } : { key: 'activity.connectedThroughYou' },
        ...elementPreview(a.elementTile),
        pressTarget: 'user',
      };
    }
    // 本版自有（2026-11-27）：有人评论了你的元素 / 回复了你的评论。按元素汇总，点整行进元素页（openComments：元素页自动打开互动面板）
    case 'UsersCommentedYourElementAggregatableActivity':
    case 'UsersRepliedYourCommentAggregatableActivity': {
      const replied = a.__typename === 'UsersRepliedYourCommentAggregatableActivity';
      const p = person(replied ? a.lastReplier : a.lastCommenter);
      if (!p) return null;
      const second = person(replied ? a.secondToLastReplier : a.secondToLastCommenter);
      const others = ((replied ? a.numberOfReplies : a.numberOfComments) ?? 1) - 1;
      const key = replied ? 'activity.repliedYourComment' : 'activity.commentedYourElement';
      return {
        ...base,
        ...p,
        kind: 'connection',
        secondaryAvatar: second?.avatar,
        secondaryUserId: second?.userId,
        description: others > 0 ? { key: `${key}WithOthers`, params: { count: others } } : { key },
        ...elementPreview(a.elementTile),
        pressTarget: 'element',
        openComments: true,
      };
    }
    // 本版自有（2026-11-29）：发布页正文里 @ 了你。点整行进元素页并打开互动面板（标题 / 正文在面板里）
    case 'UserMentionedYouInPostAtomicActivity': {
      const p = person(a.mentioner);
      if (!p) return null;
      return {
        ...base,
        ...p,
        kind: 'connection',
        description: { key: 'activity.mentionedYouInPost' },
        // ActivityFeedV2 字段数贴着服务端 1200 限额，这一种只取元素 id，不带预览图
        ...(a.elementTile ? { elementId: a.elementTile.id } : {}),
        pressTarget: 'element',
        openComments: true,
      };
    }
    // 本版自有（2026-12-24）：有人打赏你积分。点整行进我的积分
    case 'UsersTippedYouAggregatableActivity': {
      const p = person(a.lastTipper);
      if (!p) return null;
      const others = (a.numberOfTippers ?? 1) - 1;
      return {
        ...base,
        ...p,
        kind: 'connection',
        description: others > 0 ? { key: 'activity.tippedYouWithOthers', params: { count: others } } : { key: 'activity.tippedYou' },
        pressTarget: 'credits',
      };
    }
    case 'ImportCompleteAtomicActivity': {
      const n = a.numberOfElements ?? 0;
      return {
        ...base,
        kind: 'system',
        userId: '',
        username: '',
        avatar: null,
        isVerified: false,
        isFollowed: false,
        title: { key: 'activity.importComplete' },
        description: a.cluster
          ? { key: 'activity.importedToCollection', params: { count: n, collectionName: name } }
          : { key: 'activity.importedElements', params: { count: n } },
        ...clusterPreview(a.cluster, n),
        pressTarget: a.cluster ? 'cluster' : 'none',
      };
    }
    default:
      return null;
  }
}

export type SuggestionDto = SuggestionReasonDto & { suggestedUser: PublicUserDto & { isFollowed?: boolean | null } };

/** 推荐关注行（文案照m3426 getSuggestionDescription，见 suggestionDescription.ts） */
export function mapSuggestion(s: SuggestionDto): ActivityItem {
  const u = s.suggestedUser;
  return {
    id: `sug-${u.id}`,
    kind: 'suggestion',
    userId: u.id,
    username: u.username,
    avatar: imageFromUrl(u.avatarUrl),
    isVerified: !!u.verifiedProfile,
    isFollowed: !!u.isFollowed,
    fullName: u.fullName ?? null,
    isPro: !!u.isPremium,
    description: getSuggestionDescription(s),
    action: 'follow',
    pressTarget: 'user',
  };
}

export type ActivityFeedData = { activityFeed: { items: ActivityDto[]; meta?: { nextPageCursor?: string | null } | null } };

/** m3428：filters = { ownerId, ...options }，Follows 标签的 options 是 { onlyFollows: true }（m3427） */
export function activityFeedVariables(tab: ActivityTabKey, cursor: string | null, me: string) {
  return {
    filters: tab === 'follows' ? { ownerId: me, onlyFollows: true } : { ownerId: me },
    meta: { pageSize: ACTIVITY_PAGE_SIZE, pageCursor: cursor },
    currentUserId: me,
  };
}

export function mapActivityFeed(data: ActivityFeedData): Page<ActivityItem> {
  const items = data.activityFeed.items.map(mapActivity).filter((a): a is ActivityItem => a != null);
  return { items, nextCursor: data.activityFeed.meta?.nextPageCursor ?? null };
}

export class ApiActivityRepository implements ActivityRepository {
  async getActivityPage(tab: ActivityTabKey, cursor: string | null): Promise<Page<ActivityItem>> {
    return mapActivityFeed(await gql<ActivityFeedData>(ActivityFeedV2Document, activityFeedVariables(tab, cursor, requireUserId())));
  }

  async getFollowSuggestions(): Promise<ActivityItem[]> {
    // 游客按游客 id 拉（服务端只推热门，2026-12-19 聊天页推荐游客也显示）
    const me = requireViewerId();
    const data = await gql<{ userFollowSuggestions: { items: SuggestionDto[] } | null }>(GetUserFollowSuggestionsDocument, {
      userId: me,
      count: SUGGESTION_COUNT,
    });
    return (data.userFollowSuggestions?.items ?? []).map(mapSuggestion);
  }

  async markAllRead(): Promise<void> {
    // m3390 t3：MarkAllActivitiesAsRead({ input: { ownerId } })
    await gql(MarkAllActivitiesAsReadDocument, { input: { ownerId: requireUserId() } });
  }

  async setFollowing(userId: string, follow: boolean): Promise<void> {
    const input = { followerId: requireUserId(), followeeId: userId };
    await trackFollowing(userId, follow, () => gql(follow ? FollowUserDocument : UnfollowUserDocument, { input }));
  }

  async dismissSuggestion(userId: string): Promise<void> {
    await gql(DismissUserFollowSuggestionDocument, { input: { userId: requireUserId(), suggestedUserId: userId } });
  }
}
