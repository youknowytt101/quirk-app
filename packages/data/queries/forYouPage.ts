/**
 * For You 分页的数据部分（2026-12-05 从 features/home/useForYouFeed.ts 拆出来：页面不直接碰 Document / mappers）。
 * 补货状态机、持久化首屏、图片预热这些留在 useForYouFeed（它们是首页的行为）。
 */
import { checkForYouFeedReady } from '../api/ApiContentRepositories';
import { ForYouDetailedDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import { requireViewerId, type ElementTileDto, type ForYouDetailedData } from '../api/mappers';
import type { ForYouReadyResult } from '../models/feed';
import { createEmptyPagePreservingListMerger } from './listMergers';

export { mapElementTile, type ElementTileDto, type ForYouDetailedData } from '../api/mappers';

export const FOR_YOU_DOCUMENT = ForYouDetailedDocument;

/** 原 _temp2（getForYouFeedElement 多挂的 slateId 已在 element 上） */
export const getForYouItems = (data: ForYouDetailedData | null | undefined): ElementTileDto[] => data?.forYou?.items.map((item) => item.element) ?? [];
/** 原 _temp3 */
export const getForYouNextCursor = (data: ForYouDetailedData | null | undefined) => data?.forYou?.meta?.nextPageCursor;
export const mergeForYouData = createEmptyPagePreservingListMerger<ForYouDetailedData>('forYou');

/**
 * 首次进 For You 前的就绪检查（m2760 ensureForYouFeedReady）：拉推荐配置，缺话题 / 需要配置时先回调 onRepairing 再自动修复
 * （本版的修复步骤见 checkForYouFeedReady 的 KI-04 说明，暂不调 onRepairing）。m3458 useEnsureForYouFeedReady 据此驱动 m3463 守卫态。
 * 2026-12-11 从 repositories.feed 挪到这里（数据层新入口）。async：没登录也没有游客身份时 requireViewerId 的报错变成 rejected promise
 * 交给调用方的失败分支，不能同步抛出（网页版刷新时首页还挂着、登录态已清，effect 里同步抛出成了未捕获异常）。
 */
export async function ensureForYouFeedReady(_onRepairing: () => void): Promise<ForYouReadyResult> {
  return checkForYouFeedReady((document, variables) => gql(document, variables), requireViewerId());
}
