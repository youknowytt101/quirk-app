/**
 * 元素相关的缓存更新与公共工具（m1722）。
 *
 * S4 子批 10b 补搬 m1729 用到的工具：makeDefaultEntityKey、isEntityRef / isEntityRefList、readStringField / readNumberField、
 * isStoredObject / isStoredRecord、readStoredObjectString / Number、getEditElementsConnectionsArgs、makeClusterElementsFieldKey；
 * stableStringify 用 cacheUtils 里同一份（m1720 / m1722 两处实现相同）。getCreateElementArgs 归 m1732，随主页批搬。
 * 字节码静态分析里 typeof 比较的字面量是错位的（'boolean' 实为 'string'、'bigint' 实为 'number'），这里按实际语义写。
 */
import { CLUSTER_ELEMENT_PAGE_SIZE } from '../../models/pageSizes';
import type { FastCacheApi } from '../fastCacheExchange';
import { POSSIBLE_TYPES } from '../possibleTypes';

/** 原 unique 合并（模块初始化里 Set 去重、保持首次出现顺序） */
function uniqueConcat(lists: readonly (readonly string[] | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!list) continue;
    for (const name of list) {
      if (seen.has(name)) continue;
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

/** 原 _closure0_slot4：元素可能落在的全部实体类型（ElementInterface、ElementTile 的实现类型 + SearchElement） */
export const ELEMENT_ENTITY_TYPENAMES = uniqueConcat([POSSIBLE_TYPES.ElementInterface, POSSIBLE_TYPES.ElementTile, ['SearchElement']]);

/** 原 _closure0_slot5：ElementTile + ElementInterface 的实现类型（m1729 / m1732 用，先留着） */
export const ELEMENT_TILE_AND_INTERFACE_TYPENAMES = uniqueConcat([POSSIBLE_TYPES.ElementTile, POSSIBLE_TYPES.ElementInterface]);

/** 原 removeElementEverywhere(cache, elementId)：每种元素类型各 removeEntity 一次，引用它的列表随之去掉这一项 */
export function removeElementEverywhere(cache: FastCacheApi, elementId: string | null | undefined) {
  if (elementId == null) return;
  for (const typename of ELEMENT_ENTITY_TYPENAMES) cache.removeEntity({ __typename: typename, id: elementId });
}

/** 原 ROOT_QUERY_ENTITY_KEY */
export const ROOT_QUERY_ENTITY_KEY = 'Query';

export type EntityRef = { __ref: string };

/** 原 makeDefaultEntityKey：id 为空返回 null，否则 `类型名:id` */
export function makeDefaultEntityKey(typename: string, id: unknown): string | null {
  return id == null ? null : `${typename}:${String(id)}`;
}

/** 原 isEntityRef：对象且 __ref 是字符串 */
export function isEntityRef(value: unknown): value is EntityRef {
  return value != null && typeof value === 'object' && '__ref' in value && typeof (value as EntityRef).__ref === 'string';
}

/** 原 isEntityRefList：数组，每项为 null 或引用 */
export function isEntityRefList(value: unknown): value is (EntityRef | null)[] {
  return Array.isArray(value) && value.every((item) => item == null || isEntityRef(item));
}

/** 原 readStringField */
export function readStringField(cache: FastCacheApi, entityKey: string, fieldKey: string): string | null {
  const value = cache.readFieldByKey(entityKey, fieldKey);
  return typeof value === 'string' ? value : null;
}

/** 原 readNumberField */
export function readNumberField(cache: FastCacheApi, entityKey: string, fieldKey: string): number | null {
  const value = cache.readFieldByKey(entityKey, fieldKey);
  return typeof value === 'number' ? value : null;
}

/** 原 isStoredObject：内联存的对象（非数组、不是引用） */
export function isStoredObject(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value) && !('__ref' in value);
}

/** 原 readStoredObjectString */
export function readStoredObjectString(value: Record<string, unknown>, key: string): string | null {
  const v = value[key];
  return typeof v === 'string' ? v : null;
}

/** 原 readStoredObjectNumber */
export function readStoredObjectNumber(value: Record<string, unknown>, key: string): number | null {
  const v = value[key];
  return typeof v === 'number' ? v : null;
}

/** 原 isStoredRecord：非空对象且不是数组 */
export function isStoredRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && Array.isArray(value) === false;
}

export type EditElementsConnectionsInput = {
  clusterIdsToConnect?: string[];
  clusterIdsToDisconnect?: string[];
  elementIds?: string[];
  userId?: unknown;
};

/**
 * 原 getEditElementsConnectionsArgs：variables 不是对象 → undefined；没有 input → {}；input 不是对象、
 * 或三个 id 列表有一个不是数组 → undefined；否则只留这四个字段
 */
export function getEditElementsConnectionsArgs(variables: unknown): { input?: EditElementsConnectionsInput } | undefined {
  if (!isStoredRecord(variables)) return undefined;
  const input = variables.input;
  if (input === undefined) return {};
  if (!isStoredRecord(input)) return undefined;
  const { clusterIdsToConnect, clusterIdsToDisconnect, elementIds } = input;
  if (clusterIdsToConnect !== undefined && !Array.isArray(clusterIdsToConnect)) return undefined;
  if (clusterIdsToDisconnect !== undefined && !Array.isArray(clusterIdsToDisconnect)) return undefined;
  if (elementIds !== undefined && !Array.isArray(elementIds)) return undefined;
  return {
    input: {
      clusterIdsToConnect: clusterIdsToConnect as string[] | undefined,
      clusterIdsToDisconnect: clusterIdsToDisconnect as string[] | undefined,
      elementIds: elementIds as string[] | undefined,
      userId: input.userId,
    },
  };
}

/**
 * 原 makeClusterElementsFieldKey：`elements({"filters":{"clusterId":…},"meta":{"pageCursor":undefined,"pageSize":40}})`。
 * 注意：现行 GetClusterElementsUser 是 `elements: clusterConnections(clusterId, meta)`，字段键是
 * `elements({"clusterId":…,"meta":…})`，与这里拼的键对不上——参考版用它的几处更新在合集元素列表上实际不生效，照原样保留。
 */
export function makeClusterElementsFieldKey(clusterId: string): string {
  return `elements({"filters":{"clusterId":${JSON.stringify(clusterId)}},"meta":{"pageCursor":undefined,"pageSize":${String(CLUSTER_ELEMENT_PAGE_SIZE)}}})`;
}
