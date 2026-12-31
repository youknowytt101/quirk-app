/**
 * 【本版新增 2026-12-23】请求失败统一上报的唯一出口。页面上很多请求失败是静默处理的（`.catch(() => {})`），
 * 线上接口坏了没人知道，所以在请求层报一次，页面不用各写各的。
 *
 * 只报「不该发生」的：服务端内部错误、5xx、查询和服务端对不上。断网、超时、登录失效、没权限、找不到、
 * 校验不过、限流、维护都是正常情况，不报。同一个操作同一种错误一次启动只报一次，免得服务端一坏就刷屏。
 * 宿主接到错误追踪（app/src/platform/hostBindings.ts）；没接时什么都不做。
 */
import type { Exchange } from '@urql/core';
import { pipe, tap } from 'wonka';

import { toApiError } from '../api/apiError';
import { toAppError } from '../appError';
import { operationName } from './operationName';

export type RequestErrorReport = { error: Error; operation: string; kind: 'query' | 'mutation'; code: string };

let handler: ((report: RequestErrorReport) => void) | null = null;
const reported = new Set<string>();

export function setRequestErrorHandler(next: ((report: RequestErrorReport) => void) | null) {
  handler = next;
  reported.clear();
}

/** 该报的返回错误码（没有码的给 HTTP 状态或 UNKNOWN），正常情况返回 null */
export function reportableCode(error: unknown): string | null {
  const apiError = toApiError(error);
  const appError = toAppError(apiError);
  if (appError.kind !== 'server') return null;
  return appError.code ?? (apiError.kind === 'http' ? `HTTP_${apiError.status}` : 'UNKNOWN');
}

export const requestErrorExchange: Exchange =
  ({ forward }) =>
  (ops$) =>
    pipe(
      forward(ops$),
      tap(({ error, operation }) => {
        if (!error || !handler || (operation.kind !== 'query' && operation.kind !== 'mutation')) return;
        const code = reportableCode(error);
        if (code == null) return;
        const name = operationName(operation);
        const key = `${name}:${code}`;
        if (reported.has(key)) return;
        reported.add(key);
        handler({ error, operation: name, kind: operation.kind, code });
      }),
    );
