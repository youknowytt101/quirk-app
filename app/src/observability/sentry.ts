/**
 * 错误上报（Sentry，执行清单 P0-7）。在 index.ts 最先 import，越早越能接住启动阶段的崩溃。
 *
 * - 只在发布包（非 __DEV__）且配了 EXPO_PUBLIC_SENTRY_DSN 时启用；开发包、单测里什么都不做。
 * - 自动接住：JS 未捕获异常 / 未处理的 Promise 拒绝、原生崩溃（Java / NDK）、ANR。
 * - 只报错误，不开性能追踪、不截屏、不录屏；不带 IP 等个人数据（sendDefaultPii 默认 false）。
 * - 没加 Expo 配置插件 @sentry/react-native/expo：它会在 release 构建时上传 sourcemap，要 SENTRY_AUTH_TOKEN，
 *   还会改 app.json 触发完整 prebuild。所以现在的堆栈是 Hermes 字节码位置，要可读堆栈时再加插件 + token。
 */
import * as Sentry from '@sentry/react-native';

import { APP_ENV } from '@quirk/core/dataSource';

import { scrubBreadcrumb } from './scrubBreadcrumb';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const sentryEnabled = !__DEV__ && !!dsn;

if (sentryEnabled) {
  Sentry.init({
    dsn,
    environment: APP_ENV,
    tracesSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

/** 手动上报一个被业务吞掉的错误；没启用时是空操作 */
export function captureError(error: unknown, where: string, extra?: Record<string, unknown>): void {
  if (sentryEnabled) Sentry.captureException(error, { tags: { where }, extra });
}

/** 上报一次请求失败，按「操作 + 错误码」归组（错误文案和堆栈都差不多，默认归组会混在一起） */
export function captureRequestError(error: Error, tags: { operation: string; kind: string; code: string }): void {
  if (sentryEnabled) Sentry.captureException(error, { tags: { where: 'request', ...tags }, fingerprint: ['request', tags.operation, tags.code] });
}

/** 上报一条不是异常的事件（警告级别），按 message 归组，tags 用来筛选，extra 放明细；没启用时是空操作 */
export function captureWarning(message: string, details: { tags: Record<string, string>; extra: Record<string, unknown> }): void {
  if (sentryEnabled) Sentry.captureMessage(message, { level: 'warning', tags: details.tags, extra: details.extra });
}
