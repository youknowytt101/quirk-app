/**
 * 首页频道栏的频道目录和「我的频道」（本版 2026-11-29，参考版没有）。
 * 目录由服务端下发（server content/channels.ts HOME_CHANNELS），App 不写死——以后加频道不用发版 / 热更新；
 * 文案仍在本地 i18n，按 key 映射（features/home/channels.ts channelTitle）。
 */
import type { HomeFeedLayout, ProfileFeedLayout } from './timeline';

export type HomeChannel = {
  key: string;
  /** 常驻：不能删、不能挪，别的也拖不到它前面 */
  fixed: boolean;
};

export type HomeChannels = {
  /** 全部频道（顺序 = 新用户的默认顺序） */
  catalog: HomeChannel[];
  /** 我的频道（有序）；null = 这个账号还没设过，调用方可以把本机的推上去（首次迁移） */
  mine: string[] | null;
  /** 首页信息流布局（2026-12-17）；null = 这个账号还没设过，调用方把本机的推上去（同 mine） */
  feedLayout: HomeFeedLayout | null;
  /** 看主页「帖子」用的样式；null = 没设过 */
  profileLayout: ProfileFeedLayout | null;
};

/**
 * 内置默认目录（服务端 content/channels.ts HOME_CHANNELS 的同一份）：
 * 还没从服务端拿到时先用它渲染（首帧、离线、未登录），拿到之后以服务端为准。
 * 2026-12-05 用户要求去掉 Spotlight 和六个官方频道（穿搭 / 户外 / 校园生活 / 艺术 / 摄影 / 影视），只剩常驻的广场（forYou）、关注
 */
export const DEFAULT_HOME_CHANNELS: readonly HomeChannel[] = [
  { key: 'forYou', fixed: true },
  { key: 'following', fixed: true },
];
