/**
 * 主页 / 合集 / 活动 / 账户设置 的 API 实现。
 */
import type { ProfileFeedLayout } from '../models/timeline';
import type { AccountDetails, AccountDetailsInput, EditableProfile, SaveProfileResult, SaveResult, UpdatePasswordInput } from '../models/account';
import type { ClusterDetails, ClusterEditInput } from '../models/cluster';
import type { HomeChannels } from '../models/homeChannels';
import { DEFAULT_CONTENT_FILTERING, fromApiLevel, toApiLevel, type ContentFilteringSettings } from '../models/contentFiltering';
import type { FeedElement, Page } from '../models/feed';
import { attributionInput, type InteractionContext } from '../models/interactions';
import type { ProfileCollection, ProfileConnection, ProfileDetails, ProfileSearchFilters } from '../models/profile';
import type { AccountRepository } from '../repositories/AccountRepository';
import type { ClusterRepository, ReorderMove } from '../repositories/ClusterRepository';
import type { ProfileRepository } from '../repositories/ProfileRepository';
import { ApiError, gql } from './graphqlClient';
import { toApiError } from './apiError';
import { COUNTRIES } from '../countries';
import { normalizeDob } from '@quirk/core/dob';
import {
  BlockOtherUserDocument,
  ChangePasswordDocument,
  ClusterDetailsDocument,
  CreateClusterDocument,
  DeleteClustersDocument,
  DetachClusterFromParentDocument,
  EditClusterDocument,
  EditElementsConnectionsToClustersDocument,
  EditProfilePhotoDocument,
  EditUsernameDocument,
  FollowClusterDocument,
  FollowUserDocument,
  GetBlockedUsersDocument,
  GetClusterElementsUserDocument,
  GetFollowersDocument,
  GetFollowingDocument,
  GetMyProfileDocument,
  GetUserProfileDocument,
  HomeChannelsDocument,
  MoveSubclustersDocument,
  PinClusterToProfileDocument,
  ProfileSearchClustersDocument,
  ReorderClusterElementDocument,
  ReportUserDocument,
  SearchClusterElementsDocument,
  SearchProfileElementTilesDocument,
  SetHomeChannelsDocument,
  SimilarElementsForClusterDocument,
  UnblockOtherUserDocument,
  UnfollowClusterDocument,
  UnfollowUserDocument,
  UnpinClusterFromProfileDocument,
  UpdateContentFilteringSettingsDocument,
  UpdateProfileDocument,
  UserClustersDocument,
  UserPublicElementsDocument,
} from './documents';
import { trackBlocked, trackFollowing } from '../state/relationships';
import { mutateOnce } from '../urql/mutation';
import { uploadImage } from './upload';
import { connectElementsToProfile, disconnectElementsFromProfile, reorderProfileElement } from '../urql/profileElementsMutations';
import {
  type ClusterListItemDto,
  type ElementTileDto,
  type ListMetadataDto,
  type PublicUserDto,
  mapClusterListItem,
  mapConnection,
  mapElementTile,
  META,
  requireUserId,
  requireViewerId,
  toPage,
  mapClusterDetails,
  type ClusterDetailsDto,
  mapProfileDetails,
  type ProfileDto,
} from './mappers';

const PAGE_SIZE = 30;

/**
 * 整表列表方法（getCollections / getFollowers / getFollowing，DATA_MODEL_MAPPING M-9）只取第一页。
 * BACKEND_INTEGRATION_PLAN A-8 用户选方案 ①（2026-11-18）：不改仓储签名、页面不动，超过这一页的暂时看不到；
 * 真实数据量出来后再决定要不要改成分页（方案 ②）
 */
const LIST_FIRST_PAGE_SIZE = 100;

export class ApiProfileRepository implements ProfileRepository {
  async getProfile(userId: string | null): Promise<ProfileDetails> {
    const viewer = requireViewerId();
    const { user } = await gql<{ user: ProfileDto }>(GetUserProfileDocument, { userId: userId ?? viewer, currentUserId: viewer });
    return mapProfileDetails(user, viewer);
  }

  /** pageSize：画布用 120（m2763 loadUserCanvasElements：CANVAS_PAGE_SIZE），其余用默认 */
  async getElements(userId: string | null, cursor: string | null, pageSize: number = PAGE_SIZE): Promise<Page<FeedElement>> {
    const viewerId = requireViewerId();
    const data = await gql<{ userPublicElements: { items: ElementTileDto[]; meta: ListMetadataDto } }>(UserPublicElementsDocument, {
      userId: userId ?? viewerId,
      viewerId,
      meta: META(pageSize, cursor),
    });
    return toPage(data.userPublicElements, mapElementTile);
  }

