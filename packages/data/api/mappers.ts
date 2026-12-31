/**
 * GraphQL 响应 → 页面模型。字段名照参考版 Document（app/docs/api/*.graphql）。
 * 只做页面现在用到的字段；没映射的（受限遮罩、商品价格细节等）在注释里列出；NSFW 状态 / aiGenerated 已在 mapElementTile 映射，接入时再补。
 */
import type { ClusterDetails } from '../models/cluster';
import type { FeaturedCollection } from '../models/explore';
import type { SearchClusterResult, SearchStarter, SearchUserResult } from '../models/search';
import type { ImageSource } from '../models/content';
import type { VideoStoryboard } from '../models/element';
import type { FeedElement, Page, UserSummary } from '../models/feed';
import type { ProfileCollection, ProfileConnection, ProfileDetails } from '../models/profile';
import type { AuthorMute } from '../models/timeline';
import { currentViewerId, useSessionStore } from '../state/session';
import { signupSession } from './signupSession';

// ---------- 参考版字段（只声明用到的部分） ----------

export type ListMetadataDto = { count?: number | null; nextPageCursor?: string | null };

export type MediaDto = {
  __typename?: 'StaticImage' | 'AnimatedImage' | 'Video' | string;
  url?: string | null;
  width?: number | null;
  height?: number | null;
  thumbnail?: { url?: string | null } | null;
  mux?: { playbackUrl?: string | null; mp4Url?: string | null } | null;
  video?: { url?: string | null; thumbnailUrl?: string | null } | null;
  /** 视频进度条缩略图拼图（本版 2026-12-18，只有元素页详情 ElementDetailsById 选了） */
  storyboard?: VideoStoryboard | null;
  aiGenerated?: boolean | null;
  notSafeForWorkStatus?: string | null;
  blurHash?: string | null;
};

export type ElementTileDto = {
  __typename?: 'MediaElementTile' | 'ProductElementTile' | 'WebsiteElementTile' | 'TextElementTile' | string;
  id: string;
  /** For You 推荐批次（FeedElementTile 片段选了；其他列表为空） */
  slateId?: string | null;
  /** 文章是 ARTICLE，其余为空 */
  contentType?: string | null;
  hasMoreMedia?: boolean | null;
  owner?: { id: string } | null;
  /** 原 ElementCaption { text }（Document 只在 MediaElementTile 上选了） */
  generatedCaption?: { text?: string | null } | null;
  media?: MediaDto | null;
  multipleMedia?: MediaDto[] | null;
  text?: string | null;
  articleTitle?: string | null;
  source?: { sourceUrl?: string | null; url?: string | null } | null;
  // 参考版 Document 还选了 ProductElementTile 的 name / brand / price 和各 tile 的 product；本版 2026-11-18 去掉了商品元素，不读这些字段
};

export type PublicUserDto = {
  id: string;
  username: string;
  fullName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  isFollowed?: boolean | null;
  isVerifiedProfile?: boolean | null;
  verifiedProfile?: { slug?: string | null } | null;
  /** 本版：Pro 有效（服务端 users.pro_expires_at > now） */
  isPremium?: boolean | null;
};

export type ClusterListItemDto = {
  id: string;
  name: string;
  numberOfElements?: number | null;
  coverImageUrl?: string | null;
  cover?: { url?: string | null; video?: { thumbnailUrl?: string | null } | null } | null;
  isPinnedToUserProfile?: boolean | null;
  isPrivate?: boolean | null;
  subClusters?: { items?: { id: string }[] | null; meta?: { count?: number | null } | null } | null;
};

