/**
 * 内存规范化缓存 exchange（m1719 fastCacheExchange，参考版应用自研，npm 上没有）。
 * 逐函数照参考版 Hermes 字节码重写（work/hbc_dis/disasm.txt 函数 #14707–#14770、#29542–#29552、#37711–#37716、#42056–#42065、#43475），
 * 函数名、参数顺序、边界行为都保持原样，方便以后对照取证：
 *
 * 存储（EntityStore）
 * - records：entityKey → Map(fieldKey → 值)；根 Query / Mutation / Subscription 构造时就建好，删不掉
 * - fieldKeyIndex：entityKey → Map(字段基名 → 带参数的完整 fieldKey 列表)，按基名读写时退到已有的带参变体
 * - reverseLinks：被引用的 entityKey → Set(引用槽 `owner\0fieldKey`)，删实体时据此清掉别处的引用
 * - snapshots / snapshotOrder：查询快照（query、variables、依赖实体集），超过 maxSnapshots（缺省 1000）按登记先后淘汰
 * - reverseDeps：entityKey → Set(依赖它的查询 key)
 * - queryResults：查询 key → 上次给出的结果（结构共享，没变就沿用旧对象）
 * - activeQueryOperations：还有订阅者的查询 key；teardown 只移出这里，不删快照和数据
 * - optimisticLayers / optimisticOrder：乐观层（写前值快照，回滚 / 重放用）
 *
 * 读（strict 模式由配置给，参考版 fastCacheConfig.strict = true）：缺字段 / 缺实体即 miss；
 * miss 时如果这个查询之前给出过结果，退回那份结果（仍算命中，依赖沿用旧快照）。
 *
 * exchange 流程（#37716）：操作流 merge 内部重跑源后 share；
 * - 缓存分支：只处理 query（且 shouldCacheOperation 不否决），命中就发出结果；cache-and-network / network-only 标 stale
 * - 转发分支：teardown 先 deactivate 再转发；mutation 先跑乐观更新再转发；query 按策略决定是否转发（cache-first 命中不转发）
 * - 网络结果（tap）：写回存储、跑 mutation updates，受影响的活跃查询以 cache-only 重跑（只在变了时才发新结果）
 *
 * 【本版新增】重复分发不重复打网络（2026-12-12）：urql 的 useQuery 在渲染阶段就订阅一次（先读缓存再退订），每次订阅都分发查询；
 * React 并发渲染被打断后从头重来、开发版双渲染，都会让同一个查询被连续分发。参考版这里 cache-and-network 每次都转发，
 * 遇到「按需加载的页面挂载中（可中断渲染）+ 已挂着的组件订阅同一查询」就会活锁：每次分发打一次网络，结果回来更新已挂着的组件，
 * 打断还没提交的新页面，它从头渲染又分发……（网页版刷新后直接落在「我的」：主页和底栏头像同查 GetUserProfile，一秒两百次请求，直到被限流）。
 * 所以 cache-first / cache-and-network 的分发在两种情况下不转发：
 * - 同一个查询（operation key）已经转发、还没等到网络结果（结果按 key 发给所有订阅方，不用再发一次）
 * - cache-and-network：缓存命中，且这个查询 REDISPATCH_FRESH_MS 内刚拿到过网络结果。这时缓存结果就是新的，不标 stale
 * network-only（显式刷新）照常转发。转发出去的 teardown（订阅都退了，网络请求被取消）会清掉「在途」标记。
 */
import {
  Kind,
  type DocumentNode,
  type FieldNode,
  type FragmentDefinitionNode,
  type InlineFragmentNode,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValueNode,
} from '@0no-co/graphql.web';
import { createRequest, type Exchange, type Operation, type OperationResult } from '@urql/core';
import { empty, filter, fromValue, makeSubject, merge, mergeMap, pipe, share, tap } from 'wonka';

import {
  defaultKeyOfEntity,
  getObjectField,
  getObjectTypename,
  isObjectLike,
  isRef,
  makeFieldKey,
  toStoredScalarValue,
  valueFromNode,
  type KeyFieldsConfig,
  type Ref,
  type Variables,
} from './cacheUtils';

// ---------------------------------------------------------------------------
// 类型

type FieldRecord = Map<string, unknown>;
type OptimisticFieldSnapshot = Map<string, Map<string, unknown>>;
type OptimisticLayer = { previous: OptimisticFieldSnapshot; replay: (layer: OptimisticFieldSnapshot) => Set<string> };
type ReadContext = { fieldKeys: WeakMap<FieldNode, string>; includes: WeakMap<object, boolean> };
type Snapshot = { query: DocumentNode; variables: Variables; dependencies: Set<string> };
type ReadResult = { hit: boolean; data?: unknown; dependencies: Set<string> };
/** 本版新增：一次分发要不要打网络（见文件头「重复分发」） */
type NetworkDecision = 'network' | 'inflight' | 'fresh';
type DirectiveCarrier = { directives?: ReadonlyArray<{ name: { value: string }; arguments?: ReadonlyArray<{ name: { value: string }; value: ValueNode }> }> };

export type MutationFieldInfo = {
  groupField: FieldNode;
  groupResponseKey: string;
  field: FieldNode;
  responseKey: string;
  /** `mutation 顶层字段` 或 `顶层字段.子字段`，如 'element.deleteElements' */
  key: string;
};

/** mutation updates 回调拿到的缓存接口（原 applyMutationUpdate 里组装的对象） */
export type FastCacheApi = {
  keyOfEntity: (entity: unknown) => string | null;
  readFieldByKey: (entityKey: string, fieldKey: string) => unknown;
  invalidateEntity: (entity: unknown) => void;
  removeEntity: (entity: unknown) => void;
  writeField: (entity: unknown, fieldKey: string, value: unknown) => void;
  writeFieldByKey: (entityKey: string, fieldKey: string, value: unknown) => void;
  writeEntity: (entity: unknown, fields: Record<string, unknown>) => void;
  writeEntityByKey: (entityKey: string, fields: Record<string, unknown>) => void;
};

export type FastCacheUpdateHandler = (cache: FastCacheApi, variables: Variables, fieldValue: unknown, operation: Operation) => void;
export type FastCacheOptimisticHandler = (variables: Variables, operation: Operation) => unknown;

export type FastCacheConfig = {
  strict?: boolean;
  possibleTypes?: Record<string, string[]>;
  keyFields?: KeyFieldsConfig;
  maxSnapshots?: number;
  optimistic?: Record<string, FastCacheOptimisticHandler>;
  updates?: Record<string, FastCacheUpdateHandler>;
  shouldCacheOperation?: (operation: Operation) => boolean | null | undefined;
  /** 本版新增：见 REDISPATCH_FRESH_MS（单测传 0 关掉） */
  redispatchFreshMs?: number;
};

// ---------------------------------------------------------------------------
// 模块级辅助（#14707–#14721）

const QUERY_ROOT = 'Query';
const MUTATION_ROOT = 'Mutation';
const SUBSCRIPTION_ROOT = 'Subscription';
/** cache-and-network 重复分发时，查询拿到网络结果多久以内算新的、不再打网络（缺省值，配置 redispatchFreshMs 可改；见文件头「重复分发」） */
const REDISPATCH_FRESH_MS = 2000;
/** 乐观层里「写之前这个字段不存在」的标记 */
const MISSING = Symbol('missing');

