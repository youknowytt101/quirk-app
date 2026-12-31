/**
 * 打开一条内容（m2227 openElementViewer、m2645 useOpenElementViewer）。去哪一页全站一条规则（2026-12-24 用户要求统一）：
 * - 点图片 → 图片页，点视频 → 视频页（同一个路由 ElementMedia，按点的是图还是视频分，features/element/media/MediaScreen）
 * - 点文字 / 链接 / 文章，以及从通知、分享链接进来（手里只有 id）→ 帖子页（ElementsViewer，features/element/post/PostScreen）
 */
import { useStableCallback } from '../utils/useStableCallback';

import type { FeedElement } from '@quirk/data';
import type { ElementViewerSource } from '@quirk/data/models/element';
import { isMediaPost } from '../components/linkElementRules';
import {
  createElementViewerId,
  USER_INTERACTION_SOURCE_UNSPECIFIED,
  useElementViewerStore,
  type UserInteractionSource,
  type ViewerElement,
} from '../state/elementViewerStore';
import { Routes } from './routes';

/** openComments（本版 2026-11-30）：进帖子页就滚到评论（评论通知）；media：进图片页 / 视频页 */
export type ElementViewerNavigateParams = {
  viewerId: string;
  elementId: string;
  source?: ElementViewerSource;
  openComments?: boolean;
  media?: boolean;
};

export type OpenElementViewerOptions = {
  userInteractionSource?: UserInteractionSource;
  /** 推荐 V2 埋点：来源页上下文 id，见 elementViewerStore */
  interactionContextId?: string | null;
  source?: ElementViewerSource;
  /** 不给就按 isMediaPost 定 */
  media?: boolean;
};

export function openElementViewer(
  element: ViewerElement,
  onNavigate: (params: ElementViewerNavigateParams) => void,
  {
    userInteractionSource = USER_INTERACTION_SOURCE_UNSPECIFIED,
    interactionContextId = null,
    source,
    media = isMediaPost(element),
  }: OpenElementViewerOptions = {},
) {
  const viewerId = createElementViewerId();
  useElementViewerStore.getState().openViewer(viewerId, { element, userInteractionSource, interactionContextId });
  requestAnimationFrame(() => onNavigate({ viewerId, elementId: element.id, source, media }));
}

/** 去哪个路由 */
export const elementViewerRouteName = (params: ElementViewerNavigateParams) => (params.media ? Routes.ELEMENT_MEDIA : Routes.ELEMENTS_VIEWER);

/** 路由参数（没有的不写，地址栏和导航状态里不留空值） */
export function elementViewerRouteParams({ viewerId, elementId, source, openComments }: ElementViewerNavigateParams) {
  return { viewerId, elementId, ...(source ? { source } : null), ...(openComments ? { openComments: true } : null) };
}

export type UseOpenElementViewerInput = Omit<OpenElementViewerOptions, 'media'> & {
  elements: readonly (FeedElement | null | undefined)[];
  onNavigate: (params: ElementViewerNavigateParams) => void;
};

export function useOpenElementViewer({ elements, onNavigate, userInteractionSource, interactionContextId, source }: UseOpenElementViewerInput) {
  // 两个回调引用不变：列表追加下一页时格子不用重渲染
  /** 进帖子页；media：直接进图片页 / 视频页，member 是点中的那张（多张的帖子，组里每张是独立元素） */
  const openById = useStableCallback((id: string, { member, media = false }: { member?: FeedElement; media?: boolean } = {}) => {
    const element = elements.find((el) => el?.id === id);
    if (element == null) return;
    openElementViewer(member ? { ...member, slateId: element.slateId } : element, onNavigate, { userInteractionSource, interactionContextId, source, media });
  });
  /** 点网格里的格子 */
  const openTile = useStableCallback((element: FeedElement) => openById(element.id, { media: isMediaPost(element) }));

  return { openById, openTile };
}