  async searchElements(userId: string | null, query: string, filters?: ProfileSearchFilters): Promise<Page<FeedElement>> {
    const viewerId = requireViewerId();
    // 排序映射 ElementOrder（m1362：RELEVANT / LATEST / OLDEST / POPULAR），对应关系待确认；
    // contentType（ElementContentTypeFilter）枚举值未取证，先不传
    const ORDER = { relevance: 'RELEVANT', newest: 'LATEST', oldest: 'OLDEST', mostPopular: 'POPULAR' } as const;
    const data = await gql<{ searchElements: { results: { element: ElementTileDto }[]; meta: ListMetadataDto } }>(SearchProfileElementTilesDocument, {
      searchTerm: query,
      userId: userId ?? viewerId,
      viewerId,
      meta: META(PAGE_SIZE, null),
      order: filters ? ORDER[filters.sortBy] : null,
    });
    return { items: data.searchElements.results.map((r) => mapElementTile(r.element)), nextCursor: data.searchElements.meta?.nextPageCursor ?? null };
  }

  /** S4 子批 17：m3094 runProfileConnect——连上公开元素合集（m2112 取 id），经 urql */
  async saveElementsToProfile(ids: string[], attribution?: InteractionContext): Promise<void> {
    await connectElementsToProfile(ids, attribution);
  }

  /** m3305 → useReorderClusterElement（公开元素合集） */
  async reorderElements(_orderedIds: string[], move: ReorderMove): Promise<void> {
    await reorderProfileElement(move);
  }

  /** m2194 t6：断开公开元素合集（id network-only 取） */
  async removeElementsFromProfile(ids: string[]): Promise<void> {
    await disconnectElementsFromProfile(ids);
  }

  async searchCollections(userId: string | null, query: string): Promise<ProfileCollection[]> {
    const viewer = requireViewerId();
    const owner = userId ?? viewer;
    const data = await gql<{ clusters: { items: ClusterListItemDto[] } }>(ProfileSearchClustersDocument, {
      ownerId: owner,
      pinStatusUserId: owner,
      includePinnedState: owner === viewer,
      currentUserId: viewer,
      searchTerm: query,
      meta: { pageSize: PAGE_SIZE },
    });
    return data.clusters.items.map(mapClusterListItem);
  }

  async getCollections(userId: string | null): Promise<ProfileCollection[]> {
    const viewer = requireViewerId();
    const owner = userId ?? viewer;
    const data = await gql<{ userClusters: { items: ClusterListItemDto[] } }>(UserClustersDocument, {
      userId: owner,
      pinStatusUserId: owner,
      includePinnedState: true,
      followerId: viewer,
      meta: { pageSize: LIST_FIRST_PAGE_SIZE },
    });
    return data.userClusters.items.map(mapClusterListItem);
  }

  async setFollowing(userId: string, follow: boolean): Promise<void> {
    // S4 子批 15：经 urql（m1721 userFollow.create / delete 的 optimistic + m1733 updateUserProfileFollowState）
    const input = { followerId: requireUserId(), followeeId: userId };
    await trackFollowing(userId, follow, () => mutateOnce(follow ? FollowUserDocument : UnfollowUserDocument, { input }));
  }

  async getFollowers(userId: string | null, query: string): Promise<ProfileConnection[]> {
    const viewer = requireViewerId();
    const data = await gql<{ userFollows: { items: { follower: PublicUserDto }[] } }>(GetFollowersDocument, {
      followeeId: userId ?? viewer,
      userId: viewer,
      followerSearchTerm: query || null,
      meta: { pageSize: LIST_FIRST_PAGE_SIZE },
    });
    return data.userFollows.items.map((i) => mapConnection(i.follower));
  }

  async getFollowing(userId: string | null, query: string): Promise<ProfileConnection[]> {
    const viewer = requireViewerId();
    const data = await gql<{ userFollows: { items: { followee: PublicUserDto }[] } }>(GetFollowingDocument, {
      followerId: userId ?? viewer,
      userId: viewer,
      followeeSearchTerm: query || null,
      meta: { pageSize: LIST_FIRST_PAGE_SIZE },
    });
    return data.userFollows.items.map((i) => mapConnection(i.followee));
  }

