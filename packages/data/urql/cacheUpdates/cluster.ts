/**
 * 合集相关的缓存更新（m1729，逐函数照字节码重写；字段名 / 类型名常量是原模块的 _closure0_slot2 / slot3）。
 *
 * 本批（S4 子批 10b）接了：
 * - updateElementConnectionClustersOptimistically（element.editElementsConnectionsToClusters 的 m1729 部分；
 *   同一回调里的 m1732 updateProfileQueriesForElementConnections 归主页领域，随 profile 批接）
 * - updateUserClustersForCreatedCluster（cluster.create）
 * 以及它们用到的 updateCachedClusterElementsList、updateClusterEntitiesOptimistically、deriveClusterCoverFromElement、
 * updateProfileClusterStatisticsEntityCount。
 *
 * 没接：updateClusterAfterAddingElements（cluster.addElementsToCluster）——本版没有页面发 AddElementsToCluster。
 *
 * 已知与现行查询的出入（照参考版保留）：
 * - makeClusterElementsFieldKey 拼的字段键与 GetClusterElementsUser 的对不上（见 element.ts），合集元素列表那一步实际不生效；
 *   生效的是 Cluster / ClusterCard 实体上的 numberOfElements 与封面字段。
 * - userClusters / connectableClusters 的字段键按固定的分页参数拼（pageSize 40 / 50、无 filters / order），
 *   只有以同样参数发过的查询才会被更新。
 */
import { stableStringify } from '../cacheUtils';
import type { FastCacheApi } from '../fastCacheExchange';
import {
  ELEMENT_ENTITY_TYPENAMES,
  ROOT_QUERY_ENTITY_KEY,
  getEditElementsConnectionsArgs,
  isEntityRef,
  isEntityRefList,
  isStoredObject,
  isStoredRecord,
  makeClusterElementsFieldKey,
  makeDefaultEntityKey,
  readNumberField,
  readStoredObjectNumber,
  readStoredObjectString,
  readStringField,
  type EntityRef,
} from './element';
import { CLUSTER_ELEMENT_PAGE_SIZE } from '../../models/pageSizes';

/** 原 _closure0_slot2 */
const TYPENAMES = {
  cluster: 'Cluster',
  clusterCard: 'ClusterCard',
  listMetadata: 'ListMetadata',
  publicProfile: 'UserPublicProfile',
  publicProfileStatistics: 'UserPublicProfileStatistics',
  staticImage: 'StaticImage',
  user: 'User',
  userPublicProfile: 'UserPublicProfile',
  userStatistics: 'UserStatistics',
} as const;

/** 原 _closure0_slot4：userClusters 字段键的 pageSize */
const USER_CLUSTERS_PAGE_SIZE = 40;
/** 原 _closure0_slot5：connectableClusters 字段键的 pageSize */
const CONNECTABLE_CLUSTERS_PAGE_SIZE = 50;

/** m1731 normalizeId */
function normalizeId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return value != null ? String(value).trim() : '';
}

/** createdAt 倒序；null 排最后（原 updateCachedClusterElementsList 的 sort 比较函数） */
function compareByCreatedAtDesc(cache: FastCacheApi, a: EntityRef | null, b: EntityRef | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  const ca = readStringField(cache, a.__ref, 'createdAt') ?? '';
  const cb = readStringField(cache, b.__ref, 'createdAt') ?? '';
  if (ca !== cb) return ca > cb ? -1 : 1;
  return 0;
}

/**
 * 原 updateCachedClusterElementsList(cache, clusterId, elementIds, delta)：
 * delta > 0 把缓存里已有实体的元素按 createdAt 倒序并进列表、截到一页；delta < 0 从列表去掉这些元素；meta.count 跟着加减
 */