/** m1725 getElementGeneratedCaptionText：generatedCaption.text 是字符串且 trim 后非空才返回（trim 后的） */
export function getElementGeneratedCaptionText(tile: Pick<ElementTileDto, 'generatedCaption'> | null | undefined): string | null {
  const text = tile?.generatedCaption?.text;
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ---------- 映射 ----------

/** 登录用户；注册中（兴趣页 signIn 之前）回落到 createIncompleteSignupSession 记下的用户（KI-60，见 signupSession.ts） */
export const currentUserId = (): string | null => useSessionStore.getState().user?.id ?? signupSession.get();

export function requireUserId(): string {
  const id = currentUserId();
  if (!id) throw new Error('需要登录');
  return id;
}

/**
 * 读数据时的「我」（查询参数 viewerId / currentUserId 等）：登录用户，没登录是游客 id（2026-12-13 游客浏览，state/session currentViewerId）。
 * 写操作仍用 requireUserId
 */
export function requireViewerId(): string {
  const id = currentViewerId() ?? signupSession.get();
  if (!id) throw new Error('没有登录也没有游客身份');
  return id;
}

export const imageFromUrl = (url: string | null | undefined): ImageSource | null => {
  if (!url) return null;
  return { uri: url };
};

/** 元素媒体图：有地址用地址；没有（游客看擦边 / 露骨，服务端不发原图，2026-12-13）用 blurhash 画模糊图 */
export const elementImage = (url: string | null | undefined, blurHash: string | null | undefined): ImageSource | null =>
  imageFromUrl(url) ?? (blurHash ? { blurhash: blurHash } : null);

/** 参考版 FeedElementTile → 网格卡片 */
export function mapElementTile(tile: ElementTileDto): FeedElement {
  let element = mappedTiles.get(tile);
  if (element == null) {
    element = buildElementTile(tile);
    mappedTiles.set(tile, element);
  }
  return element;
}

/** 同一份 DTO 映射出同一个对象：翻页追加时，已经显示的格子不跟着重渲染 */
const mappedTiles = new WeakMap<ElementTileDto, FeedElement>();

function buildElementTile(tile: ElementTileDto): FeedElement {
  const media = tile.media ?? tile.multipleMedia?.[0] ?? null;
  const isVideo = media?.__typename === 'Video';
  const imageUrl = isVideo ? (media?.thumbnail?.url ?? media?.url) : (media?.url ?? media?.video?.thumbnailUrl);
  const width = media?.width ?? 1;
  const height = media?.height ?? 1;
  const element: FeedElement = {
    id: tile.id,
    image: elementImage(imageUrl, media?.blurHash) ?? { uri: '' },
    aspectRatio: width > 0 && height > 0 ? width / height : 1,
    // 参考版只给 hasMoreMedia（布尔），不给张数；多图按 2 显示叠图标记
    mediaCount: tile.hasMoreMedia || (tile.multipleMedia?.length ?? 0) > 1 ? Math.max(2, tile.multipleMedia?.length ?? 2) : 1,
    isVideo,
  };
  // 内容过滤标记（m1743 / m2959 按媒体的 notSafeForWorkStatus、aiGenerated 判断 Blur / Hide）
  if (media?.notSafeForWorkStatus === 'SUGGESTIVE' || media?.notSafeForWorkStatus === 'EXPLICIT') element.nsfw = media.notSafeForWorkStatus;
  if (media?.aiGenerated) element.aiGenerated = true;
  if (media?.blurHash) element.blurHash = media.blurHash;
  // 视频播放地址：和元素页详情同一个取法（elementDetails mapElementDetails 的 videoUri）
  const videoUri = isVideo ? (media?.mux?.playbackUrl ?? media?.url) : null;
  if (videoUri) element.videoUri = videoUri;
  // For You 的推荐批次（原 getForYouFeedElement 挂 recommendationContext.slateId；曝光 / 打开上报带上）
  if (tile.slateId) element.slateId = tile.slateId;
  if (tile.owner?.id) element.ownerId = tile.owner.id;
  if (tile.contentType === 'ARTICLE') element.isArticle = true;
  if (tile.__typename === 'TextElementTile' && tile.text) element.text = { kind: 'note', body: tile.text };
  if (tile.__typename === 'WebsiteElementTile') {
    // m1725 getElementResolvedUrl：source.sourceUrl ?? source.url
    const url = tile.source?.sourceUrl ?? tile.source?.url ?? '';
    if (media) {
      // 有媒体：m2453 LinkElement（媒体 + 链接条，标签 m2454 getLinkLabel）
      element.link = { url, articleTitle: tile.articleTitle ?? undefined };
    } else {
      // 没媒体：m2377 LinkFallbackCard（域名大字）；url 缺失时退回标题
      element.text = { kind: 'url', body: url || (tile.articleTitle ?? ''), ...(url && tile.articleTitle ? { title: tile.articleTitle } : null) };
    }
  }
  return element;
}

export function toPage<TDto, T>(list: { items?: TDto[] | null; meta?: ListMetadataDto | null } | null | undefined, map: (x: TDto) => T): Page<T> {
  return { items: (list?.items ?? []).map(map), nextCursor: list?.meta?.nextPageCursor ?? null };
}

/** ForYouDetailed 的 data（Document 见 app/docs/api/operations.graphql） */
export type ForYouDetailedData = { forYou: { items: { element: ElementTileDto }[]; meta: ListMetadataDto } };

export function mapForYouPage(data: ForYouDetailedData): Page<FeedElement> {
  return toPage(data.forYou, (i) => mapElementTile(i.element));
}

/** FollowingTimeline 的 data（关注流：发布 + 收藏，一条一格） */
export type FollowingTimelineData = {
  followingTimeline: {
    items: { element: ElementTileDto; savedBy?: { id: string; fullName?: string | null; username?: string | null } | null }[];
    meta: ListMetadataDto;
  };
};

export function mapFollowingItem({ element, savedBy }: FollowingTimelineData['followingTimeline']['items'][number]): FeedElement {
  const mapped = mapElementTile(element);
  const name = savedBy?.fullName || savedBy?.username;
  if (savedBy && name) mapped.savedBy = { id: savedBy.id, name };
  return mapped;
}

/** ExploreSpotlightItem（GetFeaturedSpotlights / GetCategorySpotlights 的 items） */
export type SpotlightDto = {
  cluster?: {
    id: string;
    name: string;
    numberOfElements: number;
    owner: { username: string; verifiedProfile?: object | null };
    topElements?: { media?: { url?: string | null } | null }[] | null;
  } | null;
};

/**
 * spotlight → 精选合集卡（本版模型；m3212 mapExploreSpotlightToFeaturedCluster 没逐字段搬，没有 cluster 的项为 null 由调用方滤掉，同原 _temp3）
 */
export function mapSpotlightToFeaturedCollection(s: SpotlightDto): FeaturedCollection | null {
  const c = s.cluster;
  if (!c) return null;
  return {
    id: c.id,
    title: c.name,
    username: c.owner.username,
    hasVerifiedProfile: !!c.owner.verifiedProfile,
    elementCount: c.numberOfElements,
    images: (c.topElements ?? []).slice(0, 3).map((e) => imageFromUrl(e.media?.url) ?? { uri: '' }),
  };
}

/**
 * ClusterDetails 的 cluster（ClusterBasic + ClusterDetailsSharedFields + collaborators + subClusters）。
 * 原 Document 仍选 collaborators / isCollaborator，本版去掉协作者（2026-11-18 用户要求）后不再读。
 */
export type ClusterDetailsDto = {
  id: string;
  name: string;
  description?: string | null;
  numberOfElements: number;
  isPrivate: boolean;
  isFollowed?: boolean | null;
  coverImageUrl?: string | null;
  cover?: { url?: string | null } | null;
  owner: { id: string; username: string; avatarUrl?: string | null; verifiedProfile?: { slug?: string | null; avatarUrl?: string | null } | null };
  parentCluster?: { id: string; name: string; isPrivate: boolean } | null;
  subClusters?: { items: ClusterDetailsDto[] } | null;
  /** 只有从列表（UserClusters，pinStatusUserId）带进来的 selectedCluster 才有 */
  isPinnedToUserProfile?: boolean | null;
};

/**
 * ClusterDetails → 页面模型。作者头像同m2629 getClusterHeaderAvatars 的第一个：verifiedProfile.avatarUrl 优先。
 * isPinned 参考版不在 ClusterDetails 里：取 selectedCluster（列表带进来的）isPinnedToUserProfile，再叠 pinnedClusterOverrides（m3084），见 useCluster。
 */
export function mapClusterDetails(cluster: ClusterDetailsDto, me: string | null | undefined, isPinned = false): ClusterDetails {
  return {
    id: cluster.id,
    name: cluster.name,
    ownerUsername: cluster.owner.username,
    ownerId: cluster.owner.id,
    elementCount: cluster.numberOfElements,
    ownerAvatar: imageFromUrl(cluster.owner.verifiedProfile?.avatarUrl ?? cluster.owner.avatarUrl),
    ownerVerified: cluster.owner.verifiedProfile != null,
    isFollowed: !!cluster.isFollowed,
    // 本版没有协作者：只有作者能编辑
    canEdit: cluster.owner.id === me,
    description: cluster.description ?? '',
    isPrivate: cluster.isPrivate,
    isPrivacyLocked: !!cluster.parentCluster?.isPrivate,
    isPinned,
    cover: imageFromUrl(cluster.cover?.url ?? cluster.coverImageUrl),
    parentCluster: cluster.parentCluster ? { id: cluster.parentCluster.id, name: cluster.parentCluster.name } : null,
  };
}

/** ClusterDetails.subClusters 的一项 → 主页合集卡模型（子合集列表） */
export function mapSubcluster(c: ClusterDetailsDto): ProfileCollection {
  return {
    id: c.id,
    name: c.name,
    elementCount: c.numberOfElements,
    cover: imageFromUrl(c.cover?.url ?? c.coverImageUrl),
    isPinned: c.isPinnedToUserProfile === true,
    isPrivate: c.isPrivate,
  };
}

/** SearchGlobalElementsUser 的 items（BaseSearchElementTile 片段，SearchElement 不是 ElementTile） */
export type SearchElementDto = {
  id: string;
  image?: { url?: string | null; width?: number | null; height?: number | null; aspectRatio?: number | null; mp4Url?: string | null } | null;
  type?: string | null;
  aiGenerated?: boolean | null;
  notSafeForWorkStatus?: string | null;
};

export function mapSearchElement(e: SearchElementDto): FeedElement {
  const w = e.image?.width ?? 0;
  const h = e.image?.height ?? 0;
  const element: FeedElement = {
    id: e.id,
    image: imageFromUrl(e.image?.url) ?? { uri: '' },
    aspectRatio: e.image?.aspectRatio ?? (w > 0 && h > 0 ? w / h : 1),
    mediaCount: 1,
  };
  if (e.notSafeForWorkStatus === 'SUGGESTIVE' || e.notSafeForWorkStatus === 'EXPLICIT') element.nsfw = e.notSafeForWorkStatus;
  if (e.aiGenerated) element.aiGenerated = true;
  return element;
}

/** SearchStarters 的 items */
export type StarterDto = { id: string; searchTerm: string; primaryText: string; secondaryText?: string | null; coverImage?: { url?: string | null } | null };

export function mapSearchStarter(s: StarterDto): SearchStarter {
  return {
    id: s.id,
    searchTerm: s.searchTerm,
    primaryText: s.primaryText,
    secondaryText: s.secondaryText ?? undefined,
    coverImage: imageFromUrl(s.coverImage?.url) ?? undefined,
  };
}

/** SearchClusters 的 items */
export type ClusterResultDto = {
  id: string;
  name: string;
  numberOfElements: number;
  coverImageUrl?: string | null;
  cover?: { url?: string | null; aiGenerated?: boolean | null; notSafeForWorkStatus?: string | null } | null;
  owner: { username: string };
};

export function mapSearchClusterResult(c: ClusterResultDto): SearchClusterResult {
  return {
    id: c.id,
    name: c.name,
    ownerUsername: c.owner.username,
    elementCount: c.numberOfElements,
    cover: imageFromUrl(c.cover?.url ?? c.coverImageUrl) ?? undefined,
  };
}

/** SearchUsers 的 items（SearchUser） */
export function mapSearchUserResult(u: PublicUserDto): SearchUserResult {
  return {
    id: u.id,
    name: u.name ?? u.fullName ?? u.username,
    username: u.username,
    avatar: imageFromUrl(u.avatarUrl) ?? undefined,
    isVerified: !!(u.isVerifiedProfile ?? u.verifiedProfile),
    isPro: !!u.isPremium,
  };
}

export function mapUserSummary(u: PublicUserDto): UserSummary {
  return { id: u.id, username: u.username, fullName: u.fullName ?? u.name ?? u.username, avatar: imageFromUrl(u.avatarUrl) };
}

export function mapConnection(u: PublicUserDto): ProfileConnection {
  return {
    id: u.id,
    name: u.fullName ?? u.name ?? u.username,
    username: u.username,
    avatar: imageFromUrl(u.avatarUrl),
    isVerified: !!(u.isVerifiedProfile ?? u.verifiedProfile),
    isFollowed: !!u.isFollowed,
    isPro: !!u.isPremium,
  };
}

export function mapClusterListItem(c: ClusterListItemDto): ProfileCollection {
  return {
    id: c.id,
    name: c.name,
    elementCount: c.numberOfElements ?? 0,
    cover: imageFromUrl(c.cover?.url ?? c.cover?.video?.thumbnailUrl ?? c.coverImageUrl),
    isPinned: !!c.isPinnedToUserProfile,
    // S4 profile 批：UserClusters / SearchUserClusters 带 isPrivate 与 subClusters（m3296 / m3094 用）
    ...(c.isPrivate != null ? { isPrivate: c.isPrivate } : null),
    ...(c.subClusters != null ? { hasSubClusters: (c.subClusters.meta?.count ?? c.subClusters.items?.length ?? 0) > 0 } : null),
  };
}

export const META = (pageSize: number, cursor: string | null) => ({ pageSize, pageCursor: cursor });

/** GetUserProfile 的 PublicProfileDetails 片段 */
export type ProfileDto = PublicUserDto & {
  bannerUrl?: string | null;
  isPremium?: boolean;
  isBlockedByUser?: boolean;
  viewerMute?: AuthorMute;
  canReceiveCredits?: boolean;
  bio?: string | null;
  websiteUrl?: string | null;
  socialLinks?: {
    instagram?: string | null;
    instagramUrl?: string | null;
    twitter?: string | null;
    twitterUrl?: string | null;
    tikTok?: string | null;
    tiktokUrl?: string | null;
    spotify?: string | null;
    wechat?: string | null;
    facebook?: string | null;
    telegram?: string | null;
    qq?: string | null;
    yuni?: string | null;
  } | null;
  statistics?: {
    numberOfElements: number;
    numberOfClusters: number;
    numberOfFollowedClusters?: number | null;
    numberOfFollowers: number;
    numberOfFollowing: number;
  } | null;
};

/** PublicProfileDetails.socialLinks → ProfileSocialLinks（null 一律当没填） */
export function mapProfileSocialLinks(links: ProfileDto['socialLinks']): ProfileDetails['socialLinks'] {
  if (!links) return undefined;
  return {
    instagram: links.instagram ?? undefined,
    instagramUrl: links.instagramUrl ?? undefined,
    twitter: links.twitter ?? undefined,
    twitterUrl: links.twitterUrl ?? undefined,
    tikTok: links.tikTok ?? undefined,
    tiktokUrl: links.tiktokUrl ?? undefined,
    spotify: links.spotify ?? undefined,
    wechat: links.wechat ?? undefined,
    facebook: links.facebook ?? undefined,
    telegram: links.telegram ?? undefined,
    qq: links.qq ?? undefined,
    yuni: links.yuni ?? undefined,
  };
}

/**
 * PublicProfileDetails → ProfileDetails（m3332 / m3316 用到的字段）。
 * followerAvatars 参考版取 useFollowers({ pageSize: 3 }) 的前 3 个（m3332 → m3316），这里留空，由页面补
 */
export function mapProfileDetails(user: ProfileDto, viewerId: string | null | undefined): ProfileDetails {
  return {
    id: user.id,
    name: user.name ?? user.fullName ?? user.username,
    username: user.username,
    avatar: imageFromUrl(user.avatarUrl),
    banner: imageFromUrl(user.bannerUrl),
    isVerified: !!user.verifiedProfile,
    isPremium: !!user.isPremium,
    // m3332：isBlockedByCurrentUser = !isMyProfile && isBlockedByUser
    isBlocked: user.id !== viewerId && !!user.isBlockedByUser,
    mute: user.viewerMute ?? 'NONE',
    canReceiveCredits: user.canReceiveCredits === true,
    followerCount: user.statistics?.numberOfFollowers ?? 0,
    followingCount: user.statistics?.numberOfFollowing ?? 0,
    followerAvatars: [],
    elementCount: user.statistics?.numberOfElements ?? 0,
    collectionCount: user.statistics?.numberOfClusters ?? 0,
    followedClusterCount: user.statistics?.numberOfFollowedClusters ?? 0,
    bio: user.bio ?? undefined,
    websiteUrl: user.websiteUrl ?? undefined,
    socialLinks: mapProfileSocialLinks(user.socialLinks),
    isFollowed: !!user.isFollowed,
  };
}