  async getMyFollowingPage(cursor: string | null, pageSize: number): Promise<Page<ProfileConnection>> {
    const viewer = requireUserId();
    const data = await gql<{ userFollows: { items: { followee: PublicUserDto }[]; meta: ListMetadataDto } }>(GetFollowingDocument, {
      followerId: viewer,
      userId: viewer,
      followeeSearchTerm: null,
      meta: META(pageSize, cursor),
    });
    return toPage(data.userFollows, (i) => mapConnection(i.followee));
  }

  /**
   * m2308：先把裁好的图传 S3（GetSignedUrl），再 EditProfilePhoto({ userId, avatarUrl })。
   * 本版（P5）：经自有后端上传（purpose AVATAR），EditProfilePhoto 带 uploadId（自有 SDL）
   */
  async updateAvatar(imageUri: string): Promise<void> {
    const uploadId = await uploadImage(imageUri, 'AVATAR');
    await mutateOnce(EditProfilePhotoDocument, { input: { userId: requireUserId(), uploadId } });
  }

  async setBlocked(userId: string, blocked: boolean): Promise<void> {
    const me = requireUserId();
    // S4 子批 15：经 urql（m1721 user.blockOtherUser / unblockOtherUser 的 optimistic + m1733 updateUserProfileBlockedState）
    await trackBlocked(userId, blocked, () =>
      mutateOnce(blocked ? BlockOtherUserDocument : UnblockOtherUserDocument, {
        input: blocked ? { userId: me, userToBlockId: userId } : { userId: me, userToUnblockId: userId },
      }),
    );
  }

  async getBlocked(): Promise<ProfileConnection[]> {
    const data = await gql<{ blockedUsers: { items: PublicUserDto[] } }>(GetBlockedUsersDocument, { userId: requireUserId() });
    return data.blockedUsers.items.map(mapConnection);
  }

  async reportUser(userId: string): Promise<void> {
    // m3336：ReportUser({ input: { id } })
    await gql(ReportUserDocument, { input: { id: userId } });
  }
}

export class ApiClusterRepository implements ClusterRepository {
  async getCluster(clusterId: string): Promise<ClusterDetails> {
    const me = requireViewerId();
    const { cluster } = await gql<{ cluster: ClusterDetailsDto }>(ClusterDetailsDocument, { id: clusterId, userId: me });
    // 待确认：ClusterDetails 不带 isPinnedToUserProfile，参考版置顶状态从 UserClusters 列表（selectedCluster）取，见 features/cluster/useCluster
    return mapClusterDetails(cluster, me);
  }

  async setFollowing(clusterId: string, follow: boolean): Promise<void> {
    // m3278 t4：{ input: { clusterId, userId } }；S4 起写操作经 urql（fastCacheExchange）
    await mutateOnce(follow ? FollowClusterDocument : UnfollowClusterDocument, { input: { clusterId, userId: requireUserId() } });
  }

  /** pageSize：画布用 120（m2763 ClusterCanvasEntry：clusterConnections pageSize 120），其余用默认 */
  async getElements(clusterId: string, cursor: string | null, pageSize: number = PAGE_SIZE): Promise<Page<FeedElement>> {
    const data = await gql<{ elements: { items: { element: ElementTileDto }[]; meta: ListMetadataDto } }>(GetClusterElementsUserDocument, {
      clusterId,
      viewerId: requireViewerId(),
      meta: META(pageSize, cursor),
    });
    return toPage(data.elements, (i) => mapElementTile(i.element));
  }

  /** m3272：SimilarElementsForCluster({ clusterId, viewerId })，requestPolicy cache-and-network；参考版不翻页（hasNextPage 恒 false） */
  async getSimilarElements(clusterId: string): Promise<FeedElement[]> {
    const data = await gql<{ clusterRecommendations: { elementsV2: { items: ElementTileDto[] } } }>(SimilarElementsForClusterDocument, {
      clusterId,
      viewerId: requireViewerId(),
    });
    return data.clusterRecommendations.elementsV2.items.map(mapElementTile);
  }

  /**
   * m3260 ReorderClusterElement({ input: { clusterId, elementId, insertAfterElementId } })：
   * 调用方 m3255 / m3305 每拖一次只发被拖的那个（m3258 createReorderCommit）；挪到最前 insertAfterElementId 传 null（m3259 getInsertAfterItemId）
   */
  async reorderElements(clusterId: string, _orderedIds: string[], move: ReorderMove): Promise<void> {
    await mutateOnce(ReorderClusterElementDocument, { input: { clusterId, ...move } });
  }

