/**
 * 时间线里点了「不感兴趣」的帖子（本版新增，参考版没有对应模块；2026-12-21，照 X：立刻收成一行，可以撤销）。
 * 「…」菜单和长按收藏面板的「不感兴趣」在时间线布局下都走这里；瀑布流布局照旧只提示。
 *
 * - 先在本机收起，再发请求；失败就放回来并提示。撤销同理，排在前一个请求后面发，免得后发先到
 * - 键带当前看的人：换账号后不沿用。只记在内存里，刷新后服务端不再给它（推荐和关注流都排除标过不感兴趣的）
 */
import i18n from '@quirk/i18n';
import { createStore } from '@quirk/core/createStore';
import { repositories } from '@quirk/data';
import { currentViewerId } from '@quirk/data/state/session';
import { useToastStore } from '../../../state/toastStore';

const useDismissedStore = createStore<{ keys: ReadonlySet<string> }>(() => ({ keys: new Set() }));
/** 每条帖子最近一次请求 */
const requests = new Map<string, Promise<boolean>>();

const keyOf = (elementId: string) => `${currentViewerId()}:${elementId}`;

function setDismissed(key: string, dismissed: boolean) {
  const keys = new Set(useDismissedStore.getState().keys);
  if (dismissed) keys.add(key);
  else keys.delete(key);
  useDismissedStore.setState({ keys });
}

/** 返回成没成功 */
function change(elementId: string, dismissed: boolean): Promise<boolean> {
  const key = keyOf(elementId);
  if (useDismissedStore.getState().keys.has(key) === dismissed) return Promise.resolve(true);
  setDismissed(key, dismissed);
  const request: Promise<boolean> = (requests.get(key) ?? Promise.resolve(true))
    .then(() => (dismissed ? repositories.element.dislike(elementId) : repositories.element.undoDislike(elementId)))
    .then(
      () => true,
      () => {
        // 请求期间又点过（后面还排着一次）：以最后一次为准，这里不回滚
        if (requests.get(key) === request) setDismissed(key, !dismissed);
        useToastStore.getState().showError({ text: i18n.t('errors.pleaseTryAgain') });
        return false;
      },
    )
    .finally(() => {
      if (requests.get(key) === request) requests.delete(key);
    });
  requests.set(key, request);
  return request;
}

export const dismissTimelinePost = (elementId: string) => change(elementId, true);
export const restoreTimelinePost = (elementId: string) => change(elementId, false);

export const isTimelinePostDismissed = (elementId: string) => useDismissedStore.getState().keys.has(keyOf(elementId));
export const useIsTimelinePostDismissed = (elementId: string) => useDismissedStore((s) => s.keys.has(keyOf(elementId)));
export const subscribeDismissedPosts = useDismissedStore.subscribe;