type DocumentArtifacts = {
  fragments: Map<string, FragmentDefinitionNode>;
  /** undefined：静态算不出（指令里有变量），要按每次的 variables 现算；null：不是 mutation 或没有可用字段 */
  mutationFieldInfo: MutationFieldInfo | null | undefined;
  operationDefinition: OperationDefinitionNode | null;
};
const documentArtifacts = new WeakMap<DocumentNode, DocumentArtifacts>();

/** 原 collectFragments */
function collectFragments(document: DocumentNode) {
  const fragments = new Map<string, FragmentDefinitionNode>();
  for (const definition of document.definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) fragments.set(definition.name.value, definition);
  }
  return fragments;
}

/** 原 getOperationDocument：query 是文档对象才返回 */
function getOperationDocument(operation: Operation): DocumentNode | null {
  return 'definitions' in operation.query ? operation.query : null;
}

/** 指令（skip / include）的 if 参数是不是都不含变量（原 getCachedDocumentArtifacts 内联的判断） */
function hasStaticDirectives(node: DirectiveCarrier) {
  if (!node.directives || node.directives.length === 0) return true;
  for (const directive of node.directives) {
    const name = directive.name.value;
    if (name !== 'skip' && name !== 'include') continue;
    if (!directive.arguments) continue;
    for (const argument of directive.arguments) {
      if (argument.name.value === 'if' && argument.value.kind === Kind.VARIABLE) return false;
    }
  }
  return true;
}

function responseKeyOf(field: FieldNode) {
  return field.alias?.value ?? field.name.value;
}

/**
 * 在 mutation 的选择集里找第一个可写字段：顶层字段没有子选择就是它本身；
 * 有子选择就取第一个子字段（key = 顶层名.子字段名）。跳过 __typename 和被 skip / include 排除的字段。
 * staticOnly：遇到指令里带变量的字段就放弃（返回 undefined），留给运行时按 variables 现算。
 */
function findMutationField(operationDefinition: OperationDefinitionNode, variables: Variables, staticOnly: boolean): MutationFieldInfo | null | undefined {
  for (const selection of operationDefinition.selectionSet.selections) {
    if (selection.kind !== Kind.FIELD || selection.name.value === '__typename') continue;
    if (staticOnly && !hasStaticDirectives(selection)) return undefined;
    if (!shouldInclude(selection, variables)) continue;
    const groupResponseKey = responseKeyOf(selection);
    if (!selection.selectionSet) {
      return { groupField: selection, groupResponseKey, field: selection, responseKey: groupResponseKey, key: selection.name.value };
    }
    for (const inner of selection.selectionSet.selections) {
      if (inner.kind !== Kind.FIELD || inner.name.value === '__typename') continue;
      if (staticOnly && !hasStaticDirectives(inner)) return undefined;
      if (!shouldInclude(inner, variables)) continue;
      return {
        groupField: selection,
        groupResponseKey,
        field: inner,
        responseKey: responseKeyOf(inner),
        key: `${selection.name.value}.${inner.name.value}`,
      };
    }
  }
  return null;
}

/** 原 getCachedDocumentArtifacts：按文档缓存片段表、操作定义、静态可算的 mutation 字段 */
function getCachedDocumentArtifacts(document: DocumentNode): DocumentArtifacts {
  const cached = documentArtifacts.get(document);
  if (cached) return cached;
  const fragments = collectFragments(document);
  let operationDefinition: OperationDefinitionNode | null = null;
  for (const definition of document.definitions) {
    if (definition.kind === Kind.OPERATION_DEFINITION) {
      operationDefinition = definition;
      break;
    }
  }
  const artifacts: DocumentArtifacts = {
    fragments,
    mutationFieldInfo: operationDefinition?.operation === 'mutation' ? findMutationField(operationDefinition, undefined, true) : null,
    operationDefinition,
  };
  documentArtifacts.set(document, artifacts);
  return artifacts;
}

/** 原 getMutationFieldInfo */
function getMutationFieldInfo(operation: Operation): MutationFieldInfo | null {
  if (operation.kind !== 'mutation') return null;
  const document = getOperationDocument(operation);
  if (document == null) return null;
  const artifacts = getCachedDocumentArtifacts(document);
  if (artifacts.mutationFieldInfo !== undefined) return artifacts.mutationFieldInfo;
  if (!artifacts.operationDefinition) return null;
  return findMutationField(artifacts.operationDefinition, operation.variables as Variables, false) ?? null;
}

/** 原 addAll */
function addAll<T>(target: Set<T>, values: Iterable<T>) {
  for (const value of values) target.add(value);
}

/** 原 makeRefSlotKey / parseRefSlotKey：引用槽 = `owner\0fieldKey` */
function makeRefSlotKey(entityKey: string, fieldKey: string) {
  return `${entityKey}\x00${fieldKey}`;
}
function parseRefSlotKey(slot: string) {
  const index = slot.indexOf('\x00');
  return { entityKey: slot.slice(0, index), fieldKey: slot.slice(index + 1) };
}

/** 原 removeEntityRefFromValue：从单个引用或引用列表里去掉指向 entityKey 的项；列表里混有非引用就原样返回 */
function removeEntityRefFromValue(value: unknown, entityKey: string): unknown {
  if (value == null) return value;
  if (isRef(value)) return value.__ref === entityKey ? null : value;
  if (!Array.isArray(value)) return value;
  const out: unknown[] = [];
  let changed = false;
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (item != null && !isRef(item)) return value;
    if (item && isRef(item) && item.__ref === entityKey) {
      changed = true;
      continue;
    }
    out.push(item);
  }
  return changed ? out : value;
}

/** 原 isRefListValue：数组且每项是 null 或引用 */
function isRefListValue(value: unknown): value is (Ref | null)[] {
  if (!Array.isArray(value)) return false;
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (item != null && !isRef(item)) return false;
  }
  return true;
}

/** 原 refListsMatchWithOffsets：两个引用列表错开 offset 后逐项相同 */
function refListsMatchWithOffsets(a: (Ref | null)[], b: (Ref | null)[], offsetA: number, offsetB: number) {
  const length = a.length - offsetA;
  if (length !== b.length - offsetB) return false;
  for (let i = 0; i < length; i++) {
    const x = a[i + offsetA];
    const y = b[i + offsetB];
    if (x === y) continue;
    if (x == null || y == null) return false;
    if (x.__ref !== y.__ref) return false;
  }
  return true;
}

/** 原 shareResult：结构共享，值没变的子树沿用旧对象（下游可以按引用判断是否变化） */
function shareResult(previous: unknown, next: unknown): unknown {
  if (previous === next) return previous;
  if (previous == null || next == null) return next;
  if (Array.isArray(previous) && Array.isArray(next)) {
    if (previous.length !== next.length) return next;
    const out = new Array(next.length);
    let changed = false;
    for (let i = 0; i < next.length; i++) {
      out[i] = shareResult(previous[i], next[i]);
      if (out[i] !== previous[i]) changed = true;
    }
    return changed ? out : previous;
  }
  if (!isObjectLike(previous) || !isObjectLike(next)) return next;
  const nextKeys = Object.keys(next);
  if (nextKeys.length !== Object.keys(previous).length) return next;
  const out: Record<string, unknown> = {};
  let changed = false;
  for (const key of nextKeys) {
    if (!(key in previous)) return next;
    out[key] = shareResult(previous[key], next[key]);
    if (out[key] !== previous[key]) changed = true;
  }
  return changed ? out : previous;
}