  async removeElements(clusterId: string, ids: string[]): Promise<void> {
    await mutateOnce(EditElementsConnectionsToClustersDocument, {
      input: { userId: requireUserId(), elementIds: ids, clusterIdsToConnect: [], clusterIdsToDisconnect: [clusterId], userInteractionSource: 'UNSPECIFIED' },
    });
  }

  async moveElements(fromClusterId: string, toClusterId: string, ids: string[]): Promise<void> {
    await mutateOnce(EditElementsConnectionsToClustersDocument, {
      input: {
        userId: requireUserId(),
        elementIds: ids,
        clusterIdsToConnect: [toClusterId],
        clusterIdsToDisconnect: [fromClusterId],
        userInteractionSource: 'UNSPECIFIED',
      },
    });
  }

  async connectElements(clusterId: string, ids: string[], attribution?: InteractionContext): Promise<void> {
    // m3455 给 m2643 传 UserInteractionSource.ForYou（枚举值见 work/data/constants.json）；2026-11-25 起按调用方的页面归因，另带批次 / 种子（本版加的）
    await mutateOnce(EditElementsConnectionsToClustersDocument, {
      input: {
        userId: requireUserId(),
        elementIds: ids,
        clusterIdsToConnect: [clusterId],
        clusterIdsToDisconnect: [],
        ...attributionInput(attribution),
      },
    });
  }

  async updateCluster(clusterId: string, input: ClusterEditInput): Promise<void> {
    await mutateOnce(EditClusterDocument, { input: { id: clusterId, ...input } });
  }

  async setPinned(clusterId: string, pinned: boolean): Promise<void> {
    await mutateOnce(pinned ? PinClusterToProfileDocument : UnpinClusterFromProfileDocument, { input: { clusterId, userId: requireUserId() } });
  }

  async deleteCluster(clusterId: string): Promise<void> {
    await mutateOnce(DeleteClustersDocument, { input: { clusterIds: [clusterId], userId: requireUserId() } });
  }

  async createCluster(input: { name: string; isPrivate: boolean; parentClusterId?: string | null }): Promise<string> {
    const data = await mutateOnce<{ cluster: { create: { id: string } } }>(CreateClusterDocument, {
      input: {
        name: input.name,
        isPrivate: input.isPrivate,
        userId: requireUserId(),
        parentClusterId: input.parentClusterId ?? null,
      },
    });
    return data.cluster.create.id;
  }

  /** m3094 useMoveSheetSubclusters 用的 MoveSubclusters 查询。注意：mapClusterListItem 还没映射 hasSubClusters，API 源下面板不会触发这里（待接） */
  async getSubclusters(clusterId: string): Promise<ProfileCollection[]> {
    const data = await gql<{ cluster: { subClusters: { items: ClusterListItemDto[] } } }>(MoveSubclustersDocument, {
      clusterId,
    });
    return data.cluster.subClusters.items.map(mapClusterListItem);
  }

  async setCover(clusterId: string, imageUri: string): Promise<void> {
    // m2308 cluster-cover：本地裁剪图要先上传。远程 URL（合集里元素的图）直接写；本地图经自有后端上传（P5，coverUploadId）
    if (/^https?:/.test(imageUri)) {
      await mutateOnce(EditClusterDocument, { input: { id: clusterId, coverImageUrl: imageUri } });
      return;
    }
    const uploadId = await uploadImage(imageUri, 'COVER');
    await mutateOnce(EditClusterDocument, { input: { id: clusterId, coverUploadId: uploadId } });
  }

  async searchElements(clusterId: string, query: string): Promise<Page<FeedElement>> {
    const data = await gql<{ searchElements: { results: { element: ElementTileDto }[]; meta: ListMetadataDto } }>(SearchClusterElementsDocument, {
      clusterId,
      searchTerm: query,
      viewerId: requireViewerId(),
      meta: META(PAGE_SIZE, null),
    });
    return { items: data.searchElements.results.map((r) => mapElementTile(r.element)), nextCursor: data.searchElements.meta?.nextPageCursor ?? null };
  }

