/**
 * 主页元素列表的缓存更新（m1732，逐函数照字节码重写；字段名 / 类型名常量是原模块的 _closure0_slot2 / slot3，页大小 slot4 = 40）。
 *
 * S4 子批 17 接了：
 * - updateProfileQueriesForElementConnections（element.editElementsConnectionsToClusters 回调里 m1729 之后的那半）
 * - updateProfileStatisticsEntityCount（上者用）
 * S7-4 接了：updateProfileQueriesForCreatedElement（element.createFromUrl / createFromText）+ 它用的 m1722 getCreateElementArgs。
 *
 * 已知与现行查询的出入（照参考版保留）：
 * - userPublicElements 的字段键按固定参数拼 `{"meta":{"pageCursor":undefined,"pageSize":40},"userId":…}`；
 *   键不完全一致时 fastCacheExchange 按基名退到已有的带参变体（同 m1729 的 userClusters）。
 * - 公开元素合集 id 只从缓存里的 `userPublicElementsCluster({"userId":…})` 读（MovePublicElementsClusterId 查询写进去的），没有就整段跳过。
 */
import { stableStringify } from '../cacheUtils';
import type { FastCacheApi } from '../fastCacheExchange';
import {
  ELEMENT_TILE_AND_INTERFACE_TYPENAMES,
  ROOT_QUERY_ENTITY_KEY,
  getEditElementsConnectionsArgs,
  isEntityRef,
  isEntityRefList,
  isStoredObject,
  isStoredRecord,
  makeDefaultEntityKey,
  readNumberField,
  readStoredObjectNumber,
  readStringField,
  type EntityRef,
} from './element';

/** 原 _closure0_slot2 */
const TYPENAMES = {
  connectionList: 'ConnectionList',
  elementSource: 'ElementSource',
  elementUserContext: 'ElementUserContext',
  listMetadata: 'ListMetadata',
  publicProfile: 'UserPublicProfile',
  publicProfileStatistics: 'UserPublicProfileStatistics',
  staticImage: 'StaticImage',
  textElementTile: 'TextElementTile',
  user: 'User',
  userStatistics: 'UserStatistics',
  websiteElementTile: 'WebsiteElementTile',
} as const;

/** 原 _closure0_slot3 */
const FIELDS = {
  items: 'items',
  meta: 'meta',
  statistics: 'statistics',
  userContext: 'userContext',
  userPublicElements: 'userPublicElements',
  userPublicElementsCluster: 'userPublicElementsCluster',
} as const;

/** 原 _closure0_slot4：userPublicElements 字段键的 pageSize（同 m3311 页大小） */
const PROFILE_ELEMENTS_PAGE_SIZE = 40;

/**
 * 原 updateProfileStatisticsEntityCount(cache, profileKey, delta)：statistics.numberOfElements 加 delta、不低于 0。
 * 内联对象就整体改写（缺 __typename 时按键前缀补 UserPublicProfileStatistics / UserStatistics），否则改嵌入实体 `key.statistics`
 */
export function updateProfileStatisticsEntityCount(cache: FastCacheApi, profileKey: string, delta: number) {
  const statistics = cache.readFieldByKey(profileKey, FIELDS.statistics);
  const statisticsTypename = profileKey.startsWith(`${TYPENAMES.publicProfile}:`) ? TYPENAMES.publicProfileStatistics : TYPENAMES.userStatistics;
  if (!isStoredObject(statistics)) {
    const statisticsKey = `${profileKey}.${FIELDS.statistics}`;
    const count = readNumberField(cache, statisticsKey, 'numberOfElements');
    if (count == null) return;
    cache.writeEntityByKey(statisticsKey, { __typename: statisticsTypename, numberOfElements: Math.max(0, count + delta) });
    return;
  }
  const count = readStoredObjectNumber(statistics, 'numberOfElements');
  if (count == null) return;
  cache.writeFieldByKey(profileKey, FIELDS.statistics, {
    ...statistics,
    __typename: typeof statistics.__typename === 'string' ? statistics.__typename : statisticsTypename,
    numberOfElements: Math.max(0, count + delta),
  });
}

