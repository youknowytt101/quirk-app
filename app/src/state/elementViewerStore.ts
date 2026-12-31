/**
 * 点开的那一条（帖子页 / 图片页 / 视频页共用，m2113 useElementViewerStore，zustand，不持久化）。
 * 每次打开生成一个 viewerId，存来源页的格子（进页先拿它画媒体，不等详情）和推荐埋点的来源；页面退出时删掉。
 * 2026-12-24 起不再存来源列表、下标和翻页：图片页是单独的一页，左右只翻这条帖子自己的图；视频页往下是相似视频。
 */
import type { FeedElement } from '@quirk/data';
import { createStore } from '@quirk/core/createStore';

/** 来源页的格子；从通知、分享链接进来的只有 id */
export type ViewerElement = Partial<FeedElement> & { id: string };

/** 原 UserInteractionSource（GraphQL 枚举） */
export type UserInteractionSource = string;
export const USER_INTERACTION_SOURCE_UNSPECIFIED = 'UNSPECIFIED';
export const USER_INTERACTION_SOURCE_CANVAS = 'CANVAS';

export type ElementViewerState = {
  element: ViewerElement;
  userInteractionSource: UserInteractionSource;
  /** 来源页的上下文（相关元素 = 种子 id、合集页 = 合集 id、主页 = 用户 id），打开 / 停留 / 收藏都带上 */
  interactionContextId: string | null;
};

type Store = {
  viewers: Record<string, ElementViewerState>;
  openViewer: (viewerId: string, viewer: ElementViewerState) => void;
  removeViewer: (viewerId: string) => void;
};

/** 原 createElementViewerId：`viewer-<Date.now() 36 进制>-<Math.random() 36 进制 slice(2, 10)>` */
export function createElementViewerId() {
  return `viewer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 有图、有比例的格子才能先画出来；只有 id 的返回 null */
export function drawableSeed(element: ViewerElement | undefined): FeedElement | null {
  return element?.image != null && element.aspectRatio != null && element.mediaCount != null ? (element as FeedElement) : null;
}

export const useElementViewerStore = createStore<Store>((api) => ({
  viewers: {},
  openViewer: (viewerId, viewer) => api.setState((s) => ({ viewers: { ...s.viewers, [viewerId]: viewer } })),
  removeViewer: (viewerId) => {
    const { [viewerId]: removed, ...rest } = api.getState().viewers;
    if (removed) api.setState({ viewers: rest });
  },
}));
