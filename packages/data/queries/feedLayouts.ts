/**
 * 信息流样式写回账号：首页布局、看主页「帖子」的样式（2026-12-22）。首页布局（本版新增，参考版没有对应模块；2026-12-17 用户要求侧边栏切换、跟账号走）。
 * 读在 HomeChannels 里一起下发（repositories.account.getHomeChannels 的 feedLayout），写走这里；
 * 本机缓存和乐观更新在 app/src/state/accountPreference.ts。
 */
import { SetHomeFeedLayoutDocument, SetProfileFeedLayoutDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import type { HomeFeedLayout, ProfileFeedLayout } from '../models/timeline';

export async function saveHomeFeedLayout(layout: HomeFeedLayout): Promise<void> {
  await gql(SetHomeFeedLayoutDocument, { layout: layout === 'timeline' ? 'TIMELINE' : 'MASONRY' });
}

export async function saveProfileFeedLayout(layout: ProfileFeedLayout): Promise<void> {
  await gql(SetProfileFeedLayoutDocument, { layout: layout.toUpperCase() });
}