/** 原排序比较：createdAt 倒序（缺失当 ''）；null 排最后 */
function compareByCreatedAtDesc(cache: FastCacheApi, a: EntityRef | null, b: EntityRef | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  const ca = readStringField(cache, a.__ref, 'createdAt') ?? '';
  const cb = readStringField(cache, b.__ref, 'createdAt') ?? '';
  if (ca === cb) return 0;
  return ca > cb ? -1 : 1;
}

/** 在缓存里找元素实体：按 ElementTile ∪ ElementInterface 的类型逐个试，有 id 或 createdAt 字段就算有 */
function findCachedElementRef(cache: FastCacheApi, elementId: string): EntityRef | null {
  for (const typename of ELEMENT_TILE_AND_INTERFACE_TYPENAMES) {
    const key = makeDefaultEntityKey(typename, elementId);
    if (key == null) continue;
    if (cache.readFieldByKey(key, 'id') !== undefined || cache.readFieldByKey(key, 'createdAt') !== undefined) return { __ref: key };
  }
  return null;
}

/** 本版主页「作品 / 收藏」：userPublicElements 多了 origin 参数（POSTS / ARTICLES / SAVED），没有 origin 的是参考版整份列表 */
type ProfileElementOrigin = 'POSTS' | 'ARTICLES' | 'SAVED' | null;
const PROFILE_ELEMENT_ORIGINS: readonly ProfileElementOrigin[] = [null, 'POSTS', 'ARTICLES', 'SAVED'];

/**
 * 逐份处理缓存里这个用户的主页元素列表（参考版只有一份；本版加了作品 / 收藏两份）。
 * readFieldByKey 缺键时会按基名退到别的带参变体（可能是另一个 origin 甚至另一个用户），
 * 所以拿到的列表实体键（`Query.userPublicElements(<参数>)`）要核对 userId 和 origin，对不上就跳过；同一实体只处理一次。
 */
function forEachProfileElementList(
  cache: FastCacheApi,
  userId: unknown,
  fn: (listKey: string, items: (EntityRef | null)[], meta: unknown, origin: ProfileElementOrigin) => void,
) {
  const seen = new Set<string>();
  const userIdMarker = `"userId":${JSON.stringify(userId)}`;
  for (const origin of PROFILE_ELEMENT_ORIGINS) {
    const args: Record<string, unknown> = { meta: { pageCursor: undefined, pageSize: PROFILE_ELEMENTS_PAGE_SIZE }, userId };
    if (origin != null) args.origin = origin;
    const listRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, `${FIELDS.userPublicElements}(${stableStringify(args)})`);
    if (!isEntityRef(listRef)) continue;
    const listKey = listRef.__ref;
    if (seen.has(listKey) || !listKey.includes(userIdMarker)) continue;
    const originMatch = /"origin":"(POSTS|ARTICLES|SAVED)"/.exec(listKey);
    const actualOrigin = (originMatch?.[1] ?? null) as ProfileElementOrigin;
    if (actualOrigin !== origin) continue;
    seen.add(listKey);
    const items = cache.readFieldByKey(listKey, FIELDS.items);
    if (!isEntityRefList(items)) continue;
    fn(listKey, items, cache.readFieldByKey(listKey, FIELDS.meta), origin);
  }
}

/** 元素该不该进某份列表：整份列表都进；作品只进作者是本人的、收藏只进别人的；缓存里没有 ownerId 时作品 / 收藏都不动（回页面重拉） */
function belongsToOrigin(cache: FastCacheApi, ref: EntityRef, userId: unknown, origin: ProfileElementOrigin): boolean {
  if (origin == null) return true;
  // 缓存里看不出是不是文章：不往文章列表里加，回页面重拉
  if (origin === 'ARTICLES') return false;
  const ownerId = cache.readFieldByKey(ref.__ref, 'ownerId');
  if (ownerId == null) return false;
  const isOwn = String(ownerId) === String(userId);
  return origin === 'POSTS' ? isOwn : !isOwn;
}

/** meta 是内联对象且有 count 时改写 count（不低于 0） */
function bumpMetaCount(cache: FastCacheApi, listKey: string, meta: unknown, delta: number) {
  if (!isStoredObject(meta)) return;
  const count = readStoredObjectNumber(meta, 'count');
  if (count == null) return;
  cache.writeFieldByKey(listKey, FIELDS.meta, { ...meta, count: Math.max(0, count + delta) });
}

