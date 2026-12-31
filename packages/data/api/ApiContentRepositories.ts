/**
 * Feed / Explore / 元素 / 引导内容 / 订阅 / 远程开关 的 API 实现。
 */
import type { LandingProfile } from '../state/landingProfile';
import type { ProfileConnection } from '../models/profile';
import type { ProStatus } from '../models/pro';
import type { ElementConnectionCluster, ElementConnectionPage, ElementDetails } from '../models/element';
import type { ExploreCategory, FeaturedCollection } from '../models/explore';
import { FEATURED_TAB_KEY } from '../models/explore';
import type { CreateTarget, FeedElement, ForYouReadyResult, NewElementInput, Page, UserSummary } from '../models/feed';
import { BOOLEAN_FLAG_DEFAULTS, FOR_YOU_RETURN_REFRESH_SECONDS_DEFAULT } from '../models/flags';
import type { ElementRepository } from '../repositories/ElementRepository';
import type { ExploreRepository } from '../repositories/ExploreRepository';
import type { FeatureFlagRepository } from '../repositories/FeatureFlagRepository';
import type { FeedRepository } from '../repositories/FeedRepository';
import type { PremiumRepository } from '../repositories/PremiumRepository';
import { ApiError, gql, notSupported } from './graphqlClient';
import { mutateOnce } from '../urql/mutation';
import {
  AcknowledgeForYouViewedDocument,
  ActivityUnreadStateDocument,
  CategoriesDocument,
  CategoryElementsDocument,
  CreateElementFromImageDocument,
  CreateElementFromUrlDocument,
  CreateElementsFromImagesDocument,
  DeleteElementsDocument,
  DislikeElementDocument,
  UndoDislikeElementDocument,
  ElementGroupMembersDocument,
  FeaturedElementsDocument,
  ForYouDetailedDocument,
  GetAppConfigDocument,
  GetCategorySpotlightsDocument,
  GetFeaturedSpotlightsDocument,
  GetForYouUserConfigurationDocument,
  GetMyProfileDocument,
  GetProStatusDocument,
  RecordElementEventDocument,
  RecordImpressionsDocument,
  ReportManyElementDocument,
  SetElementSourceUrlDocument,
  SimilarElementsDocument,
  ViewElementDocument,
} from './documents';
import {
  type ElementTileDto,
  type ForYouDetailedData,
  type ListMetadataDto,
  type PublicUserDto,
  mapElementTile,
  mapForYouPage,
  mapUserSummary,
  META,
  requireUserId,
  requireViewerId,
  toPage,
  mapSpotlightToFeaturedCollection,
  type SpotlightDto,
} from './mappers';
import { fetchElementDetails } from './elementDetails';
import { applyElementGroup, type ElementGroupMembersData } from './elementGroup';
import type { ElementEventInput, ImpressionInput } from '../models/interactions';
import { mapAppConfig, type GetAppConfigData } from './appConfig';
import { getStorage } from '@quirk/core/storage';
import { useAppConfigStore, type AppConfigSnapshot } from '../state/appConfigStore';
import { uploadImage } from './upload';

const PAGE_SIZE = 20;

/** feed 仓库用的变量 / 映射（S7-3d） */
export type ActivityUnreadData = { activityFeed: { items: { isRead: boolean }[] } };
export type MeSummaryData = { me: PublicUserDto };
export type LandingProfileData = { me: { createdAt?: string | null; statistics?: { numberOfElements?: number | null } | null } };

export function activityUnreadVariables(ownerId: string) {
  return { filters: { ownerId }, meta: { pageSize: 1 } };
}

export function mapActivityUnread(data: ActivityUnreadData): boolean {
  return data.activityFeed.items.some((i) => !i.isRead);
}

export function mapMeSummary(data: MeSummaryData): UserSummary {
  return { ...mapUserSummary(data.me), hasVerifiedProfile: data.me.verifiedProfile != null };
}

/** 待确认：statistics 缺失时 m2211 回落到一个闭包值（静态分析未读出），这里按 0 处理 */
export function mapLandingProfile(data: LandingProfileData): LandingProfile {
  return { numberOfElements: data.me.statistics?.numberOfElements ?? 0, userCreatedAt: data.me.createdAt ?? null };
}

/**
 * 待联调（KI-04）：m2760 拉配置后按 healthReport / selectedTopicCount 判断 needsDefaultTopicSelection、
 * needsFeedConfiguration，需要时回调 repairing、选默认热门话题（ForYouDefaultTopics → SelectTopics）、
 * ConfigureUserForYouFeed 后重拉。分支细节没逐条逆完，这里只做「拉配置成功 = ready、失败 = config_fetch_failed」，
 * 不臆造修复步骤。
 */
