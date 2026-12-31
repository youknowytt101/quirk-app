/**
 * 时间线卡片的样式开关（本版新增，参考版没有对应模块；2026-12-21 用户定）：底部显示互动按钮（评论 / 收藏 / 分享）/ 不显示的干净样式。
 * 在帖子「…」弹窗里切，三个流的所有卡片一起换；默认干净。
 * 存在本机 `preferences` 实例（同 state/preferences.ts），冷启后保持上次的选择。
 */
import { createStore } from '@quirk/core/createStore';
import { getStorage } from '@quirk/core/storage';

const storage = getStorage('preferences');
const KEY = 'timelinePostActions';

const usePostActionsStore = createStore<{ shown: boolean }>(() => ({ shown: storage.getBoolean(KEY) === true }));

export const usePostActionsShown = () => usePostActionsStore((s) => s.shown);

export function togglePostActions() {
  const shown = !usePostActionsStore.getState().shown;
  storage.set(KEY, shown);
  usePostActionsStore.setState({ shown });
}