/** 原 shouldInclude：@skip(if: true) / @include(if: false) 排除；没有 if 参数时按 true 算 */
function shouldInclude(node: DirectiveCarrier, variables: Variables) {
  if (!node.directives || node.directives.length === 0) return true;
  let include = true;
  for (const directive of node.directives) {
    const name = directive.name.value;
    if (name !== 'skip' && name !== 'include') continue;
    let ifNode: ValueNode | undefined;
    if (directive.arguments) {
      for (const argument of directive.arguments) {
        if (argument.name.value === 'if') {
          ifNode = argument.value;
          break;
        }
      }
    }
    const value = ifNode ? valueFromNode(ifNode, variables) : true;
    if (name === 'skip' && value === true) include = false;
    if (name === 'include' && value === false) include = false;
  }
  return include;
}

/** 原 shouldIncludeCached：同一次读写里按节点缓存 */
function shouldIncludeCached(node: DirectiveCarrier & object, variables: Variables, ctx: ReadContext) {
  const cached = ctx.includes.get(node);
  if (cached !== undefined) return cached;
  const include = shouldInclude(node, variables);
  ctx.includes.set(node, include);
  return include;
}

/** 原 getFieldKeyCached */
function getFieldKeyCached(field: FieldNode, variables: Variables, ctx: ReadContext) {
  const cached = ctx.fieldKeys.get(field);
  if (cached !== undefined) return cached;
  const key = makeFieldKey(field, variables);
  ctx.fieldKeys.set(field, key);
  return key;
}

/** 原 matchesTypeCondition：没有类型条件算匹配；否则 typename 相同或在 possibleTypes 里 */
function matchesTypeCondition(typename: string | undefined, typeCondition: string | undefined, possibleTypes?: Record<string, string[]>) {
  if (!typeCondition) return true;
  if (!typename) return false;
  if (typename === typeCondition) return true;
  const list = possibleTypes == null ? undefined : possibleTypes[typeCondition];
  if (!list) return false;
  for (let i = 0; i < list.length; i++) if (list[i] === typename) return true;
  return false;
}

function rootKeyOf(operation: Operation) {
  return operation.kind === 'mutation' ? MUTATION_ROOT : operation.kind === 'subscription' ? SUBSCRIPTION_ROOT : QUERY_ROOT;
}

function newReadContext(): ReadContext {
  return { fieldKeys: new WeakMap(), includes: new WeakMap() };
}

// ---------------------------------------------------------------------------
// EntityStore（#14723–#14770）

export class EntityStore {
  readonly opts: FastCacheConfig;
  records = new Map<string, FieldRecord>();
  fieldKeyIndex = new Map<string, Map<string, string[]>>();
  reverseDeps = new Map<string, Set<number>>();
  reverseLinks = new Map<string, Set<string>>();
  snapshots = new Map<number, Snapshot>();
  queryResults = new Map<number, unknown>();
  activeQueryOperations = new Set<number>();
  snapshotOrder: (number | undefined)[] = [];
  snapshotOrderHead = 0;
  optimisticLayers = new Map<number, OptimisticLayer>();
  optimisticOrder: number[] = [];

  constructor(opts: FastCacheConfig) {
    this.opts = opts;
    this.records.set(QUERY_ROOT, new Map());
    this.records.set(MUTATION_ROOT, new Map());
    this.records.set(SUBSCRIPTION_ROOT, new Map());
  }

  /** 原 readQuery */
  readQuery(operation: Operation): ReadResult {
    const snapshot = this.snapshots.get(operation.key);
    const cachedResult = this.queryResults.get(operation.key);
    if (snapshot && cachedResult !== undefined) return { data: cachedResult, hit: true, dependencies: snapshot.dependencies };
    const document = getOperationDocument(operation);
    if (document == null) return { hit: false, dependencies: new Set() };
    const rootKey = rootKeyOf(operation);
    const { fragments, operationDefinition } = getCachedDocumentArtifacts(document);
    const ctx = newReadContext();
    const dependencies = new Set<string>();
    if (!operationDefinition) return { hit: false, dependencies };
    const result = this.readSelectionSet(rootKey, operationDefinition.selectionSet, fragments, operation.variables as Variables, dependencies, ctx);
    if (result.hit) return { data: result.value, hit: true, dependencies };
    const previous = this.queryResults.get(operation.key);
    if (previous === undefined) return { hit: false, dependencies };
    const previousSnapshot = this.snapshots.get(operation.key);
    return { data: previous, hit: true, dependencies: previousSnapshot?.dependencies ?? dependencies };
  }

  /** 原 writeQuery：写入结果，返回受影响的实体；query 顺便登记快照（依赖 = 写到的实体 ∪ 受影响的实体） */
  writeQuery(operation: Operation, data: unknown, layer?: OptimisticFieldSnapshot): Set<string> {
    const document = getOperationDocument(operation);
    if (document == null) return new Set();
    const rootKey = rootKeyOf(operation);
    const { fragments, operationDefinition } = getCachedDocumentArtifacts(document);
    const ctx = newReadContext();
    const affected = new Set<string>();
    const written = new Set<string>();
    if (!operationDefinition) return affected;
    this.writeSelectionSet(rootKey, operationDefinition.selectionSet, fragments, operation.variables as Variables, data, affected, layer, written, ctx);
    this.rememberSnapshot(operation, affected, written);
    return affected;
  }

  /** 原 applyOptimistic：在新的乐观层上写入，登记可重放的层 */
  applyOptimistic(operation: Operation, data: unknown, effects?: (layer: OptimisticFieldSnapshot) => Iterable<string>): Set<string> {
    const layer: OptimisticFieldSnapshot = new Map();
    const affected = this.writeQuery(operation, data, layer);
    if (effects) addAll(affected, effects(layer));
    this.optimisticLayers.set(operation.key, {
      previous: layer,
      replay: (nextLayer) => {
        const replayed = this.writeQuery(operation, data, nextLayer);
        if (effects) addAll(replayed, effects(nextLayer));
        return replayed;
      },
    });
    this.optimisticOrder.push(operation.key);
    return affected;
  }

  /** 原 applyOptimisticEffects：只跑效果函数的乐观层 */
  applyOptimisticEffects(key: number, effects: (layer: OptimisticFieldSnapshot) => Set<string>): Set<string> {
    const layer: OptimisticFieldSnapshot = new Map();
    const affected = effects(layer);
    this.optimisticLayers.set(key, { previous: layer, replay: (nextLayer) => effects(nextLayer) });
    this.optimisticOrder.push(key);
    return affected;
  }

  /** 原 clearOptimistic：撤掉某个乐观层；不在末尾时，把它之后的层先回滚再按顺序重放 */
  clearOptimistic(key: number): Set<string> {
    const index = this.optimisticOrder.indexOf(key);
    if (index === -1) return new Set();
    if (index === this.optimisticOrder.length - 1) {
      const layer = this.optimisticLayers.get(key);
      if (!layer) {
        this.optimisticOrder.pop();
        this.optimisticLayers.delete(key);
        return new Set();
      }
      const affected = new Set<string>();
      this.revertOptimisticLayer(layer, affected);
      this.optimisticOrder.pop();
      this.optimisticLayers.delete(key);
      return affected;
    }
    const affected = new Set<string>();
    const later: number[] = [];
    for (let i = index + 1; i < this.optimisticOrder.length; i++) later.push(this.optimisticOrder[i]);
    for (let i = this.optimisticOrder.length - 1; i >= index; i--) {
      const layer = this.optimisticLayers.get(this.optimisticOrder[i]);
      if (layer) this.revertOptimisticLayer(layer, affected);
    }
    this.optimisticOrder.splice(index);
    this.optimisticLayers.delete(key);
    for (const laterKey of later) {
      const layer = this.optimisticLayers.get(laterKey);
      if (!layer) continue;
      layer.previous = new Map();
      addAll(affected, layer.replay(layer.previous));
      this.optimisticOrder.push(laterKey);
    }
    return affected;
  }