export function updateCachedClusterElementsList(cache: FastCacheApi, clusterId: string | null | undefined, elementIds: string[], delta: number) {
  if (clusterId == null || elementIds.length === 0 || delta === 0) return;
  const listRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, makeClusterElementsFieldKey(clusterId));
  if (!isEntityRef(listRef)) return;
  const items = cache.readFieldByKey(listRef.__ref, 'items');
  if (!isEntityRefList(items)) return;
  const meta = cache.readFieldByKey(listRef.__ref, 'meta');
  const pageSize = isStoredObject(meta) ? (readStoredObjectNumber(meta, 'pageSize') ?? CLUSTER_ELEMENT_PAGE_SIZE) : CLUSTER_ELEMENT_PAGE_SIZE;
  const idSet = new Set(elementIds.map((id) => String(id)));

  const writeCount = () => {
    if (!isStoredObject(meta)) return;
    const count = readStoredObjectNumber(meta, 'count');
    if (count == null) return;
    cache.writeFieldByKey(listRef.__ref, 'meta', { ...meta, count: Math.max(0, count + delta) });
  };

  if (delta < 0) {
    const remaining = items.filter((ref) => {
      if (ref == null) return false;
      const id = cache.readFieldByKey(ref.__ref, 'id');
      return id != null && !idSet.has(String(id));
    });
    cache.writeFieldByKey(listRef.__ref, 'items', remaining);
    writeCount();
    return;
  }

  const existing = items.filter((ref): ref is EntityRef => ref != null);
  const existingIds = new Set(
    existing
      .map((ref) => cache.readFieldByKey(ref.__ref, 'id'))
      .filter((id) => id != null)
      .map((id) => String(id)),
  );
  const merged: EntityRef[] = [...existing];
  for (const elementId of elementIds) {
    const key = String(elementId);
    if (existingIds.has(key)) continue;
    let found: EntityRef | null = null;
    if (elementId != null) {
      // 缓存里有这个元素的任一类型实体（读得到 id 或 createdAt）才并进来
      for (const typename of ELEMENT_ENTITY_TYPENAMES) {
        const entityKey = makeDefaultEntityKey(typename, elementId);
        if (entityKey == null) continue;
        if (cache.readFieldByKey(entityKey, 'id') !== undefined || cache.readFieldByKey(entityKey, 'createdAt') !== undefined) {
          found = { __ref: entityKey };
          break;
        }
      }
    }
    if (found != null) {
      existingIds.add(key);
      merged.push(found);
    }
  }
  const sorted = [...merged].sort((a, b) => compareByCreatedAtDesc(cache, a, b));
  cache.writeFieldByKey(listRef.__ref, 'items', sorted.slice(0, Math.max(1, pageSize)));
  writeCount();
}

/**
 * 原 updateProfileClusterStatisticsEntityCount(cache, profileKey, delta)：主页 statistics.numberOfClusters 加减。
 * statistics 内联存时改内联对象；否则按 `<profileKey>.statistics` 路径实体改
 */
export function updateProfileClusterStatisticsEntityCount(cache: FastCacheApi, profileKey: string, delta: number) {
  const statistics = cache.readFieldByKey(profileKey, 'statistics');
  const statisticsTypename = profileKey.startsWith(`${TYPENAMES.publicProfile}:`) ? TYPENAMES.publicProfileStatistics : TYPENAMES.userStatistics;
  if (!isStoredObject(statistics)) {
    const statisticsKey = `${profileKey}.statistics`;
    const count = readNumberField(cache, statisticsKey, 'numberOfClusters');
    if (count == null) return;
    cache.writeEntityByKey(statisticsKey, { __typename: statisticsTypename, numberOfClusters: Math.max(0, count + delta) });
    return;
  }
  const count = statistics.numberOfClusters;
  if (typeof count !== 'number') return;
  cache.writeFieldByKey(profileKey, 'statistics', {
    ...statistics,
    __typename: typeof statistics.__typename !== 'string' ? statisticsTypename : statistics.__typename,
    numberOfClusters: Math.max(0, count + delta),
  });
}

export type DerivedClusterCover = {
  clusterCardCoverImage: { __typename: 'CoverImage'; hash: string; isNotSafeForWork: false; url: string };
  clusterCover: { __typename: 'StaticImage'; blurHash: string; url: string };
  clusterCoverImage: { __typename: 'Image'; hash: string; url: string };
  coverImageElementId: string;
  coverImageUrl: string;
};

/** 原 deriveClusterCoverFromElement：从缓存里元素的 image（url，没有就 mp4ThumbnailUrl）推出合集封面的几种形状 */
export function deriveClusterCoverFromElement(cache: FastCacheApi, elementId: string | null | undefined): DerivedClusterCover | null {
  if (elementId == null) return null;
  for (const typename of ELEMENT_ENTITY_TYPENAMES) {
    const key = makeDefaultEntityKey(typename, elementId);
    if (key == null) continue;
    const image = cache.readFieldByKey(key, 'image');
    if (!isStoredObject(image)) continue;
    const url = readStoredObjectString(image, 'url') ?? readStoredObjectString(image, 'mp4ThumbnailUrl');
    if (url == null || url.length === 0) continue;
    const hash = readStoredObjectString(image, 'hash') ?? '';
    return {
      clusterCardCoverImage: { __typename: 'CoverImage', hash, isNotSafeForWork: false, url },
      clusterCover: { __typename: 'StaticImage', blurHash: hash, url },
      clusterCoverImage: { __typename: 'Image', hash, url },
      coverImageElementId: String(elementId),
      coverImageUrl: url,
    };
  }
  return null;
}

