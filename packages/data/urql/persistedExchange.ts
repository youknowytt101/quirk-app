/**
 * 【本版新增】persisted documents 只发哈希（KI-77①；服务端 server/src/graphql/persisted.ts）。
 *
 * 生产包里，操作名在 PERSISTED_HASHES（server 的 `npm run documents:manifest` 生成）里的查询 / 变更，
 * 带上 `extensions.persistedQuery.sha256Hash`；urql 的 fetchExchange 见到 persistedQuery（且没有 miss）就不发 query 全文。
 * 开发包照旧发全文：改了 Document 没重新生成清单时，只发哈希会让服务端换回旧的全文，静默跑旧查询。
 * 令牌刷新直发（api/transport）不经过这里，照旧发全文，服务端 enforce 时按清单比对全文。
 */
import { mapExchange, type Exchange, type Operation } from '@urql/core';

import { PERSISTED_HASHES } from '../api/persistedHashes';
import { getOperationName } from './authRules';

export function withPersistedHash(operation: Operation, hashes: Readonly<Record<string, string>> = PERSISTED_HASHES): Operation {
  if (operation.kind !== 'query' && operation.kind !== 'mutation') return operation;
  const name = getOperationName(operation);
  const hash = name != null ? hashes[name] : undefined;
  if (hash == null) return operation;
  return {
    ...operation,
    extensions: { ...operation.extensions, persistedQuery: { version: 1, sha256Hash: hash } },
  };
}

export const persistedExchange = (enabled: boolean): Exchange =>
  mapExchange({ onOperation: (operation) => (enabled ? withPersistedHash(operation) : operation) });
