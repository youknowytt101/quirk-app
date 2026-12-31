/**
 * 帖子「…」菜单开着哪条、换到哪页（菜单本身见 element/post/PostMenu）。
 * 单独放这里：时间线卡片只调 openPostMenu，不引用帖子页，帖子页下面的相似推荐才能用时间线卡片。
 */
import { createStore } from '@quirk/core/createStore';
import type { FeedElement } from '@quirk/data';
import type { TimelineCard } from '@quirk/data/models/timeline';

type Author = TimelineCard['author'];
/** 弹窗里换到的页；作者在点的时候记下：登录进来后卡片数据会作废重取 */
export type PostMenuPage =
  { kind: 'block' | 'deleteUser'; author: Author } | { kind: 'deletePost'; author: Author | null } | { kind: 'report' } | { kind: 'more' } | { kind: 'remove' };

type PostMenuState = {
  target: FeedElement | null;
  /** 收起时留着不清：收起动画里还要画着；下次打开从菜单开始 */
  page: PostMenuPage | null;
  /** 作者那一列展开着（换页回来还在） */
  authorOpen: boolean;
  /** 从下一页退回来的 */
  cameBack: boolean;
};
export const usePostMenuStore = createStore<PostMenuState>(() => ({ target: null, page: null, authorOpen: false, cameBack: false }));

export function openPostMenu(element: FeedElement) {
  usePostMenuStore.setState({ target: element, page: null, authorOpen: false, cameBack: false });
}