/**
 * 原 updateClusterEntitiesOptimistically(cache, clusterId, delta, elementIds, cover)：
 * Cluster 实体 numberOfElements 加减；减到 0、或当前封面元素在这批里 → 清封面四个字段；从 0 变正且有 cover → 写封面。
 * ClusterCard 实体同样处理 numberOfElements 与 coverImage
 */
export function updateClusterEntitiesOptimistically(
  cache: FastCacheApi,
  clusterId: string,
  delta: number,
  elementIds: Set<string>,
  cover: DerivedClusterCover | null,
) {
  const clusterKey = makeDefaultEntityKey(TYPENAMES.cluster, clusterId);
  if (clusterKey != null) {
    const previous = readNumberField(cache, clusterKey, 'numberOfElements');
    if (previous != null) {
      const next = Math.max(0, previous + delta);
      cache.writeFieldByKey(clusterKey, 'numberOfElements', next);
      const coverValue = cache.readFieldByKey(clusterKey, 'coverImageElementId');
      const coverElementId = typeof coverValue === 'string' ? coverValue : null;
      const clearCover = next === 0 || (coverElementId != null && elementIds.has(coverElementId));
      if (clearCover) {
        cache.writeFieldByKey(clusterKey, 'coverImageUrl', null);
        cache.writeFieldByKey(clusterKey, 'coverImage', null);
        cache.writeFieldByKey(clusterKey, 'cover', null);
        cache.writeFieldByKey(clusterKey, 'coverImageElementId', null);
      } else if (previous === 0 && next > 0 && cover != null) {
        cache.writeFieldByKey(clusterKey, 'coverImageUrl', cover.coverImageUrl);
        cache.writeFieldByKey(clusterKey, 'coverImage', cover.clusterCoverImage);
        cache.writeFieldByKey(clusterKey, 'cover', cover.clusterCover);
        cache.writeFieldByKey(clusterKey, 'coverImageElementId', cover.coverImageElementId);
      }
    }
  }
  const cardKey = makeDefaultEntityKey(TYPENAMES.clusterCard, clusterId);
  if (cardKey == null) return;
  const previous = readNumberField(cache, cardKey, 'numberOfElements');
  if (previous == null) return;
  const next = Math.max(0, previous + delta);
  cache.writeFieldByKey(cardKey, 'numberOfElements', next);
  if (next === 0) cache.writeFieldByKey(cardKey, 'coverImage', null);
  else if (previous === 0 && next > 0 && cover != null) cache.writeFieldByKey(cardKey, 'coverImage', cover.clusterCardCoverImage);
}

/**
 * 原 updateElementConnectionClustersOptimistically(cache, variables)（element.editElementsConnectionsToClusters）：
 * 先处理要断开的合集（列表去掉、计数减），再处理要连上的合集（列表并入、计数加；只连一个元素时用它推封面）
 */
export function updateElementConnectionClustersOptimistically(cache: FastCacheApi, variables: unknown) {
  const input = getEditElementsConnectionsArgs(variables)?.input;
  if (input == null) return;
  const elementIds = input.elementIds ?? [];
  const count = elementIds.length;
  if (count === 0) return;
  const toConnect = input.clusterIdsToConnect ?? [];
  const toDisconnect = input.clusterIdsToDisconnect ?? [];
  const idSet = new Set<string>();
  for (let i = 0; i < count; i++) idSet.add(String(elementIds[i]));
  const cover = toConnect.length > 0 && count === 1 ? deriveClusterCoverFromElement(cache, elementIds[0]) : null;

  // 参考版在改完列表后把 meta 原样（浅拷贝）写回一次，让依赖 meta 的查询也收到变更通知
  const touchListMeta = (clusterId: string) => {
    const listRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, makeClusterElementsFieldKey(clusterId));
    if (!isEntityRef(listRef)) return;
    const meta = cache.readFieldByKey(listRef.__ref, 'meta');
    if (isStoredObject(meta)) cache.writeFieldByKey(listRef.__ref, 'meta', { ...meta });
  };

  for (const clusterId of toDisconnect) {
    updateCachedClusterElementsList(cache, clusterId, elementIds, -count);
    touchListMeta(clusterId);
    updateClusterEntitiesOptimistically(cache, clusterId, -count, idSet, null);
  }
  for (const clusterId of toConnect) {
    updateCachedClusterElementsList(cache, clusterId, elementIds, count);
    touchListMeta(clusterId);
    updateClusterEntitiesOptimistically(cache, clusterId, count, idSet, cover);
  }
}

