/**
 * 缓存用的键与值工具（m1720，hbc 函数 #14771–#14779）。
 * 逐函数照参考版字节码重写，行为（包括边界）保持一致：
 * - makeFieldKey 用 `alias ?? name`（不是 graphcache 的字段名），有参数时追加 `(stableStringify(args))`
 * - defaultKeyOfEntity：keyFields[typename] 可以是函数 / 字段名 / 字段名数组；没配时用 id，再退到 _id
 */
import { Kind, type FieldNode, type ValueNode } from '@0no-co/graphql.web';

export type Variables = Record<string, unknown> | null | undefined;
export type Ref = { __ref: string };
export type KeyFieldsConfig = Record<string, string | string[] | ((value: Record<string, unknown>) => string | null)>;

/** 原 isObjectLike：非空、typeof object、不是数组 */
export function isObjectLike(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** 原 isRef：对象且 __ref 是字符串 */
export function isRef(value: unknown): value is Ref {
  return isObjectLike(value) && typeof value.__ref === 'string';
}

/** 原 getObjectField：只有对象才取字段，否则 undefined */
export function getObjectField(value: unknown, key: string): unknown {
  return isObjectLike(value) ? value[key] : undefined;
}

/** 原 getObjectTypename：对象且 __typename 是字符串才返回 */
export function getObjectTypename(value: unknown): string | undefined {
  if (!isObjectLike(value)) return undefined;
  const typename = value.__typename;
  return typeof typename === 'string' ? typename : undefined;
}

/** 原 toStoredScalarValue：只存 null / string / number / boolean，其余存 null */
export function toStoredScalarValue(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return value;
  return null;
}

/** 原 defaultKeyOfEntity */
export function defaultKeyOfEntity(value: unknown, keyFields?: KeyFieldsConfig | null): string | null {
  if (!isObjectLike(value)) return null;
  const typename = value.__typename;
  if (!typename || typeof typename !== 'string') return null;
  const keyField = keyFields == null ? undefined : keyFields[typename];
  if (typeof keyField === 'function') return keyField(value);
  if (typeof keyField === 'string') {
    const id = value[keyField];
    return id == null ? null : `${typename}:${String(id)}`;
  }
  if (Array.isArray(keyField)) {
    const parts: string[] = [];
    for (const field of keyField) {
      const part = value[field];
      if (part == null) return null;
      parts.push(String(part));
    }
    return `${typename}:${parts.join(':')}`;
  }
  if (value.id != null) return `${typename}:${String(value.id)}`;
  if (value._id != null) return `${typename}:${String(value._id)}`;
  return null;
}

/** 原 valueFromNode：把参数 AST 求值（变量从 variables 取；未知节点 → undefined） */
export function valueFromNode(valueNode: ValueNode, variables: Variables): unknown {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- graphql.web 的 Kind 是宽类型，switch 收窄不了联合类型，这里按 any 取字段
  const node: any = valueNode;
  switch (node.kind) {
    case Kind.NULL:
      return null;
    case Kind.INT:
      return parseInt(node.value, 10);
    case Kind.FLOAT:
      return parseFloat(node.value);
    case Kind.STRING:
    case Kind.ENUM:
    case Kind.BOOLEAN:
      return node.value;
    case Kind.LIST: {
      const out = new Array(node.values.length);
      for (let i = 0; i < node.values.length; i++) out[i] = valueFromNode(node.values[i], variables);
      return out;
    }
    case Kind.OBJECT: {
      const out: Record<string, unknown> = {};
      for (let i = 0; i < node.fields.length; i++) out[node.fields[i].name.value] = valueFromNode(node.fields[i].value, variables);
      return out;
    }
    case Kind.VARIABLE:
      return variables == null ? undefined : variables[node.name.value];
    default:
      return undefined;
  }
}

/** 原 stableStringify：对象键排序；非对象走 JSON.stringify（undefined 拼进字符串时就是 "undefined"） */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    let out = '[';
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out += ',';
      out += stableStringify(value[i]);
    }
    return `${out}]`;
  }
  const keys = Object.keys(value).sort();
  let out = '{';
  for (let i = 0; i < keys.length; i++) {
    if (i > 0) out += ',';
    out += `${JSON.stringify(keys[i])}:${stableStringify((value as Record<string, unknown>)[keys[i]])}`;
  }
  return `${out}}`;
}

/** 原 makeFieldKey：`alias ?? name`，有参数时 `name(stableStringify(args))` */
export function makeFieldKey(field: FieldNode, variables: Variables): string {
  const name = field.alias?.value ?? field.name.value;
  if (!field.arguments || field.arguments.length === 0) return name;
  const args: Record<string, unknown> = {};
  for (let i = 0; i < field.arguments.length; i++) {
    args[field.arguments[i].name.value] = valueFromNode(field.arguments[i].value, variables);
  }
  return `${name}(${stableStringify(args)})`;
}
