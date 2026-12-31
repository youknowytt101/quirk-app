/** 信息流的评论弹窗开着哪条（弹窗本身见 element/comments/CommentSheetHost）；单独放这里的原因同 postMenuStore */
import { createStore } from '@quirk/core/createStore';

export const useCommentSheetStore = createStore<{ elementId: string | null }>(() => ({ elementId: null }));

export function openCommentSheet(elementId: string) {
  useCommentSheetStore.setState({ elementId });
}