/**
 * 原 updateProfileQueriesForElementConnections(cache, args)：
 * 1. input.userId 为空或 elementIds 为空 → 不动
 * 2. 从缓存读 `userPublicElementsCluster({userId})` 的 id；读不到 → 不动
 * 3. delta = （连上公开元素合集 ? 元素数 : 0）−（断开它 ? 元素数 : 0）；为 0 → 不动
 * 4. 主页元素列表 `userPublicElements({meta,userId})` 是引用且 items 是引用列表时：
 *    - delta > 0：缓存里已有实体的元素按 createdAt 倒序并进列表（已在列表里的跳过），截到 max(1, meta.pageSize ?? 40)
 *    - delta < 0：去掉这些元素（连同 null 项、没 id 的项）
 *    meta.count 跟着加减
 * 5. UserPublicProfile:userId 与 User:userId 的 statistics.numberOfElements 加 delta
 */
export function updateProfileQueriesForElementConnections(cache: FastCacheApi, variables: unknown) {
  const input = getEditElementsConnectionsArgs(variables)?.input;
  const userId = input?.userId;
  const elementIds = input?.elementIds ?? [];
  const connect = input?.clusterIdsToConnect ?? [];
  const disconnect = input?.clusterIdsToDisconnect ?? [];
  if (userId == null || elementIds.length === 0) return;

  const clusterRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, `${FIELDS.userPublicElementsCluster}(${stableStringify({ userId })})`);
  let publicClusterId: string | null = null;
  if (isEntityRef(clusterRef)) {
    const id = cache.readFieldByKey(clusterRef.__ref, 'id');
    publicClusterId = id == null ? null : String(id);
  }
  if (publicClusterId == null) return;

  const connecting = connect.some((id) => String(id) === publicClusterId);
  const disconnecting = disconnect.some((id) => String(id) === publicClusterId);
  const delta = (connecting ? elementIds.length : 0) - (disconnecting ? elementIds.length : 0);
  if (delta === 0) return;

  const changedIds = new Set(elementIds.map((id) => String(id)));
  forEachProfileElementList(cache, userId, (listKey, items, meta, origin) => {
    const pageSize = isStoredObject(meta) ? (readStoredObjectNumber(meta, 'pageSize') ?? PROFILE_ELEMENTS_PAGE_SIZE) : PROFILE_ELEMENTS_PAGE_SIZE;
    if (delta < 0) {
      // 断开：每份列表只按实际去掉的个数改 count（作品 / 收藏各自只含一部分元素）
      let removed = 0;
      const next = items.filter((ref) => {
        if (ref == null) return false;
        const id = cache.readFieldByKey(ref.__ref, 'id');
        if (id == null) return false;
        if (!changedIds.has(String(id))) return true;
        removed++;
        return false;
      });
      cache.writeFieldByKey(listKey, FIELDS.items, next);
      // 整份列表照参考版按 delta 改；作品 / 收藏按实际去掉的个数（没加载到的页里的元素数不准，回页面重拉兜底）
      bumpMetaCount(cache, listKey, meta, origin == null ? delta : -removed);
      return;
    }
    const present = items.filter((ref): ref is EntityRef => ref != null);
    const presentIds = new Set(
      present
        .map((ref) => cache.readFieldByKey(ref.__ref, 'id'))
        .filter((id) => id != null)
        .map((id) => String(id)),
    );
    const next: (EntityRef | null)[] = [...present];
    let added = 0;
    for (let i = 0; i < elementIds.length; i++) {
      const elementId = elementIds[i];
      const idString = String(elementId);
      if (presentIds.has(idString)) continue;
      const ref = elementId == null ? null : findCachedElementRef(cache, idString);
      if (ref == null || !belongsToOrigin(cache, ref, userId, origin)) continue;
      presentIds.add(idString);
      next.push(ref);
      added++;
    }
    if (origin != null && added === 0) return;
    const sorted = [...next].sort((a, b) => compareByCreatedAtDesc(cache, a, b));
    cache.writeFieldByKey(listKey, FIELDS.items, sorted.slice(0, Math.max(1, pageSize)));
    bumpMetaCount(cache, listKey, meta, origin == null ? delta : added);
  });

  const publicProfileKey = makeDefaultEntityKey(TYPENAMES.publicProfile, userId);
  if (publicProfileKey != null) updateProfileStatisticsEntityCount(cache, publicProfileKey, delta);
  const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
  if (userKey != null) updateProfileStatisticsEntityCount(cache, userKey, delta);
}