  /** m3085 内联 mutation（documents/referenceInline 的 DetachClusterFromParentDocument） */
  async detachFromParent(clusterId: string): Promise<void> {
    const data = await mutateOnce<{ cluster: { detachFromParent: { success: boolean } } }>(DetachClusterFromParentDocument, {
      input: { clusterId, userId: requireUserId() },
    });
    if (!data.cluster.detachFromParent.success) throw new ApiError('detachFromParent failed', 'graphql');
  }
}
export type MeDto = PublicUserDto & {
  /** 本版用户名注册的账号没有邮箱 */
  email: string | null;
  createdAt?: string | null;
  phoneNumber?: string | null;
  birthday?: string | null;
  countryCode?: string | null;
  bio?: string | null;
  websiteUrl?: string | null;
  socialLinks?: {
    instagram?: string | null;
    twitter?: string | null;
    tikTok?: string | null;
    spotify?: string | null;
    wechat?: string | null;
    facebook?: string | null;
    telegram?: string | null;
    qq?: string | null;
    yuni?: string | null;
  } | null;
  contentFilteringSettings?: { explicit?: string; suggestive?: string; aiGenerated?: string } | null;
  statistics?: {
    numberOfElements: number;
    numberOfClusters: number;
    numberOfFollowedClusters?: number | null;
    numberOfFollowers: number;
    numberOfFollowing: number;
  } | null;
};

export type MeData = { me: MeDto };

const getMe = () => gql<MeData>(GetMyProfileDocument).then((d) => d.me);

/** 下面这组是账户仓库的映射 / input 构造（S7-3d） */
export function mapContentFiltering(me: MeDto): ContentFilteringSettings {
  const c = me.contentFilteringSettings;
  if (!c) return DEFAULT_CONTENT_FILTERING;
  return { explicit: fromApiLevel(c.explicit), suggestive: fromApiLevel(c.suggestive), aiGenerated: fromApiLevel(c.aiGenerated) };
}

/** m2959：UpdateContentFilteringSettings({ input: { userId, settings } }) */
export function contentFilteringVariables(userId: string, settings: ContentFilteringSettings) {
  return {
    input: {
      userId,
      settings: { explicit: toApiLevel(settings.explicit), suggestive: toApiLevel(settings.suggestive), aiGenerated: toApiLevel(settings.aiGenerated) },
    },
  };
}

export function mapAccountDetails(me: MeDto): AccountDetails {
  return { email: me.email, phoneNumber: me.phoneNumber ?? null, birthday: me.birthday ?? null, countryCode: me.countryCode ?? null };
}

/** m2882 normalizeCountryCode：trim + 大写，不在国家表里返回 undefined */
function normalizeCountryCode(value: string | null | undefined): string | undefined {
  const code = (value ?? '').trim().toUpperCase();
  if (!code) return undefined;
  return COUNTRIES.some((c) => c.code === code) ? code : undefined;
}

/**
 * m2882 useAccountDetails 保存：UpdateProfile({ input })，input 为
 * { userId, email: email.trim(), birthday: normalizeDob(dob) ?? me.birthday, countryCode: normalizeCountryCode(country) ?? me.countryCode,
 *   fullName / bio / websiteUrl（me 上的值，假值给 undefined），socialLinks（有一项非空才带；wechat / facebook / telegram / qq / yuni 是本版自有） }
 */
export function accountDetailsVariables(me: MeDto, input: AccountDetailsInput) {
  const links = me.socialLinks;
  const socialLinks = {
    instagram: links?.instagram || undefined,
    twitter: links?.twitter || undefined,
    tikTok: links?.tikTok || undefined,
    spotify: links?.spotify || undefined,
    wechat: links?.wechat || undefined,
    facebook: links?.facebook || undefined,
    telegram: links?.telegram || undefined,
    qq: links?.qq || undefined,
    yuni: links?.yuni || undefined,
  };
  return {
    input: {
      userId: me.id,
      email: input.email?.trim() ?? undefined,
      birthday: normalizeDob(input.birthday) ?? me.birthday ?? undefined,
      countryCode: normalizeCountryCode(input.countryCode) ?? me.countryCode ?? undefined,
      fullName: me.fullName || undefined,
      bio: me.bio || undefined,
      websiteUrl: me.websiteUrl || undefined,
      ...(Object.values(socialLinks).some(Boolean) ? { socialLinks } : null),
    },
  };
}

