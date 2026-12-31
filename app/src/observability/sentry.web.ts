/**
 * 错误上报的网页版（接口同 sentry.ts）。SDK 有 1.4 MB（压缩后三百多 KB），以前在主包里、排在首屏前面下；
 * 现在单独一块，页面开起来几秒后空闲时再下，在那之前出了错就立刻下来报。
 */
import { APP_ENV } from '@quirk/core/dataSource';

import { scheduleIdle } from '../utils/idleCallback';
import { scrubBreadcrumb } from './scrubBreadcrumb';

type Sentry = typeof import('@sentry/browser');

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
/** 首屏的图片和代码块先下 */
const LOAD_AFTER_MS = 5_000;

export const sentryEnabled = !__DEV__ && !!dsn;

let loading: Promise<Sentry> | null = null;

function load(): Promise<Sentry> {
  loading ??= import('@sentry/browser').then(
    (sentry) => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      sentry.init({ dsn, environment: APP_ENV, tracesSampleRate: 0, beforeBreadcrumb: scrubBreadcrumb });
      return sentry;
    },
    (error: unknown) => {
      // 断网没下到：下次出错再试
      loading = null;
      throw error;
    },
  );
  return loading;
}

function send(report: (sentry: Sentry) => void) {
  if (sentryEnabled) void load().then(report, () => undefined);
}

// SDK 到之前的未捕获错误自己接，到了以后由它的全局处理接管
function onError(event: ErrorEvent) {
  const error: unknown = event.error ?? event.message;
  send((sentry) => sentry.captureException(error));
}
function onRejection(event: PromiseRejectionEvent) {
  const reason: unknown = event.reason;
  send((sentry) => sentry.captureException(reason));
}

if (sentryEnabled) {
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  setTimeout(() => scheduleIdle(() => void load().catch(() => undefined)), LOAD_AFTER_MS);
}

export function captureError(error: unknown, where: string, extra?: Record<string, unknown>): void {
  send((sentry) => sentry.captureException(error, { tags: { where }, extra }));
}

export function captureRequestError(error: Error, tags: { operation: string; kind: string; code: string }): void {
  send((sentry) => sentry.captureException(error, { tags: { where: 'request', ...tags }, fingerprint: ['request', tags.operation, tags.code] }));
}

export function captureWarning(message: string, details: { tags: Record<string, string>; extra: Record<string, unknown> }): void {
  send((sentry) => sentry.captureMessage(message, { level: 'warning', tags: details.tags, extra: details.extra }));
}