export async function checkForYouFeedReady(
  query: (document: string, variables: Record<string, unknown>) => Promise<unknown>,
  userId: string,
): Promise<ForYouReadyResult> {
  try {
    await query(GetForYouUserConfigurationDocument, { userId, lastViewedElementId: null });
    return { status: 'ready', repaired: false };
  } catch {
    return { status: 'failed', reason: 'config_fetch_failed' };
  }
}

export class ApiFeedRepository implements FeedRepository {
  async getForYouFeed(cursor: string | null, pageSize = PAGE_SIZE): Promise<Page<FeedElement>> {
    const data = await gql<ForYouDetailedData>(ForYouDetailedDocument, {
      userId: requireViewerId(),
      meta: META(pageSize, cursor),
    });
    return mapForYouPage(data);
  }

  /** 参考版 AcknowledgeForYouViewed（useAcknowledgeForYouViewedOnDeparture：离开 For You 时） */
  async acknowledgeForYouViewed(elementId: string): Promise<void> {
    await gql(AcknowledgeForYouViewedDocument, { elementId });
  }

  async getActivityUnread(): Promise<boolean> {
    return mapActivityUnread(await gql<ActivityUnreadData>(ActivityUnreadStateDocument, activityUnreadVariables(requireUserId())));
  }

  async getMe(): Promise<UserSummary> {
    return mapMeSummary(await gql<MeSummaryData>(GetMyProfileDocument));
  }

  async getMyLandingProfile(): Promise<LandingProfile> {
    return mapLandingProfile(await gql<LandingProfileData>(GetMyProfileDocument));
  }
}

export class ApiExploreRepository implements ExploreRepository {
  async getCategories(): Promise<ExploreCategory[]> {
    const data = await gql<{ categories: { items: { id: string; name: string; slug: string }[] } }>(CategoriesDocument, {
      meta: { pageSize: 50 },
    });
    return [
      { key: FEATURED_TAB_KEY, labelKey: 'explore.featured', name: 'Featured' },
      // labelKey 用参考版 explore.* 翻译（slug 与 key 的对应关系待确认，不匹配时页面回退显示 name）
      ...data.categories.items.map((c) => ({ key: c.id, name: c.name })),
    ];
  }

  async getFeaturedCollections(tabKey: string): Promise<FeaturedCollection[]> {
    const meta = { pageSize: 10 };
    const items: SpotlightDto[] =
      tabKey === FEATURED_TAB_KEY
        ? (await gql<{ explore: { featuredSpotlights: { items: SpotlightDto[] } } }>(GetFeaturedSpotlightsDocument, { meta })).explore.featuredSpotlights.items
        : // 原 Document 的字段是 spotlightsByCategory（S4 迁 Explore 时改正，之前读的 categorySpotlights 不存在）
          (
            await gql<{ explore: { spotlightsByCategory: { items: SpotlightDto[] } } }>(GetCategorySpotlightsDocument, {
              categoryId: tabKey,
              meta,
            })
          ).explore.spotlightsByCategory.items;
    return items.map(mapSpotlightToFeaturedCollection).filter((c): c is FeaturedCollection => c != null);
  }

  async getElements(tabKey: string, cursor: string | null): Promise<Page<FeedElement>> {
    const meta = META(PAGE_SIZE, cursor);
    if (tabKey === FEATURED_TAB_KEY) {
      const data = await gql<{ featuredElements: { items: ElementTileDto[]; meta: ListMetadataDto } }>(FeaturedElementsDocument, { meta });
      return toPage(data.featuredElements, mapElementTile);
    }
    const data = await gql<{ categoryElements: { items: ElementTileDto[]; meta: ListMetadataDto } }>(CategoryElementsDocument, {
      categoryId: tabKey,
      meta,
    });
    return toPage(data.categoryElements, mapElementTile);
  }
}

export class ApiElementRepository implements ElementRepository {
  /** S7：ElementDetailsById + ElementSavedState + ElementVerifiedProfileAttribution，映射见 api/elementDetails */
  async getElement(elementId: string): Promise<ElementDetails> {
    // 组（2026-11-25）：和详情并发取；取不到（老后端 / 出错）就按单张显示
    const [details, group] = await Promise.all([
      fetchElementDetails(gql, elementId, requireViewerId()),
      gql<ElementGroupMembersData>(ElementGroupMembersDocument, { id: elementId }).catch(() => null),
    ]);
    return applyElementGroup(details, group);
  }

  async getRelated(elementId: string, cursor: string | null, pageSize: number = PAGE_SIZE): Promise<Page<FeedElement>> {
    const data = await gql<{ similarElementsV2: { items: ElementTileDto[]; meta: ListMetadataDto } }>(SimilarElementsDocument, {
      elementIds: [elementId],
      meta: META(pageSize, cursor),
      viewerId: requireViewerId(),
    });
    return toPage(data.similarElementsV2, mapElementTile);
  }