type CreateClusterArgs = {
  input?: { elementIds?: unknown[]; isPrivate?: unknown; name?: unknown; parentClusterId?: unknown; userId?: unknown };
};

/** 原 updateUserClustersForCreatedCluster 开头的参数整理 */
function getCreateClusterArgs(variables: unknown): CreateClusterArgs | undefined {
  if (!isStoredRecord(variables)) return undefined;
  const input = variables.input;
  if (input !== undefined && !isStoredRecord(input)) return undefined;
  if (input === undefined) return { input: undefined };
  return {
    input: {
      elementIds: Array.isArray(input.elementIds) ? input.elementIds : undefined,
      isPrivate: input.isPrivate,
      name: input.name,
      parentClusterId: input.parentClusterId,
      userId: input.userId,
    },
  };
}

/**
 * 原 updateUserClustersForCreatedCluster(cache, variables, created)（cluster.create）：
 * 1. 按 mutation 结果 + input 写一个完整的 Cluster 实体（封面、作者、空子合集）；
 * 2. 插到当前用户 userClusters 第一页最前（已在列表里就不动），meta.count + 1；
 * 3. 写 ClusterCard 实体；顶层合集（没有 parentClusterId）且当前有选中元素时，插进对应的 connectableClusters 列表；
 * 4. 用户主页 statistics.numberOfClusters + 1（UserPublicProfile 与 User 各一次）。
 *
 * selectedElementIds：参考版读 useClusterStore.getState().selectedElementIds；本版 clusterStore 还没有这个字段，由调用方传（现在传空）
 */
