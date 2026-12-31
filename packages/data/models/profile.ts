/**
 * 个人主页的数据模型（m3294 ProfileScreen / m3315 ProfileHeader / m3316 ProfileInfo /
 * m3296 ProfileClusterGrid / m3305 ProfileElementGrid 用到的字段）。
 */
import type { ImageSource } from './content';
import type { AuthorMute } from './timeline';

/** 头像预览（关注者叠放等）：seed 是用户 id，没头像时默认头像按它取色 */
export type AvatarPreview = { avatar: ImageSource | null; seed: string };

export type ProfileDetails = {
  id: string;
  name: string;
  username: string;
  avatar: ImageSource | null;
  /** 主页背景图（2026-12-22）；没设过为 null */
  banner?: ImageSource | null;
  /** 认证主页（别人的认证主页由 ProfileScreen 换到 VerifiedProfile） */
  isVerified: boolean;
  /** Premium 用户：用户名后面跟徽章（m3316 用户名行 = m2623 PremiumText isPremium）。没给当作不是 */
  isPremium?: boolean;
  /** 当前用户拉黑了对方（m3332 isBlockedByCurrentUser = !isMyProfile && isBlockedByUser）。没给当作没拉黑 */
  isBlocked?: boolean;
  /** 当前用户隐藏 / 屏蔽了对方（2026-12-23）。之后自己改过的以 state/relationships 为准，界面用 useMuteState */
  mute?: AuthorMute;
  /** 能给他打赏积分（导入的作者收不了，2026-12-24）。没给当作不能 */
  canReceiveCredits?: boolean;
  followerCount: number;
  followingCount: number;
  /** 关注者头像（最多 3 个，叠放显示在计数前面；seed 是用户 id，默认头像取色用） */
  followerAvatars: AvatarPreview[];
  /** Profile 标签上的元素数 */
  elementCount: number;
  /** Collections 标签上的合集数 */
  collectionCount: number;
  /** 关注的合集数（原 statistics.numberOfFollowedClusters；关注页 Clusters 标签计数，m3285）。没给当作 0 */
  followedClusterCount?: number;
  /** 简介（m3316 bioAndWebsite 区第一行） */
  bio?: string;
  /** 网站（m3316 简介下的文字链接，点了走 handleOpenUrl） */
  websiteUrl?: string;
  /** 社交账号（原 PublicProfileDetails.socialLinks；用户名和 *Url 两种都可能有值，见 features/profile/socialLinks.ts） */
  socialLinks?: ProfileSocialLinks;
  /** 当前用户是否已关注（看别人主页时） */
  isFollowed: boolean;
};

export type ProfileSocialLinks = {
  instagram?: string;
  instagramUrl?: string;
  twitter?: string;
  twitterUrl?: string;
  tikTok?: string;
  tiktokUrl?: string;
  spotify?: string;
  /** 微信号（本版自有，没有链接，点了复制） */
  wechat?: string;
  /** 2026-11-25 本版加：Facebook / Telegram 点了开网页；QQ / 与你没有链接，点了复制 */
  facebook?: string;
  telegram?: string;
  qq?: string;
  yuni?: string;
};

export type ProfileCollection = {
  id: string;
  name: string;
  elementCount: number;
  cover: ImageSource | null;
  isPinned: boolean;
  /** 有子合集（m3094 ClusterItem.hasSubClusters；Move 面板据此拉子合集画树，6j-1b）。没给当作没有 */
  hasSubClusters?: boolean;
  /** 私密（m3037 新建子合集时 parentIsPrivate → m2318 resolveNewClusterPrivacy 锁私密）。没给当作公开 */
  isPrivate?: boolean;
};

/**
 * 关注者 / 正在关注列表里的一行（m2680 ConnectionListItem + m2622 UserActivity）。
 */
/** 主页内搜索筛选（KI-45，m3292 ProfileSearchFilterSheet / useProfileSearchFilterStore） */
export type ProfileElementTypeFilter = 'all' | 'images' | 'videos' | 'urls' | 'notes';
export type ProfileSortBy = 'relevance' | 'newest' | 'oldest' | 'mostPopular';
export type ProfileSearchFilters = { elementType: ProfileElementTypeFilter; sortBy: ProfileSortBy };
export const DEFAULT_PROFILE_SEARCH_FILTERS: ProfileSearchFilters = { elementType: 'all', sortBy: 'relevance' };

export type ProfileConnection = {
  id: string;
  name: string;
  username: string;
  avatar: ImageSource | null;
  isVerified: boolean;
  /** 当前用户是否已关注这个人 */
  isFollowed: boolean;
  /** 本版：Pro 有效（UserPublicProfile.isPremium），@用户名后画 PRO 徽章 */
  isPro?: boolean;
};

/** ProfileConnections 页的三个标签（m3285 useConnectionTabs） */
export type ConnectionTabKey = 'followers' | 'following' | 'collections';
