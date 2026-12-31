/**
 * 瀑布流加载指标上报（2026-12-12，【本版新增】参考版无对应）。调用方是 app 的 features/shared/tiles/feedLoadMetrics.ts
 * （模块级攒批、切后台时也要发，所以是普通函数不是钩子）；服务端 server/src/graphql/clientMetricsSchema.ts。
 */
import { ReportFeedLoadDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import type { FeedLoadReport } from '../models/interactions';

export async function reportFeedLoad(report: FeedLoadReport): Promise<void> {
  await gql<{ clientMetrics: { reportFeedLoad: { success: boolean } } }>(ReportFeedLoadDocument, { input: report });
}
