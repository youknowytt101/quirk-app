/**
 * 看主页「帖子」用的样式（2026-12-22 用户要求）：单列时间线 / 三列瀑布流 / 两列瀑布流。
 * 用户定由看的人选：切一次，看所有主页都用它；跟账号走（`user_profiles.profile_feed_layout`，和首页布局一起在 HomeChannels 里下发，
 * features/home/channels 同步）。
 */
import { DEFAULT_PROFILE_FEED_LAYOUT, PROFILE_FEED_LAYOUTS, type ProfileFeedLayout } from '@quirk/data/models/timeline';
import { saveProfileFeedLayout } from '@quirk/data/queries/feedLayouts';
import { createAccountPreference } from './accountPreference';

export const profileFeedLayout = createAccountPreference<ProfileFeedLayout>({
  storageId: 'profile-feed-layout',
  key: 'layout',
  values: PROFILE_FEED_LAYOUTS,
  fallback: DEFAULT_PROFILE_FEED_LAYOUT,
  save: saveProfileFeedLayout,
});
