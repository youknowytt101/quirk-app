/**
 * 请求风暴报警（2026-12-24）：同一个操作短时间内反复发，多半是页面陷进「拉到数据 → 渲染 → 又拉」的循环。
 * 当天就出过一次：积分页聚焦回调每次渲染都换引用，一秒十一次请求，一天两万多次，页面上看不出异常，翻服务端日志才发现。
 * 只报警不拦截：拦了页面会缺数据，比多发几次更糟。同一个操作一次启动只报一次；宿主接到错误追踪（app/src/platform/hostBindings.ts）。
 */
import type { Exchange } from '@urql/core';
import { pipe, tap } from 'wonka';

import { operationName } from './operationName';

/** 窗口里发到这么多次算风暴：快速滑动时每张图一次的查询也到不了这个数 */
export const STORM_COUNT = 40;
export const STORM_WINDOW_MS = 10_000;

export type RequestStormReport = { operation: string; count: number; windowMs: number };

let handler: ((report: RequestStormReport) => void) | null = null;
const windows = new Map<string, { startedAt: number; count: number }>();
const reported = new Set<string>();

export function setRequestStormHandler(next: ((report: RequestStormReport) => void) | null) {
  handler = next;
  windows.clear();
  reported.clear();
}

export const requestStormExchange: Exchange =
  ({ forward }) =>
  (ops$) =>
    forward(
      pipe(
        ops$,
        tap((operation) => {
          if (!handler || (operation.kind !== 'query' && operation.kind !== 'mutation')) return;
          const name = operationName(operation);
          if (reported.has(name)) return;
          const now = Date.now();
          const current = windows.get(name);
          if (current == null || now - current.startedAt >= STORM_WINDOW_MS) {
            windows.set(name, { startedAt: now, count: 1 });
            return;
          }
          current.count += 1;
          if (current.count < STORM_COUNT) return;
          reported.add(name);
          windows.delete(name);
          handler({ operation: name, count: STORM_COUNT, windowMs: now - current.startedAt });
        }),
      ),
    );