export function mapEditableProfile(me: MeDto): EditableProfile {
  return {
    username: me.username,
    fullName: me.fullName ?? me.name ?? '',
    bio: me.bio ?? '',
    websiteUrl: me.websiteUrl ?? '',
    socialLinks: {
      instagram: me.socialLinks?.instagram ?? '',
      twitter: me.socialLinks?.twitter ?? '',
      tikTok: me.socialLinks?.tikTok ?? '',
      spotify: me.socialLinks?.spotify ?? '',
      wechat: me.socialLinks?.wechat ?? '',
      facebook: me.socialLinks?.facebook ?? '',
      telegram: me.socialLinks?.telegram ?? '',
      qq: me.socialLinks?.qq ?? '',
      yuni: me.socialLinks?.yuni ?? '',
    },
  };
}

export class ApiAccountRepository implements AccountRepository {
  async getContentFiltering(): Promise<ContentFilteringSettings> {
    return mapContentFiltering(await getMe());
  }

  async updateContentFiltering(settings: ContentFilteringSettings): Promise<void> {
    await gql(UpdateContentFilteringSettingsDocument, contentFilteringVariables(requireUserId(), settings));
  }

  /** 本版 2026-11-29：频道目录 + 我的频道（服务端是真相，本机 MMKV 只当缓存） */
  async getHomeChannels(): Promise<HomeChannels> {
    const data = await gql<{
      homeChannels?: {
        catalog?: { key: string; fixed: boolean }[] | null;
        mine?: string[] | null;
        feedLayout?: 'MASONRY' | 'TIMELINE' | null;
        profileLayout?: Uppercase<ProfileFeedLayout> | null;
      } | null;
    }>(HomeChannelsDocument, {});
    const h = data.homeChannels;
    // mine 为 null = 这个账号还没设过（调用方据此把本机那份推上去），别拿空数组顶替
    return {
      catalog: (h?.catalog ?? []).map((c) => ({ key: c.key, fixed: c.fixed })),
      mine: h?.mine ?? null,
      feedLayout: h?.feedLayout === 'TIMELINE' ? 'timeline' : h?.feedLayout === 'MASONRY' ? 'masonry' : null,
      profileLayout: (h?.profileLayout?.toLowerCase() as ProfileFeedLayout | undefined) ?? null,
    };
  }

  async setHomeChannels(channels: string[]): Promise<string[]> {
    const data = await gql<{ user?: { setHomeChannels?: { channels?: string[] | null } | null } | null }>(SetHomeChannelsDocument, {
      input: { userId: requireUserId(), channels },
    });
    return data.user?.setHomeChannels?.channels ?? channels;
  }

  async getAccountDetails(): Promise<AccountDetails> {
    return mapAccountDetails(await getMe());
  }

  async saveAccountDetails(input: AccountDetailsInput): Promise<SaveResult> {
    const me = await getMe();
    try {
      await mutateOnce(UpdateProfileDocument, accountDetailsVariables(me, input));
      return { didSave: true };
    } catch (e) {
      // m2882：失败时 error 取 graphQLErrors[0].message
      return { didSave: false, error: toApiError(e).graphQLErrors[0]?.message ?? null };
    }
  }

  async updatePassword(input: UpdatePasswordInput): Promise<SaveResult> {
    try {
      await gql(ChangePasswordDocument, { input: { userId: requireUserId(), password: input.password, newPassword: input.newPassword } });
      return { didSave: true };
    } catch (e) {
      return { didSave: false, error: e instanceof ApiError ? e.message : null };
    }
  }

  async getEditableProfile(): Promise<EditableProfile> {
    return mapEditableProfile(await getMe());
  }

  async saveProfile(input: EditableProfile): Promise<SaveProfileResult> {
    const me = await getMe();
    // m2965 saveProfile：用户名变了先 EditUsername，失败单独报；再 UpdateProfile
    if (input.username !== me.username) {
      try {
        // S4 子批 18：经 urql（m1733 updateUsername / updateUserProfileDetails 改缓存里的资料）
        await mutateOnce(EditUsernameDocument, { input: { userId: me.id, username: input.username } });
      } catch (e) {
        return { success: false, reason: 'username_update_failed', errorMessage: e instanceof Error ? e.message : null };
      }
    }
    try {
      await mutateOnce(UpdateProfileDocument, {
        input: {
          userId: me.id,
          email: me.email,
          fullName: input.fullName,
          bio: input.bio,
          websiteUrl: input.websiteUrl,
          socialLinks: input.socialLinks,
        },
      });
      return { success: true };
    } catch {
      return { success: false };
    }
  }
}