  /** m2111：DeleteElements({ userId, elementIds })，success 为假当失败；经 urql 发（S4 / F4：触发 fastCacheConfig 的缓存更新） */
  async deleteElement(elementId: string): Promise<void> {
    await this.deleteElements([elementId]);
  }

  /** 主页「帖子」页多选删除（2026-12-03）：同一个 mutation，一次带多个 id */
  async deleteElements(elementIds: string[]): Promise<void> {
    if (elementIds.length === 0) return;
    const data = await mutateOnce<{ element: { deleteElements: { success: boolean } } }>(DeleteElementsDocument, {
      userId: requireUserId(),
      elementIds,
    });
    if (!data.element.deleteElements.success) throw new ApiError('deleteElements failed', 'graphql');
  }

  /**
   * A-9：原 DislikeElement({ input })。input 的字段参考版没逆出来，按同类 mutation 的惯例给 { elementId, userId }（待确认）；
   * success 不为真当失败
   */
  async dislike(elementId: string): Promise<void> {
    const data = await gql<{ element: { dislike: { success: boolean } } }>(DislikeElementDocument, {
      input: { elementId, userId: requireUserId() },
    });
    if (!data.element.dislike.success) throw new ApiError('dislike failed', 'graphql');
  }

  /** 撤销不感兴趣（本版 2026-12-21，时间线收起条） */
  async undoDislike(elementId: string): Promise<void> {
    const data = await gql<{ element: { undoDislike: { success: boolean } } }>(UndoDislikeElementDocument, {
      input: { elementId, userId: requireUserId() },
    });
    if (!data.element.undoDislike.success) throw new ApiError('undoDislike failed', 'graphql');
  }

  /** m3083：SetElementSourceUrl({ input: { elementId, url } }) */
  async setSourceUrl(elementId: string, url: string): Promise<void> {
    const data = await gql<{ element: { setSourceUrl: { success: boolean } } }>(SetElementSourceUrlDocument, {
      input: { elementId, url },
    });
    if (!data.element.setSourceUrl.success) throw new ApiError('setSourceUrl failed', 'graphql');
  }

  async getConnectionProfiles(_elementId: string, _cursor: string | null): Promise<ElementConnectionPage<ProfileConnection>> {
    // m2661 走 ElementConnectionProfiles（游标分页）；字段映射未做（KI-47 余留，API 项）
    throw new ApiError('元素连接面板：API 数据源未实现', 'not-supported');
  }

  async getConnectionClusters(_elementId: string, _cursor: string | null): Promise<ElementConnectionPage<ElementConnectionCluster>> {
    // m2661 走 ElementConnectionClusters（游标分页）；字段映射未做
    throw new ApiError('元素连接面板：API 数据源未实现', 'not-supported');
  }

  async report(elementId: string, reason: string, caption?: string): Promise<void> {
    await gql(ReportManyElementDocument, {
      input: { userId: requireUserId(), elementIds: [elementId], reason, comment: caption ?? null },
    });
  }