  /** 原 affectedByEntities：依赖这些实体的活跃查询（顺手清掉已不活跃的依赖），排除发起方自己 */
  affectedByEntities(entities: Iterable<string>, sourceKey: number): Set<number> {
    const out = new Set<number>();
    for (const entityKey of entities) {
      const dependents = this.reverseDeps.get(entityKey);
      if (!dependents) continue;
      for (const queryKey of dependents) {
        if (!this.activeQueryOperations.has(queryKey)) {
          dependents.delete(queryKey);
          // 本版修正（2026-11-18）：它依赖的实体变了，记下的结果已过期；不作废的话依赖清掉后再没人作废它，
          // 再订阅时 readQuery 直接返回旧结果（例：合集页关着时把元素移进来，再打开页头还是旧元素数）。
          // 没受影响的不活跃查询不动，结构共享照旧
          this.queryResults.delete(queryKey);
          continue;
        }
        if (queryKey !== sourceKey) out.add(queryKey);
      }
      if (dependents.size === 0) this.reverseDeps.delete(entityKey);
    }
    return out;
  }

  activateQueryOperation(key: number) {
    this.activeQueryOperations.add(key);
  }

  deactivateQueryOperation(key: number) {
    this.activeQueryOperations.delete(key);
  }

  isQueryOperationActive(key: number) {
    return this.activeQueryOperations.has(key);
  }

  hasActiveQueryOperations() {
    return this.activeQueryOperations.size > 0;
  }

  /** 原 registerDependencies：重登快照与反向依赖，再按上限淘汰 */
  registerDependencies(operation: Operation, dependencies: Set<string>) {
    const document = getOperationDocument(operation);
    if (document == null) return;
    const key = operation.key;
    this.forgetSnapshot(key);
    this.snapshots.set(key, { query: document, variables: operation.variables as Variables, dependencies });
    this.snapshotOrder.push(operation.key);
    for (const entityKey of dependencies) {
      let dependents = this.reverseDeps.get(entityKey);
      if (!dependents) {
        dependents = new Set();
        this.reverseDeps.set(entityKey, dependents);
      }
      dependents.add(key);
    }
    this.compactSnapshots();
  }

  getSnapshot(key: number) {
    return this.snapshots.get(key);
  }

  /** 原 cacheQueryResult：与上次结果做结构共享，告诉调用方有没有变 */
  cacheQueryResult(key: number, data: unknown) {
    const previous = this.queryResults.get(key);
    const shared = shareResult(previous, data);
    this.queryResults.set(key, shared);
    return { data: shared, changed: shared !== previous };
  }

  invalidateQueryResult(key: number) {
    this.queryResults.delete(key);
  }

  /** 原 keyOfEntity：字符串原样当 key，否则按 keyFields / id 算 */
  keyOfEntity(entity: unknown): string | null {
    if (typeof entity === 'string') return entity;
    return defaultKeyOfEntity(entity, this.opts.keyFields);
  }

  invalidateEntity(entity: unknown) {
    const affected = new Set<string>();
    this.invalidateEntityInto(entity, affected);
    return affected;
  }

  /** 原 invalidateEntityInto：只把实体记为受影响（让依赖它的查询重跑），不删数据 */
  invalidateEntityInto(entity: unknown, affected: Set<string>) {
    const key = this.keyOfEntity(entity);
    if (key != null) affected.add(key);
  }

  /** 原 readFieldByKey：没有这个键时，按基名退到已有的带参变体 */
  readFieldByKey(entityKey: string, fieldKey: string): unknown {
    const record = this.records.get(entityKey);
    if (!record) return undefined;
    if (record.has(fieldKey)) return record.get(fieldKey);
    const variants = this.fieldKeyIndex.get(entityKey)?.get(fieldKey);
    if (!variants) return undefined;
    for (let i = 0; i < variants.length; i++) {
      if (variants[i] !== fieldKey && record.has(variants[i])) return record.get(variants[i]);
    }
    return undefined;
  }

  writeField(entity: unknown, fieldKey: string, value: unknown) {
    const key = this.keyOfEntity(entity);
    const affected = new Set<string>();
    if (!key) return affected;
    this.writeFieldByKeyInto(key, fieldKey, value, affected);
    return affected;
  }

  writeFieldInto(entity: unknown, fieldKey: string, value: unknown, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    const key = this.keyOfEntity(entity);
    if (!key) return;
    this.writeFieldByKeyInto(key, fieldKey, value, affected, layer);
  }

  writeFieldByKey(entityKey: string, fieldKey: string, value: unknown) {
    const affected = new Set<string>();
    this.writeFieldByKeyInto(entityKey, fieldKey, value, affected);
    return affected;
  }

  /** 原 writeFieldByKeyInto：键存在直接写；否则写到所有已有的带参变体；一个都没有才按原键新建 */
  writeFieldByKeyInto(entityKey: string, fieldKey: string, value: unknown, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    const record = this.ensureRecord(entityKey);
    if (record.has(fieldKey)) {
      this.writeRecordValue(record, entityKey, fieldKey, value, affected, layer);
      return;
    }
    const variants = this.fieldKeyIndex.get(entityKey)?.get(fieldKey);
    let wroteVariant = false;
    if (variants) {
      for (let i = 0; i < variants.length; i++) {
        if (variants[i] !== fieldKey && record.has(variants[i])) {
          this.writeRecordValue(record, entityKey, variants[i], value, affected, layer);
          wroteVariant = true;
        }
      }
    }
    if (!wroteVariant) this.writeRecordValue(record, entityKey, fieldKey, value, affected, layer);
  }

  writeEntity(entity: unknown, fields: Record<string, unknown>, layer?: OptimisticFieldSnapshot) {
    const key = this.keyOfEntity(entity);
    const affected = new Set<string>();
    if (!key) return affected;
    this.writeEntityByKeyInto(key, fields, affected, layer);
    return affected;
  }

  writeEntityInto(entity: unknown, fields: Record<string, unknown>, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    const key = this.keyOfEntity(entity);
    if (!key) return;
    this.writeEntityByKeyInto(key, fields, affected, layer);
  }

  writeEntityByKey(entityKey: string, fields: Record<string, unknown>, layer?: OptimisticFieldSnapshot) {
    const affected = new Set<string>();
    this.writeEntityByKeyInto(entityKey, fields, affected, layer);
    return affected;
  }

  writeEntityByKeyInto(entityKey: string, fields: Record<string, unknown>, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    this.writeEntityFieldsByKey(entityKey, fields, affected, layer);
  }

  removeEntity(entity: unknown, layer?: OptimisticFieldSnapshot) {
    const key = this.keyOfEntity(entity);
    if (!key) return new Set<string>();
    return this.removeEntityByKey(key, layer);
  }