export type CreateElementArgs = {
  input?: { clusterId?: unknown; text?: unknown; url?: unknown; userId?: unknown };
  userId?: unknown;
};

/**
 * m1722 getCreateElementArgs：variables 不是对象（或是数组）→ undefined；input 有值但不是对象（或是数组）→ undefined；
 * 否则 { input: input 有值时只留 clusterId / text / url / userId, userId: variables.userId }
 */
export function getCreateElementArgs(variables: unknown): CreateElementArgs | undefined {
  if (variables == null || typeof variables !== 'object' || Array.isArray(variables)) return undefined;
  const v = variables as Record<string, unknown>;
  const input = v.input;
  if (input !== undefined && (input == null || typeof input !== 'object' || Array.isArray(input))) return undefined;
  const i = input as Record<string, unknown> | undefined;
  return {
    input: i !== undefined ? { clusterId: i.clusterId, text: i.text, url: i.url, userId: i.userId } : undefined,
    userId: v.userId,
  };
}

const stringOrNull = (value: unknown) => (typeof value === 'string' ? value : null);
const numberOrNull = (value: unknown) => (typeof value === 'number' ? value : null);
const booleanOrNull = (value: unknown) => (typeof value === 'boolean' ? value : null);

/**
 * 原 updateProfileQueriesForCreatedElement(cache, args, result)（element.createFromUrl / createFromText 的 updates）：
 * 1. userId = input.userId ?? args.userId；args / userId 为空或 result 不是对象 → 不动
 * 2. 只有建到自己的公开元素合集（input.clusterId === 缓存里 `userPublicElementsCluster({userId})` 的 id）才继续
 * 3. 按 input 造实体写进缓存：有 text 且没 url → TextElementTile（contentType NOTE，text），有 url → WebsiteElementTile
 *    （LINK，media 取 result.image 的 StaticImage）；source 的 url 取 input.url ?? result.sourceUrl ?? result.url，
 *    userContext({userId}) 记 isPublicElement + 连接数 max(1, result.userContext.connections.meta.count ?? 1)；
 *    两者都没有 → 不写实体、整段结束（统计也不加）
 * 4. 主页元素列表 `userPublicElements({meta,userId})` 是引用且 items 是引用列表、新元素还不在里面时：
 *    [...非空项, 新元素] 按 createdAt 倒序、截到 max(1, meta.pageSize ?? 40)，meta.count + 1
 *    （静态分析里 `r15[1] = 新元素` 的 1 是 arraySpread 返回的下标寄存器，即追加在末尾）
 * 5. UserPublicProfile:userId 与 User:userId 的 statistics.numberOfElements + 1
 *
 * 静态分析 typeof 字面量错位按已知规律还原（'boolean' 实为 string、'bigint' 实为 number、'string' 实为 boolean）。
 */
