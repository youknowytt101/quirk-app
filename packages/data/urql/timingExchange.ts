/**
 * 【本版新增】请求计时（基础设施优化议案 B-04：抓首页请求瀑布）。只在开发包、并且 EXPO_PUBLIC_REQUEST_TIMING=1 时启用，
 * 生产包恒为透传。放在网络末端最前面（缓存没命中、真要发网络的请求才经过），每个请求打一行：
 *   [timing] +发出ms → +返回ms（耗时ms）操作名 [query|mutation] 错误?
 * 时间相对 JS 包开始执行（本模块第一次被加载时），用来看首屏请求是并发发出还是一个等一个。
 */
import type { Exchange } from '@urql/core';
import { map, pipe, tap } from 'wonka';

import { IS_PRODUCTION } from '@quirk/core/dataSource';
import { operationName } from './operationName';

const ENABLED = !IS_PRODUCTION && process.env.EXPO_PUBLIC_REQUEST_TIMING === '1';
const T0 = Date.now();

export const timingExchange: Exchange = ({ forward }) => {
  if (!ENABLED) return (ops$) => forward(ops$);
  const started = new Map<number, number>();
  return (ops$) =>
    pipe(
      ops$,
      tap((op) => {
        if (op.kind === 'query' || op.kind === 'mutation') started.set(op.key, Date.now());
      }),
      forward,
      map((result) => {
        const t = started.get(result.operation.key);
        if (t != null) {
          started.delete(result.operation.key);
          const end = Date.now();
          const err = result.error ? ` 错误 ${result.error.message.slice(0, 60)} 变量 ${JSON.stringify(result.operation.variables).slice(0, 200)}` : '';
          console.log(`[timing] +${t - T0} → +${end - T0}（${end - t}ms）${operationName(result.operation)} [${result.operation.kind}]${err}`);
        }
        return result;
      }),
    );
};
