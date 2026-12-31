/**
 * 【本版新增 2026-12-23】上报设备侧被业务吞掉的错误（转码、存相册、推送登记、读通讯录、上传任务）。
 * - 请求失败（ApiError）不在这里报：数据层统一报过了（@quirk/data/urql/requestErrorExchange）
 * - 断网、超时、取消是正常情况，不报
 */
import { ApiError } from '@quirk/data';

import { captureError } from './sentry';

const EXPECTED = /network|internet|connect|timed? ?out|unreachable|resolve host|abort|cancel/i;

export function reportDeviceError(error: unknown, where: string): void {
  if (error instanceof ApiError) return;
  if (EXPECTED.test(error instanceof Error ? `${error.name} ${error.message}` : String(error))) return;
  captureError(error, where);
}