  removeEntityInto(entity: unknown, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    const key = this.keyOfEntity(entity);
    if (!key) return;
    addAll(affected, this.removeEntityByKey(key, layer));
  }

  /** 原 compactSnapshots：快照数超过上限（缺省 1000）时按登记先后淘汰；队头过长时整理数组 */
  compactSnapshots() {
    const max = this.opts.maxSnapshots != null ? this.opts.maxSnapshots : 1000;
    while (this.snapshotOrder.length - this.snapshotOrderHead > max) {
      const key = this.snapshotOrder[this.snapshotOrderHead++];
      if (key != null) this.forgetSnapshot(key);
    }
    if (this.snapshotOrderHead > 100 && this.snapshotOrderHead * 2 >= this.snapshotOrder.length) {
      this.snapshotOrder = this.snapshotOrder.slice(this.snapshotOrderHead);
      this.snapshotOrderHead = 0;
    }
  }

  /** 原 forgetSnapshot */
  forgetSnapshot(key: number) {
    const snapshot = this.snapshots.get(key);
    if (!snapshot) return;
    for (const entityKey of snapshot.dependencies) {
      const dependents = this.reverseDeps.get(entityKey);
      if (!dependents) continue;
      dependents.delete(key);
      if (dependents.size === 0) this.reverseDeps.delete(entityKey);
    }
    this.snapshots.delete(key);
  }

  /** 原 rememberSnapshot：只给 query 登记；依赖 = 写到的实体 ∪ 受影响的实体 */
  rememberSnapshot(operation: Operation, affected: Set<string>, written: Set<string>) {
    if (operation.kind !== 'query') return;
    for (const key of affected) written.add(key);
    this.registerDependencies(operation, written);
  }

  /** 原 ensureRecord：新建记录时同时建字段键索引 */
  ensureRecord(entityKey: string): FieldRecord {
    let record = this.records.get(entityKey);
    if (!record) {
      record = new Map();
      this.records.set(entityKey, record);
      this.fieldKeyIndex.set(entityKey, new Map());
    }
    return record;
  }

  ensureFieldKeyIndex(entityKey: string) {
    let index = this.fieldKeyIndex.get(entityKey);
    if (!index) {
      index = new Map();
      this.fieldKeyIndex.set(entityKey, index);
    }
    return index;
  }

  /** 原 indexFieldKey：按 `(` 之前的基名登记完整键 */
  indexFieldKey(entityKey: string, fieldKey: string) {
    const parenIndex = fieldKey.indexOf('(');
    const base = parenIndex === -1 ? fieldKey : fieldKey.slice(0, parenIndex);
    const index = this.ensureFieldKeyIndex(entityKey);
    const variants = index.get(base);
    if (!variants) {
      index.set(base, [fieldKey]);
      return;
    }
    for (let i = 0; i < variants.length; i++) if (variants[i] === fieldKey) return;
    variants.push(fieldKey);
  }

  /** 原 unindexFieldKey */
  unindexFieldKey(entityKey: string, fieldKey: string) {
    const index = this.fieldKeyIndex.get(entityKey);
    if (!index) return;
    const parenIndex = fieldKey.indexOf('(');
    const base = parenIndex === -1 ? fieldKey : fieldKey.slice(0, parenIndex);
    const variants = index.get(base);
    if (!variants) return;
    for (let i = 0; i < variants.length; i++) {
      if (variants[i] !== fieldKey) continue;
      if (variants.length === 1) index.delete(base);
      else variants.splice(i, 1);
      break;
    }
    if (index.size === 0) this.fieldKeyIndex.delete(entityKey);
  }

  /** 原 writeEntityFieldsByKey：for-in 逐字段写 */
  writeEntityFieldsByKey(entityKey: string, fields: Record<string, unknown>, affected: Set<string>, layer?: OptimisticFieldSnapshot) {
    for (const fieldKey in fields) this.writeFieldByKeyInto(entityKey, fieldKey, fields[fieldKey], affected, layer);
  }

  /** 原 updateReverseLinks：维护「谁引用了谁」；引用列表头部插入 / 删除一项时走快速路径 */
  updateReverseLinks(entityKey: string, fieldKey: string, previous: unknown, next: unknown) {
    const slot = makeRefSlotKey(entityKey, fieldKey);
    if (isRefListValue(previous) && isRefListValue(next)) {
      if (next.length === previous.length + 1 && next[0] != null && refListsMatchWithOffsets(previous, next, 0, 1)) {
        this.addReverseLink(next[0].__ref, slot);
        return;
      }
      if (previous.length === next.length + 1 && previous[0] != null && refListsMatchWithOffsets(previous, next, 1, 0)) {
        this.removeReverseLink(previous[0].__ref, slot);
        return;
      }
      const previousRefs = new Set<string>();
      for (let i = 0; i < previous.length; i++) if (previous[i] != null) previousRefs.add(previous[i]!.__ref);
      const nextRefs = new Set<string>();
      for (let i = 0; i < next.length; i++) if (next[i] != null) nextRefs.add(next[i]!.__ref);
      for (const ref of previousRefs) if (!nextRefs.has(ref)) this.removeReverseLink(ref, slot);
      for (const ref of nextRefs) if (!previousRefs.has(ref)) this.addReverseLink(ref, slot);
      return;
    }
    if (previous != null) {
      if (isRef(previous)) this.removeReverseLink(previous.__ref, slot);
      else if (Array.isArray(previous)) {
        for (let i = 0; i < previous.length; i++) {
          const item = previous[i];
          if (item != null && isRef(item)) this.removeReverseLink(item.__ref, slot);
        }
      }
    }
    if (next != null) {
      if (isRef(next)) this.addReverseLink(next.__ref, slot);
      else if (Array.isArray(next)) {
        for (let i = 0; i < next.length; i++) {
          const item = next[i];
          if (item != null && isRef(item)) this.addReverseLink(item.__ref, slot);
        }
      }
    }
  }

  private addReverseLink(ref: string, slot: string) {
    let links = this.reverseLinks.get(ref);
    if (!links) {
      links = new Set();
      this.reverseLinks.set(ref, links);
    }
    links.add(slot);
  }

  private removeReverseLink(ref: string, slot: string) {
    const links = this.reverseLinks.get(ref);
    if (!links) return;
    links.delete(slot);
    if (links.size === 0) this.reverseLinks.delete(ref);
  }

  /** 原 removeEntityByKey：清掉别处对它的引用（单引用变 null、列表里去掉），再删记录（根实体不删） */
  removeEntityByKey(entityKey: string, layer?: OptimisticFieldSnapshot): Set<string> {
    const affected = new Set<string>([entityKey]);
    const slots: string[] = [];
    const links = this.reverseLinks.get(entityKey);
    if (links) for (const slot of links) slots.push(slot);
    for (const slot of slots) {
      const { entityKey: ownerKey, fieldKey } = parseRefSlotKey(slot);
      const record = this.records.get(ownerKey);
      if (!record?.has(fieldKey)) continue;
      const previous = record.get(fieldKey);
      const next = removeEntityRefFromValue(previous, entityKey);
      if (next === previous) continue;
      this.capturePreviousValue(ownerKey, fieldKey, layer);
      this.updateReverseLinks(ownerKey, fieldKey, previous, next);
      if (next === undefined) {
        this.unindexFieldKey(ownerKey, fieldKey);
        record.delete(fieldKey);
      } else {
        record.set(fieldKey, next);
      }
      affected.add(ownerKey);
    }
    this.reverseLinks.delete(entityKey);
    const record = this.records.get(entityKey);
    if (record) {
      for (const [fieldKey, value] of record) {
        this.capturePreviousValue(entityKey, fieldKey, layer);
        this.updateReverseLinks(entityKey, fieldKey, value, undefined);
      }
      if (!this.isRootEntity(entityKey)) {
        this.records.delete(entityKey);
        this.fieldKeyIndex.delete(entityKey);
      }
    }
    return affected;
  }