export function updateUserClustersForCreatedCluster(cache: FastCacheApi, variables: unknown, created: unknown, selectedElementIds: Iterable<unknown> = []) {
  const args = getCreateClusterArgs(variables);
  const userId = args?.input?.userId;
  const result = isStoredRecord(created) ? created : null;
  if (args == null || userId == null || result == null) return;

  const input = args.input;
  const createdId = result.id;
  let clusterRef: EntityRef | null = null;
  if (input != null && createdId != null) {
    const clusterKey = `${TYPENAMES.cluster}:${String(createdId)}`;
    const coverUrl = typeof result.coverImageUrl === 'string' ? result.coverImageUrl : null;
    const inputElementIds = input.elementIds ?? [];
    const name = typeof result.name !== 'string' ? (typeof input.name === 'string' ? input.name : '') : result.name;
    const isPrivate = typeof result.isPrivate !== 'boolean' ? input.isPrivate === true : result.isPrivate;
    const userArgs = stableStringify({ userId });
    const publicProfileKey = makeDefaultEntityKey(TYPENAMES.userPublicProfile, userId);
    const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
    let username = publicProfileKey == null ? null : readStringField(cache, publicProfileKey, 'username');
    if (username == null) username = userKey == null ? null : readStringField(cache, userKey, 'username');
    const isPremium =
      publicProfileKey != null ? cache.readFieldByKey(publicProfileKey, 'isPremium') : userKey == null ? null : cache.readFieldByKey(userKey, 'isPremium');
    cache.writeEntityByKey(clusterKey, {
      __typename: TYPENAMES.cluster,
      id: createdId,
      name,
      cover: coverUrl == null ? null : { __typename: TYPENAMES.staticImage, url: coverUrl, blurHash: null },
      description: null,
      slug: '',
      coverImageUrl: coverUrl,
      [`isPinnedToUserProfile(${userArgs})`]: false,
      isPrivate,
      numberOfElements: inputElementIds.length,
      shareUrl: '',
      [`isFollowed(${userArgs})`]: false,
      owner: {
        __typename: TYPENAMES.userPublicProfile,
        id: userId == null ? null : userId,
        username,
        isPremium: typeof isPremium === 'boolean' ? isPremium : false,
      },
      subClusters: { __typename: 'ClusterList', items: [], meta: { __typename: TYPENAMES.listMetadata, count: 0 } },
    });
    clusterRef = { __ref: clusterKey };
  }
  if (clusterRef == null) return;
  const createdRef = clusterRef;

  // 2. userClusters 第一页
  const userClustersKey = `userClusters(${stableStringify({
    filters: undefined,
    meta: { pageCursor: undefined, pageSize: USER_CLUSTERS_PAGE_SIZE },
    order: undefined,
    userId,
  })})`;
  const listRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, userClustersKey);
  if (isEntityRef(listRef)) {
    const items = cache.readFieldByKey(listRef.__ref, 'items');
    if (isEntityRefList(items)) {
      const id = cache.readFieldByKey(createdRef.__ref, 'id');
      const present = items.filter((ref): ref is EntityRef => ref != null);
      const exists = present.some((ref) => {
        if (ref.__ref === createdRef.__ref) return true;
        const itemId = cache.readFieldByKey(ref.__ref, 'id');
        return id != null && itemId != null && String(itemId) === String(id);
      });
      if (!exists) {
        const meta = cache.readFieldByKey(listRef.__ref, 'meta');
        const pageSize = isStoredObject(meta) && typeof meta.pageSize === 'number' ? meta.pageSize : USER_CLUSTERS_PAGE_SIZE;
        cache.writeFieldByKey(listRef.__ref, 'items', [createdRef, ...present].slice(0, Math.max(1, pageSize)));
        if (isStoredObject(meta) && typeof meta.count === 'number') {
          cache.writeFieldByKey(listRef.__ref, 'meta', { ...meta, count: Math.max(0, meta.count + 1) });
        }
      }
    }
  }

  // 3. ClusterCard + connectableClusters
  const createdClusterId = cache.readFieldByKey(createdRef.__ref, 'id');
  let cardRef: EntityRef | null = null;
  if (createdClusterId != null) {
    const cardKey = `${TYPENAMES.clusterCard}:${String(createdClusterId)}`;
    const coverUrl = typeof result.coverImageUrl === 'string' ? result.coverImageUrl : null;
    cache.writeEntityByKey(cardKey, {
      __typename: TYPENAMES.clusterCard,
      id: createdClusterId,
      name: cache.readFieldByKey(createdRef.__ref, 'name') ?? '',
      isPrivate: cache.readFieldByKey(createdRef.__ref, 'isPrivate') ?? false,
      numberOfElements: cache.readFieldByKey(createdRef.__ref, 'numberOfElements') ?? 0,
      hasSubClusters: false,
      coverImage: coverUrl == null ? null : { __typename: 'CoverImage', url: coverUrl },
    });
    cardRef = { __ref: cardKey };
  }
  const parentClusterId = input == null ? undefined : input.parentClusterId;
  if (parentClusterId == null && cardRef != null) {
    const selected = Array.from(selectedElementIds).flatMap((id) => {
      const normalized = normalizeId(id);
      return normalized.length > 0 ? [normalized] : [];
    });
    if (selected.length !== 0) {
      const connectableKey = `connectableClusters(${stableStringify({
        elementIds: selected,
        meta: { pageSize: CONNECTABLE_CLUSTERS_PAGE_SIZE },
        parentClusterId: undefined,
        userId,
      })})`;
      const connectableRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, connectableKey);
      if (isEntityRef(connectableRef)) {
        const items = cache.readFieldByKey(connectableRef.__ref, 'items');
        if (isEntityRefList(items)) {
          const cardId = cache.readFieldByKey(cardRef.__ref, 'id');
          const present = items.filter((ref): ref is EntityRef => ref != null);
          const exists = present.some((ref) => {
            const clusterValue = cache.readFieldByKey(ref.__ref, 'cluster');
            if (!isEntityRef(clusterValue)) return false;
            const itemId = cache.readFieldByKey(clusterValue.__ref, 'id');
            return cardId != null && itemId != null && String(itemId) === String(cardId);
          });
          if (!exists) {
            const entryKey = `${connectableRef.__ref}.connectableCluster:${String(cardId)}`;
            cache.writeEntityByKey(entryKey, { __typename: 'ConnectableCluster', hasConnections: false, cluster: cardRef });
            cache.writeFieldByKey(connectableRef.__ref, 'items', [{ __ref: entryKey }, ...present]);
          }
        }
      }
    }
  }

  // 4. 主页统计
  const publicProfileKey = makeDefaultEntityKey(TYPENAMES.publicProfile, userId);
  if (publicProfileKey != null) updateProfileClusterStatisticsEntityCount(cache, publicProfileKey, 1);
  const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
  if (userKey != null) updateProfileClusterStatisticsEntityCount(cache, userKey, 1);
}