  async create(target: CreateTarget, inputs: NewElementInput[]): Promise<FeedElement[]> {
    const userId = requireUserId();
    const clusterId = target.type === 'cluster' ? target.clusterId : null;
    const out: FeedElement[] = [];
    // 多选上传（2026-11-25，用户定默认合成一组）：两张以上的图片建成一组（每张一个元素，元素页左右滑），
    // 网格里折叠成第一张。参考版客户端是一张一个元素（m1759 createElementForUpload），组是参考版 schema 的 ElementTile.group
    const images = inputs.filter((i) => i.kind === 'media' && !i.isVideo);
    if (images.length >= 2) {
      const uploadIds: string[] = [];
      for (const input of images) if (input.kind === 'media') uploadIds.push(await uploadImage(input.uri, 'ELEMENT'));
      const r = await gql<{ element: { createFromImages: { id: string }[] } }>(CreateElementsFromImagesDocument, {
        input: { userId, clusterId, uploadIds },
      });
      const first = images[0]!;
      const lead = r.element.createFromImages[0];
      if (lead && first.kind === 'media') {
        const aspectRatio = first.width > 0 && first.height > 0 ? first.width / first.height : 1;
        out.push({ id: lead.id, image: { uri: first.uri }, aspectRatio, mediaCount: r.element.createFromImages.length });
      }
    }
    for (const input of inputs) {
      if (images.length >= 2 && images.includes(input)) continue;
      if (input.kind === 'url') {
        // 链接卡片（2026-12-04）：预览图先传上去；传不上去（图挂了 / 太大）就只带标题，不挡发布
        let imageUploadId: string | null = null;
        if (input.preview?.imageUrl) imageUploadId = await uploadImage(input.preview.imageUrl, 'ELEMENT').catch(() => null);
        const preview = input.preview ? { title: input.preview.title, imageUploadId } : null;
        const r = await gql<{ element: { createFromUrl: { id: string } } }>(CreateElementFromUrlDocument, {
          input: { userId, sourceUrl: input.url, clusterId, post: input.post ?? null, preview },
        });
        out.push({ id: r.element.createFromUrl.id, image: { uri: '' }, aspectRatio: 1, mediaCount: 1, text: { kind: 'url', body: input.url } });
      } else if (input.isVideo) {
        // 参考版视频走 S3 后台上传 + CreateElementFromVideo；自有后端还没做视频（转码 / 截封面），P5 只做图片
        notSupported('上传视频（自有后端还没做）');
      } else {
        // 本版（P5）：不走参考版 S3，先经自有后端登记上传、PUT 原文件，再 CreateElementFromImage({ uploadId })
        const uploadId = await uploadImage(input.uri, 'ELEMENT');
        const r = await gql<{ element: { createFromImage: { id: string } } }>(CreateElementFromImageDocument, {
          input: { userId, clusterId, uploadId },
        });
        const aspectRatio = input.width > 0 && input.height > 0 ? input.width / input.height : 1;
        // 先用本地图显示，下次拉列表时换成服务端的签名 URL
        out.push({ id: r.element.createFromImage.id, image: { uri: input.uri }, aspectRatio, mediaCount: 1 });
      }
    }
    return out;
  }

  /** 推荐行为上报（服务端 recommendationSchema；docs/integration/RECOMMENDATION_PLAN.md） */
  async recordImpressions(impressions: ImpressionInput[]): Promise<void> {
    if (impressions.length === 0) return;
    await gql(RecordImpressionsDocument, { input: { impressions } });
  }

  /** 参考版 ViewElement（useTrackElementView：元素成为当前元素时） */
  async recordView(elementId: string, userInteractionSource?: string | null, slateId?: string | null, contextId?: string | null): Promise<void> {
    await gql(ViewElementDocument, { input: { userId: requireViewerId(), elementIds: [elementId], userInteractionSource, slateId, contextId } });
  }

  /** 参考版 RecordElementEvent */
  async recordEvent(input: ElementEventInput): Promise<void> {
    await gql(RecordElementEventDocument, { input: { ...input, userId: requireViewerId() } });
  }
}

/**
 * 订阅 = Pro 会员（2026-11-21）：只查 Pro 状态。购买 2026-12-24 清掉了，等新方案
 */
export class ApiPremiumRepository implements PremiumRepository {
  async getStatus(): Promise<ProStatus> {
    return (await gql<{ proStatus: ProStatus }>(GetProStatusDocument)).proStatus;
  }
}

/**
 * 参考版 OpenFeature + flagd（参考版 flag 服务）。本版（Q-11）改成自有后端的 GetAppConfig：
 * 启动时先读上次存的本地快照（MMKV），refresh 拉新值后覆盖快照。同步接口读 state/appConfigStore，没下发的键用代码默认值
 */
const APP_CONFIG_STORAGE_ID = 'quirk-app-config';
const APP_CONFIG_SNAPSHOT_KEY = 'snapshot';

export class ApiFeatureFlagRepository implements FeatureFlagRepository {
  constructor() {
    try {
      const raw = getStorage(APP_CONFIG_STORAGE_ID).getString(APP_CONFIG_SNAPSHOT_KEY);
      if (raw) useAppConfigStore.getState().apply(JSON.parse(raw) as AppConfigSnapshot);
    } catch {
      // 快照坏了当没有，等 refresh
    }
  }

  getBoolean(key: keyof typeof BOOLEAN_FLAG_DEFAULTS) {
    const v = useAppConfigStore.getState().flags[key];
    return typeof v === 'boolean' ? v : BOOLEAN_FLAG_DEFAULTS[key];
  }

  getNumber() {
    const v = useAppConfigStore.getState().flags.android_for_you_return_refresh_seconds;
    return typeof v === 'number' ? v : FOR_YOU_RETURN_REFRESH_SECONDS_DEFAULT;
  }

  async refresh(): Promise<void> {
    const snapshot = mapAppConfig(await gql<GetAppConfigData>(GetAppConfigDocument));
    useAppConfigStore.getState().apply(snapshot);
    getStorage(APP_CONFIG_STORAGE_ID).set(APP_CONFIG_SNAPSHOT_KEY, JSON.stringify(snapshot));
  }
}