  /** 原 writeRecordValue：值没变（含引用 / 引用列表逐项相同）返回 false；变了才写、记受影响、维护反向链接与索引 */
  writeRecordValue(record: FieldRecord, entityKey: string, fieldKey: string, value: unknown, affected: Set<string>, layer?: OptimisticFieldSnapshot): boolean {
    const previous = record.get(fieldKey);
    let equal = previous === value;
    if (!equal && previous != null && value != null) {
      if (isRef(previous) && isRef(value)) {
        equal = previous.__ref === value.__ref;
      } else if (Array.isArray(previous) && Array.isArray(value) && previous.length === value.length) {
        equal = true;
        for (let i = 0; i < previous.length; i++) {
          const a = previous[i];
          const b = value[i];
          if (a === b) continue;
          if (a == null || b == null || !isRef(a) || !isRef(b) || a.__ref !== b.__ref) {
            equal = false;
            break;
          }
        }
      }
    }
    if (equal) return false;
    if (layer) this.capturePreviousValue(entityKey, fieldKey, layer);
    if ((previous != null && (isRef(previous) || Array.isArray(previous))) || (value != null && (isRef(value) || Array.isArray(value)))) {
      this.updateReverseLinks(entityKey, fieldKey, previous, value);
    }
    if (!record.has(fieldKey)) this.indexFieldKey(entityKey, fieldKey);
    record.set(fieldKey, value);
    affected.add(entityKey);
    return true;
  }

  /** 原 capturePreviousValue：乐观层里记下字段写之前的值（只记第一次） */
  capturePreviousValue(entityKey: string, fieldKey: string, layer?: OptimisticFieldSnapshot) {
    if (!layer) return;
    let fields = layer.get(entityKey);
    if (!fields) {
      fields = new Map();
      layer.set(entityKey, fields);
    }
    if (fields.has(fieldKey)) return;
    const record = this.records.get(entityKey);
    if (record?.has(fieldKey)) fields.set(fieldKey, record.get(fieldKey));
    else fields.set(fieldKey, MISSING);
  }

  /** 原 revertOptimisticLayer：按层里记下的写前值恢复 */
  revertOptimisticLayer(layer: OptimisticLayer, affected: Set<string>) {
    for (const [entityKey, fields] of layer.previous) {
      let record = this.records.get(entityKey);
      if (!record) {
        record = new Map();
        this.records.set(entityKey, record);
      }
      affected.add(entityKey);
      for (const [fieldKey, previousValue] of fields) {
        const current = record.get(fieldKey);
        if (previousValue !== MISSING) {
          this.updateReverseLinks(entityKey, fieldKey, current, previousValue);
          record.set(fieldKey, previousValue);
        } else {
          this.updateReverseLinks(entityKey, fieldKey, current, undefined);
          this.unindexFieldKey(entityKey, fieldKey);
          record.delete(fieldKey);
        }
      }
      if (record.size === 0 && !this.isRootEntity(entityKey)) {
        this.records.delete(entityKey);
        this.fieldKeyIndex.delete(entityKey);
      }
    }
  }

  isRootEntity(entityKey: string) {
    return entityKey === QUERY_ROOT || entityKey === MUTATION_ROOT || entityKey === SUBSCRIPTION_ROOT;
  }

  /** 原 writeSelectionSet */
  writeSelectionSet(
    entityKey: string,
    selectionSet: SelectionSetNode,
    fragments: Map<string, FragmentDefinitionNode>,
    variables: Variables,
    data: unknown,
    affected: Set<string>,
    layer: OptimisticFieldSnapshot | undefined,
    written: Set<string> | undefined,
    ctx: ReadContext | undefined,
  ) {
    if (written != null) written.add(entityKey);
    const record = this.ensureRecord(entityKey);
    const typename = getObjectTypename(data);
    if (typename) this.writeRecordValue(record, entityKey, '__typename', typename, affected, layer);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- graphql.web 的 Kind 是宽类型，按 kind 判断后收窄不了节点类型，这里按 any 取字段
    for (const selection of selectionSet.selections as readonly any[]) {
      if (selection.kind === Kind.FIELD) {
        if (!(ctx ? shouldIncludeCached(selection, variables, ctx) : shouldInclude(selection, variables))) continue;
        const value = getObjectField(data, responseKeyOf(selection));
        const fieldKey = ctx ? getFieldKeyCached(selection, variables, ctx) : makeFieldKey(selection, variables);
        if (!selection.selectionSet) {
          this.writeRecordValue(record, entityKey, fieldKey, toStoredScalarValue(value), affected, layer);
          continue;
        }
        if (value == null) {
          this.writeRecordValue(record, entityKey, fieldKey, null, affected, layer);
          continue;
        }
        if (!Array.isArray(value)) {
          const linked = this.writeLinkedValue(selection, fragments, variables, value, affected, `${entityKey}.${fieldKey}`, layer, written, ctx);
          this.writeRecordValue(record, entityKey, fieldKey, linked, affected, layer);
          continue;
        }
        const list = new Array(value.length);
        for (let i = 0; i < value.length; i++) {
          list[i] = this.writeLinkedValue(selection, fragments, variables, value[i], affected, `${entityKey}.${fieldKey}[${i}]`, layer, written, ctx);
        }
        this.writeRecordValue(record, entityKey, fieldKey, list, affected, layer);
        continue;
      }
      let fragment: InlineFragmentNode | FragmentDefinitionNode | undefined;
      if (selection.kind === Kind.INLINE_FRAGMENT) fragment = selection;
      else if (selection.kind === Kind.FRAGMENT_SPREAD) fragment = fragments.get(selection.name.value);
      if (!fragment) continue;
      // 参考版对具名片段检查的是片段定义节点上的指令（不是展开处的）
      if (!(ctx ? shouldIncludeCached(fragment, variables, ctx) : shouldInclude(fragment, variables))) continue;
      if (!matchesTypeCondition(typename, fragment.typeCondition?.name.value, this.opts.possibleTypes)) continue;
      this.writeSelectionSet(entityKey, fragment.selectionSet, fragments, variables, data, affected, layer, written, ctx);
    }
  }

  /** 原 writeLinkedValue：有 typename 且算得出 key 就按实体存，否则按路径存成匿名实体 */
  writeLinkedValue(
    field: FieldNode,
    fragments: Map<string, FragmentDefinitionNode>,
    variables: Variables,
    value: unknown,
    affected: Set<string>,
    path: string,
    layer: OptimisticFieldSnapshot | undefined,
    written: Set<string> | undefined,
    ctx: ReadContext | undefined,
  ): Ref | null {
    if (!isObjectLike(value)) return null;
    if (!field.selectionSet) return null;
    const typename = value.__typename;
    const key = defaultKeyOfEntity(value, this.opts.keyFields);
    const target = typename && key ? key : path;
    this.writeSelectionSet(target, field.selectionSet, fragments, variables, value, affected, layer, written, ctx);
    return { __ref: target };
  }

