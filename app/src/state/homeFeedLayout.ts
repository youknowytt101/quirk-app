/**
 * 首页信息流布局（本版新增，参考版没有对应模块；2026-12-17 用户要求：做两种首页结构；切换 2026-12-22 从侧边栏搬到 设置 → 首页样式 和首页帖子「…」菜单，游客进不了设置，仍在侧边栏切）：两列瀑布流 / 单列时间线（照 X 首页，features/timeline）。
 * 推荐 / 关注 / #话题 一起换。跟账号走（`user_profiles.home_feed_layout`，HomeChannels 里的 feedLayout），存法见 state/accountPreference。
 */
import { DEFAULT_HOME_FEED_LAYOUT, type HomeFeedLayout } from '@quirk/data/models/timeline';
import { saveHomeFeedLayout } from '@quirk/data/queries/feedLayouts';
import { createAccountPreference } from './accountPreference';

export const homeFeedLayout = createAccountPreference<HomeFeedLayout>({
  storageId: 'home-feed-layout',
  key: 'layout',
  values: ['masonry', 'timeline'],
  fallback: DEFAULT_HOME_FEED_LAYOUT,
  save: saveHomeFeedLayout,
});

export const useHomeFeedLayout = homeFeedLayout.use;
export const setHomeFeedLayout = homeFeedLayout.set;