export function updateProfileQueriesForCreatedElement(cache: FastCacheApi, variables: unknown, result: unknown) {
  const args = getCreateElementArgs(variables);
  let userId = args?.input?.userId;
  if (userId == null) userId = args?.userId;
  if (args == null || userId == null) return;
  if (!isStoredRecord(result)) return;

  const clusterId = args.input?.clusterId;
  const clusterRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, `${FIELDS.userPublicElementsCluster}(${stableStringify({ userId })})`);
  let publicClusterId: string | null = null;
  if (isEntityRef(clusterRef)) {
    const id = cache.readFieldByKey(clusterRef.__ref, 'id');
    publicClusterId = id == null ? null : String(id);
  }
  if (!(publicClusterId != null && clusterId != null && String(clusterId) === publicClusterId)) return;

  const input = args.input;
  const id = result.id;
  let ref: EntityRef | null = null;
  if (input != null && id != null) {
    const text = stringOrNull(input.text);
    let url = stringOrNull(input.url);
    const isText = text != null && url == null;
    if (isText || url != null) {
      const typename = isText ? TYPENAMES.textElementTile : TYPENAMES.websiteElementTile;
      const entityKey = `${typename}:${String(id)}`;
      if (url == null) url = stringOrNull(result.sourceUrl);
      if (url == null) url = stringOrNull(result.url);
      const isUrlEditable = booleanOrNull(result.isUrlEditable);
      const source =
        url == null
          ? null
          : {
              __typename: TYPENAMES.elementSource,
              sourceUrl: url,
              url,
              title: null,
              description: null,
              isEditable: isUrlEditable === true,
              isPublicDomain: false,
              author: null,
            };
      const userContext = isStoredRecord(result.userContext) ? result.userContext : null;
      const connections = userContext != null && isStoredRecord(userContext.connections) ? userContext.connections : null;
      const connectionsMeta = connections != null && isStoredRecord(connections.meta) ? connections.meta : null;
      const connectionCount = connectionsMeta == null ? 1 : (numberOrNull(connectionsMeta.count) ?? 1);
      const caption = isStoredRecord(result.generatedCaption) ? result.generatedCaption : null;

      const entity: Record<string, unknown> = {
        __typename: typename,
        id,
        shareUrl: null,
        contentType: isText ? 'NOTE' : 'LINK',
      };
      entity[`${FIELDS.userContext}(${stableStringify({ userId })})`] = {
        __typename: TYPENAMES.elementUserContext,
        isPublicElement: true,
        connections: {
          __typename: TYPENAMES.connectionList,
          meta: { __typename: TYPENAMES.listMetadata, count: Math.max(1, connectionCount) },
        },
      };
      entity.contentAccessibility = null;
      entity.createdAt = stringOrNull(result.createdAt);
      entity.isConnectedToCluster = true;
      entity.isFeatured = false;
      entity.isReadyToShow = booleanOrNull(result.isReady) === true;
      entity.originalClusterId = input.clusterId ?? null;
      entity.ownerId = result.ownerId ?? null;
      entity.processingState = stringOrNull(result.processingState);
      entity.source = source;
      entity.generatedCaption = caption == null ? null : { __typename: 'ElementCaption', text: stringOrNull(caption.text) };
      if (isText) {
        entity.text = text;
      } else {
        entity.articleTitle = null;
        entity.articleDescription = null;
        const image = isStoredRecord(result.image) ? result.image : null;
        const imageUrl = image == null ? null : stringOrNull(image.url);
        entity.media =
          image == null || imageUrl == null
            ? null
            : {
                __typename: TYPENAMES.staticImage,
                aiGenerated: booleanOrNull(result.aiGenerated),
                notSafeForWorkStatus: stringOrNull(result.notSafeForWorkStatus),
                url: imageUrl,
                width: numberOrNull(image.width),
                height: numberOrNull(image.height),
                blurHash: stringOrNull(image.hash),
              };
      }
      cache.writeEntityByKey(entityKey, entity);
      ref = { __ref: entityKey };
    }
  }
  if (ref == null) return;

  const newRef = ref;
  const newId = cache.readFieldByKey(newRef.__ref, 'id');
  forEachProfileElementList(cache, userId, (listKey, items, meta, origin) => {
    // 新建的元素作者就是本人：进整份列表和作品，不进收藏
    if (origin === 'SAVED') return;
    const present = items.filter((item): item is EntityRef => item != null);
    const exists = present.some((item) => {
      if (item.__ref === newRef.__ref) return true;
      const itemId = cache.readFieldByKey(item.__ref, 'id');
      return newId != null && itemId != null && String(itemId) === String(newId);
    });
    if (exists) return;
    const pageSize = isStoredObject(meta) ? (readStoredObjectNumber(meta, 'pageSize') ?? PROFILE_ELEMENTS_PAGE_SIZE) : PROFILE_ELEMENTS_PAGE_SIZE;
    const sorted = [...present, newRef].sort((a, b) => compareByCreatedAtDesc(cache, a, b));
    cache.writeFieldByKey(listKey, FIELDS.items, sorted.slice(0, Math.max(1, pageSize)));
    bumpMetaCount(cache, listKey, meta, 1);
  });

  const publicProfileKey = makeDefaultEntityKey(TYPENAMES.publicProfile, userId);
  if (publicProfileKey != null) updateProfileStatisticsEntityCount(cache, publicProfileKey, 1);
  const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
  if (userKey != null) updateProfileStatisticsEntityCount(cache, userKey, 1);
}