  /** 原 readSelectionSet（strict 时缺字段 / 缺实体立即 miss；非 strict 跳过缺的字段） */
  readSelectionSet(
    entityKey: string,
    selectionSet: SelectionSetNode,
    fragments: Map<string, FragmentDefinitionNode>,
    variables: Variables,
    dependencies: Set<string>,
    ctx: ReadContext,
  ): { value: unknown; hit: boolean } {
    const record = this.records.get(entityKey);
    dependencies.add(entityKey);
    if (!record) return { value: undefined, hit: false };
    const out: Record<string, unknown> = {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- graphql.web 的 Kind 是宽类型，按 kind 判断后收窄不了节点类型，这里按 any 取字段
    for (const selection of selectionSet.selections as readonly any[]) {
      if (selection.kind === Kind.FIELD) {
        if (!shouldIncludeCached(selection, variables, ctx)) continue;
        const name = selection.name.value;
        const responseKey = selection.alias?.value ?? name;
        const fieldKey = getFieldKeyCached(selection, variables, ctx);
        if (name === '__typename') {
          out[responseKey] = this.getEntityTypename(entityKey, record);
          continue;
        }
        if (!record.has(fieldKey)) {
          if (this.isStrict()) return { value: undefined, hit: false };
          continue;
        }
        const value = record.get(fieldKey);
        if (!selection.selectionSet) {
          out[responseKey] = value;
          continue;
        }
        if (value == null) {
          out[responseKey] = null;
          continue;
        }
        if (!Array.isArray(value)) {
          if (!isRef(value)) {
            out[responseKey] = value;
            continue;
          }
          const linked = this.readSelectionSet(value.__ref, selection.selectionSet, fragments, variables, dependencies, ctx);
          if (!linked.hit && this.isStrict()) return { value: undefined, hit: false };
          out[responseKey] = linked.value == null ? null : linked.value;
          continue;
        }
        const list: unknown[] = [];
        for (const item of value) {
          if (item == null) {
            list.push(null);
            continue;
          }
          if (!isRef(item)) {
            list.push(item);
            continue;
          }
          const linked = this.readSelectionSet(item.__ref, selection.selectionSet, fragments, variables, dependencies, ctx);
          if (!linked.hit && this.isStrict()) return { value: undefined, hit: false };
          list.push(linked.value == null ? null : linked.value);
        }
        out[responseKey] = list;
        continue;
      }
      let fragment: InlineFragmentNode | FragmentDefinitionNode | undefined;
      if (selection.kind === Kind.INLINE_FRAGMENT) fragment = selection;
      else if (selection.kind === Kind.FRAGMENT_SPREAD) fragment = fragments.get(selection.name.value);
      if (!fragment) continue;
      if (!shouldIncludeCached(fragment, variables, ctx)) continue;
      if (!matchesTypeCondition(this.getEntityTypename(entityKey, record), fragment.typeCondition?.name.value, this.opts.possibleTypes)) {
        continue;
      }
      const nested = this.readSelectionSet(entityKey, fragment.selectionSet, fragments, variables, dependencies, ctx);
      if (!nested.hit && this.isStrict()) return { value: undefined, hit: false };
      Object.assign(out, nested.value);
    }
    return { value: out, hit: true };
  }

  isStrict() {
    return this.opts.strict === true;
  }

  /** 原 getEntityTypename：记录里的 __typename；没有就取 key 冒号前的部分（根实体就是 key 本身） */
  getEntityTypename(entityKey: string, record: FieldRecord): string {
    const typename = record.get('__typename');
    if (typeof typename === 'string') return typename;
    return entityKey.includes(':') ? entityKey.slice(0, entityKey.indexOf(':')) : entityKey;
  }
}

// ---------------------------------------------------------------------------
// exchange（#14722 / #29550 / #37711–#37716 / #42056–#42065 / #43475）

/** shouldCacheOperation 没配或返回 null / undefined 时算「要缓存」 */
function shouldCache(opts: FastCacheConfig, operation: Operation) {
  if (opts.shouldCacheOperation == null) return true;
  const decision = opts.shouldCacheOperation(operation);
  return decision != null ? decision : true;
}

export function fastCacheExchange(opts: FastCacheConfig = {}): Exchange {
  const store = new EntityStore(opts);
  // 原 #14722：updates 回调里只读用的门面（写入走 applyMutationUpdate 里带受影响集合的版本）
  const facade = {
    keyOfEntity: (entity: unknown) => store.keyOfEntity(entity),
    readFieldByKey: (entityKey: string, fieldKey: string) => store.readFieldByKey(entityKey, fieldKey),
    invalidateEntity: (entity: unknown) => store.invalidateEntity(entity),
    removeEntity: (entity: unknown) => store.removeEntity(entity),
    writeField: (entity: unknown, fieldKey: string, value: unknown) => store.writeField(entity, fieldKey, value),
    writeFieldByKey: (entityKey: string, fieldKey: string, value: unknown) => store.writeFieldByKey(entityKey, fieldKey, value),
    writeEntityByKey: (entityKey: string, fields: Record<string, unknown>) => store.writeEntityByKey(entityKey, fields),
    writeEntity: (entity: unknown, fields: Record<string, unknown>) => store.writeEntity(entity, fields),
  };

  return ({ client, forward }) => {
    const { source: reexecuted$, next: reexecute } = makeSubject<Operation>();
    /** 内部 cache-only 重跑登记的次数：重跑结果没变就不再往下发 */
    const internalBroadcasts = new Map<number, number>();
    /** 同一个 operation 对象只读一次（缓存分支与转发分支共用） */
    const readResults = new WeakMap<Operation, ReadResult>();
    /** 已转发、还没等到网络结果的查询 key（本版新增，见文件头「重复分发」） */
    const inFlightQueries = new Set<number>();
    /** 查询 key → 最近一次拿到网络结果的时间 */
    const lastNetworkResultAt = new Map<number, number>();
    /** 同一个 operation 对象只判一次要不要打网络（缓存分支与转发分支共用，缓存分支先跑） */
    const networkDecisions = new WeakMap<Operation, NetworkDecision>();

    const markInternalCacheBroadcast = (key: number) => {
      internalBroadcasts.set(key, (internalBroadcasts.get(key) ?? 0) + 1);
    };

    const consumeInternalCacheBroadcast = (key: number) => {
      const count = internalBroadcasts.get(key) ?? 0;
      if (count <= 0) return false;
      if (count === 1) internalBroadcasts.delete(key);
      else internalBroadcasts.set(key, count - 1);
      return true;
    };

    const readOnce = (operation: Operation) => {
      let result = readResults.get(operation);
      if (result == null) {
        result = store.readQuery(operation);
        readResults.set(operation, result);
      }
      return result;
    };

    /**
     * 本版新增：cache-first / cache-and-network 的这次分发要不要打网络（见文件头「重复分发」）。
     * 'network'：照常（cache-first 还要看缓存命中没有）；'inflight'：同一查询的请求在途；'fresh'：刚拿到过网络结果、缓存命中
     */
    const networkDecision = (operation: Operation): NetworkDecision => {
      let decision = networkDecisions.get(operation);
      if (decision == null) {
        const policy = operation.context.requestPolicy;
        if (policy !== 'cache-first' && policy !== 'cache-and-network') decision = 'network';
        else if (inFlightQueries.has(operation.key)) decision = 'inflight';
        else if (policy === 'cache-and-network' && isFresh(operation.key) && readOnce(operation).hit) decision = 'fresh';
        else decision = 'network';
        networkDecisions.set(operation, decision);
      }
      return decision;
    };

    const isFresh = (key: number) => {
      const at = lastNetworkResultAt.get(key);
      return at != null && Date.now() - at < (opts.redispatchFreshMs ?? REDISPATCH_FRESH_MS);
    };

    /** 原 reexecuteAffectedQueries：受影响的活跃查询以 cache-only 重新发起（参考版各调用点传的都是 cache-only） */
    const reexecuteAffectedQueries = (entities: Iterable<string>, sourceKey: number) => {
      for (const key of store.affectedByEntities(entities, sourceKey)) {
        if (!store.isQueryOperationActive(key)) continue;
        const snapshot = store.getSnapshot(key);
        if (!snapshot) continue;
        store.invalidateQueryResult(key);
        markInternalCacheBroadcast(key);
        reexecute(
          client.createRequestOperation('query', createRequest(snapshot.query, snapshot.variables ?? undefined), {
            requestPolicy: 'cache-only',
          }),
        );
      }
    };

    /** 原 applyMutationUpdate：跑 opts.updates[字段 key](cache, variables, 字段值, operation) */
    const applyMutationUpdate = (operation: Operation, data: unknown, affected: Set<string>, layer?: OptimisticFieldSnapshot) => {
      const info = getMutationFieldInfo(operation);
      const handler = info ? opts.updates?.[info.key] : undefined;
      if (!info || !handler) return;
      const cache: FastCacheApi = {
        keyOfEntity: facade.keyOfEntity,
        readFieldByKey: facade.readFieldByKey,
        invalidateEntity: (entity) => store.invalidateEntityInto(entity, affected),
        removeEntity: (entity) => store.removeEntityInto(entity, affected, layer),
        writeField: (entity, fieldKey, value) => store.writeFieldInto(entity, fieldKey, value, affected, layer),
        writeFieldByKey: (entityKey, fieldKey, value) => store.writeFieldByKeyInto(entityKey, fieldKey, value, affected, layer),
        writeEntity: (entity, fields) => store.writeEntityInto(entity, fields, affected, layer),
        writeEntityByKey: (entityKey, fields) => store.writeEntityByKeyInto(entityKey, fields, affected, layer),
      };
      const fieldValue =
        info.groupField !== info.field ? getObjectField(getObjectField(data, info.groupResponseKey), info.responseKey) : getObjectField(data, info.responseKey);
      handler(cache, operation.variables as Variables, fieldValue, operation);
    };

    /** 原 applyNetworkResult（tap 在转发结果上） */
    const applyNetworkResult = (result: OperationResult) => {
      const { operation } = result;
      if (!shouldCache(opts, operation)) return;
      if (operation.kind === 'query') {
        if (!result.hasNext) inFlightQueries.delete(operation.key);
        if (result.data) lastNetworkResultAt.set(operation.key, Date.now());
      }
      const affected = new Set<string>();
      let handlerInfo: MutationFieldInfo | null = null;
      if (operation.kind === 'mutation') {
        const info = getMutationFieldInfo(operation);
        if (info && opts.updates?.[info.key]) handlerInfo = info;
        addAll(affected, store.clearOptimistic(operation.key));
      }
      // 有 updates 处理的 mutation 不按选择集写回（交给 updates），其余结果照选择集写
      if (result.data && (operation.kind !== 'mutation' || handlerInfo == null)) {
        if (operation.kind === 'query') store.cacheQueryResult(operation.key, result.data);
        addAll(affected, store.writeQuery(operation, result.data));
      }
      if (operation.kind === 'mutation') applyMutationUpdate(operation, result.data, affected);
      if (affected.size > 0 && (operation.kind === 'mutation' || operation.kind === 'subscription')) {
        reexecuteAffectedQueries(affected, operation.key);
      }
    };

    /** 原 #42064：缓存分支，命中就从缓存发结果 */
    const resultFromCache = (operation: Operation) => {
      store.activateQueryOperation(operation.key);
      const isInternalBroadcast = operation.context.requestPolicy === 'cache-only' && consumeInternalCacheBroadcast(operation.key);
      const read = readOnce(operation);
      if (!read.hit) return empty;
      const cached = store.cacheQueryResult(operation.key, read.data);
      if (isInternalBroadcast && !cached.changed) return empty;
      const policy = operation.context.requestPolicy;
      const result = {
        operation,
        data: cached.data,
        // 本版：cache-and-network 因为刚拿到过网络结果而不再打网络时（'fresh'），这份缓存结果就是新的，不标 stale
        stale: policy === 'network-only' || (policy === 'cache-and-network' && networkDecision(operation) !== 'fresh'),
        hasNext: false,
      } as unknown as OperationResult;
      const snapshot = store.getSnapshot(operation.key);
      if (snapshot == null || snapshot.dependencies !== read.dependencies) {
        store.registerDependencies(operation, read.dependencies);
      }
      return fromValue(result);
    };

    /** 原 #42065：哪些操作往下转发 */
    const shouldForward = (operation: Operation) => {
      if (operation.kind === 'teardown') {
        store.deactivateQueryOperation(operation.key);
        // 订阅都退了，在途的网络请求随 teardown 取消：下次分发要重新打网络
        inFlightQueries.delete(operation.key);
        return true;
      }
      if (operation.kind === 'mutation') {
        const info = getMutationFieldInfo(operation);
        if (!info) return true;
        const optimistic = opts.optimistic?.[info.key];
        if (!optimistic) return true;
        if (!store.hasActiveQueryOperations()) return true;
        const value = optimistic(operation.variables as Variables, operation);
        if (value === undefined) return true;
        const data = info.groupField !== info.field ? { [info.groupResponseKey]: { [info.responseKey]: value } } : { [info.responseKey]: value };
        const affected =
          opts.updates?.[info.key] == null
            ? store.applyOptimistic(operation, data)
            : store.applyOptimisticEffects(operation.key, (layer) => {
                const effects = new Set<string>();
                applyMutationUpdate(operation, data, effects, layer);
                return effects;
              });
        if (affected.size > 0) reexecuteAffectedQueries(affected, operation.key);
        return true;
      }
      if (operation.kind === 'query') {
        if (!shouldCache(opts, operation)) return true;
        const policy = operation.context.requestPolicy;
        if (policy === 'cache-only') return false;
        // 本版：同一查询在途 / 刚拿到过网络结果时不再转发（见文件头「重复分发」）；network-only 照常转发
        if (policy !== 'network-only' && networkDecision(operation) !== 'network') return false;
        if (policy === 'cache-first' && readOnce(operation).hit) return false;
        inFlightQueries.add(operation.key);
        return true;
      }
      return true;
    };

    return (operations$) => {
      const shared$ = share(merge([operations$, reexecuted$]));
      const cacheResults$ = pipe(
        shared$,
        filter((operation) => operation.kind === 'query'),
        filter((operation) => shouldCache(opts, operation)),
        mergeMap(resultFromCache),
      );
      const forwarded$ = pipe(shared$, filter(shouldForward));
      return merge([cacheResults$, pipe(forward(forwarded$), tap(applyNetworkResult))]);
    };
  };
}
