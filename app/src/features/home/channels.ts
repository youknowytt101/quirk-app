/**
 * 首页「发现」的频道（2026-11-29 用户要求，照同类产品发现页频道栏）。
 * - 频道目录由服务端下发（`HomeChannels` query → server content/channels.ts `HOME_CHANNELS`），App 不写死：
 *   以后加频道不用发版 / 热更新。拿到之前（首帧、离线、还没同步）用内置的 `DEFAULT_HOME_CHANNELS`
 * - 推荐（key 是 forYou；2026-12-05 用户要求「推荐」改叫「广场」，2026-12-16 又改回「推荐」，2026-12-19 改叫「最新」，作用不变）、关注常驻（FIXED_CHANNELS）：不能删、不能挪，别的也拖不到它们前面；
 *   2026-12-16 用户要求常驻顺序改成 关注 / 漫画 / 推荐（之前 广场 / 漫画 / 关注）；同日漫画挪到底栏探索页（features/discover），首页常驻只剩 关注 / 推荐；
 *   首页默认仍落在推荐（HomeScreen 按 key 找下标）；
 *   其余（频道广场加进来的 #话题）可在管理面板里删掉、长按拖动排序
 *
 * 存哪（2026-11-29 用户要求改成跟账号走，原来只存本机）：
 * - **服务端是真相**：`user_profiles.home_channels`，整列表覆盖（`SetHomeChannels`），写入时服务端再规范化一次
 * - 本机 MMKV（实例 home-channels，键 order = 我的频道、catalog = 频道目录）只当缓存：
 *   首帧直接用本地值渲染，不等网络
 * - `syncHomeChannels()`（进首页时调一次）：服务端有值就覆盖本地；服务端还没有（`mine == null`，老用户 / 新账号）
 *   就把本机这份推上去，算一次迁移。离线 / 未登录静默失败，留着本地
 * - 改动乐观更新：先改本地再发 mutation，失败回滚
 * - 游客（2026-12-13 游客浏览）：只改本机、不发 mutation（不为排频道弹登录）；登录后 syncHomeChannels 再对一次，
 *   账号在服务端还没有频道时把本机这份推上去
 * 推荐 / 关注沿用原来的页（For You feed、关注动态（瀑布流））；#话题频道是服务端频道 feed（channelElements，服务端 content/channels.ts）。
 * 2026-12-05 用户要求去掉 Spotlight 页、六个官方频道（穿搭 / 户外 / 校园生活 / 艺术 / 摄影 / 影视）和面板里的「推荐话题」区；
 * 以前存的这些 key 规范化时丢掉。
 *
 * 社区（server docs/integration/COMMUNITIES.md）：2026-11-30 先做过「加入的社区是频道栏标签」，同日用户定社区整体移到社区标签页，
 * 首页频道栏 / 频道面板不再有社区（以前存的 community:<id> 规范化时丢掉）。
 * 「我加入的社区」原来也缓存在这里（MMKV 键 communities），2026-11-30 起社区标签页改用 community/pinnedCommunities.ts（已置顶 = 已加入，带顺序），这里不再管。
 *
 * 2026-12-03 界面上「频道」曾改叫「话题」，2026-12-05 用户要求改回「频道」。
 *
 * 话题频道（2026-12-04 用户要求）：频道面板的频道广场（TopicSquare）列出全部 #话题（采集来的和用户发的都算），
 * 点了以 `topic:<话题名>` 加进「我的频道」，进去是带这个 #话题 的帖子（服务端 channelElements，推荐引擎排）。
 * 话题频道不在目录里：删掉后回频道广场；最多 MAX_TOPIC_CHANNELS 个（同服务端）。
 */
import { useSyncExternalStore } from 'react';

import { repositories } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';
import { DEFAULT_HOME_CHANNELS, type HomeChannel } from '@quirk/data/models/homeChannels';
import { getStorage, readJson, writeJson } from '@quirk/core/storage';
import { homeFeedLayout } from '../../state/homeFeedLayout';
import { profileFeedLayout } from '../../state/profileFeedLayout';

export const CHANNEL_FOR_YOU = 'forYou';
/** 同 HomePages 的 HOME_FOLLOWING_KEY */
export const CHANNEL_FOLLOWING = 'following';
/**
 * 常驻频道（按这个顺序排在最前，不能删、不能挪）。本地定死：目录里的 fixed 只用来校验，不会变。
 * 2026-12-15 ～ 12-16 这里还有本地常驻的漫画（key comics，不进服务端目录）；挪到探索页后，以前存的 comics 不在目录里，normalize 时丢掉
 */
export const FIXED_CHANNELS: readonly string[] = [CHANNEL_FOLLOWING, CHANNEL_FOR_YOU];
export const isFixedChannel = (key: string) => FIXED_CHANNELS.includes(key);

/** 话题频道 key 前缀（同服务端 content/channels.ts TOPIC_KEY_PREFIX） */
const TOPIC_KEY_PREFIX = 'topic:';
/** 我的频道里最多几个话题频道（同服务端 MAX_TOPIC_CHANNELS） */
const MAX_TOPIC_CHANNELS = 30;
export const topicChannelKey = (topic: string) => `${TOPIC_KEY_PREFIX}${topic}`;
export const isTopicChannel = (key: string) => key.length > TOPIC_KEY_PREFIX.length && key.startsWith(TOPIC_KEY_PREFIX);
export const topicOfChannel = (key: string) => key.slice(TOPIC_KEY_PREFIX.length);
/** 走服务端 channelElements 的：话题频道 */
export const isFeedChannel = isTopicChannel;

/** 频道名的文案 key（只给下面的 channelTitle 用，外面一律用 channelTitle）；目录里以后加的频道按 home.channels.<key> 找 */
function channelTitleKey(key: string): string {
  if (key === CHANNEL_FOR_YOU) return 'home.forYou';
  if (key === CHANNEL_FOLLOWING) return 'home.following';
  return `home.channels.${key}`;
}

const storage = getStorage('home-channels');
const KEY_ORDER = 'order';
const KEY_CATALOG = 'catalog';
// 以前存「推荐频道」的键（2026-12-05 起没有这一区），清掉
storage.remove('others');

/** 当前频道目录（缓存 → 内置默认） */
let catalog: HomeChannel[] = readJson<HomeChannel[]>(storage, KEY_CATALOG) ?? [...DEFAULT_HOME_CHANNELS];
const catalogKeys = () => catalog.map((c) => c.key);

/**
 * 频道显示名（全工程唯一出口：频道栏、频道面板都用它）；话题频道直接显示话题名，不加 #（2026-12-11 用户要求）。
 * topicLabel：话题名 → 显示的词（2026-12-15 热门关键词开着译文时分类栏、已置顶也显示译文，topicTranslationPrefs useTopicLabels）
 */
export function channelTitle(key: string, t: (k: string) => string, topicLabel?: (topic: string) => string): string {
  if (isTopicChannel(key)) return topicLabel != null ? topicLabel(topicOfChannel(key)) : topicOfChannel(key);
  return t(channelTitleKey(key));
}

/** 存的顺序 → 合法的我的频道：去掉目录里没有的（含以前存的社区标签；话题频道留着，最多 MAX_TOPIC_CHANNELS 个），去重，常驻频道按固定顺序放最前 */
function normalize(saved: string[] | undefined | null): string[] {
  const all = catalogKeys();
  let topics = 0;
  const known = [...new Set((saved ?? all).filter((k) => !isFixedChannel(k) && (all.includes(k) || (isTopicChannel(k) && ++topics <= MAX_TOPIC_CHANNELS))))];
  return [...FIXED_CHANNELS, ...known];
}

let mine = normalize(readJson<string[]>(storage, KEY_ORDER));
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const isSignedIn = () => useSessionStore.getState().status === 'signedIn';

/** 写本地缓存 + 通知（不碰服务端） */
function applyMine(next: string[]) {
  mine = normalize(next);
  writeJson(storage, KEY_ORDER, mine);
  emit();
}

/**
 * 改我的频道。本地先改（乐观），再整列表覆盖到服务端；服务端规范化后不一样就以它为准，失败回滚
 */
function setMine(next: string[]) {
  const prevMine = mine;
  applyMine(next);
  if (!isSignedIn()) return;
  const sent = mine;
  void repositories.account
    .setHomeChannels(sent)
    .then((server) => {
      // 先规范化再比：服务端返回的顺序可能和本地规范化后的写法不同
      if (normalize(server).join('|') !== sent.join('|')) applyMine(server);
    })
    .catch(() => applyMine(prevMine));
}

/**
 * 和服务端对一次（进首页时调）：目录以服务端为准；「我的频道」服务端有就覆盖本地，
 * 服务端还没有（`mine == null`）就把本机这份推上去。离线 / 未登录静默失败，留着本地那份
 */
export async function syncHomeChannels() {
  try {
    const homeVersion = homeFeedLayout.version();
    const profileVersion = profileFeedLayout.version();
    const remote = await repositories.account.getHomeChannels();
    // 首页信息流布局（2026-12-17）、看主页的样式（2026-12-22）和频道在同一个查询里下发
    void homeFeedLayout.reconcile(remote.feedLayout, homeVersion).catch(() => {});
    void profileFeedLayout.reconcile(remote.profileLayout, profileVersion).catch(() => {});
    if (remote.catalog.length > 0 && remote.catalog.map((c) => c.key).join('|') !== catalogKeys().join('|')) {
      catalog = remote.catalog;
      writeJson(storage, KEY_CATALOG, catalog);
      // 目录变了（服务端加 / 去频道）：我的频道去掉不认识的
      applyMine(mine);
    }
    if (remote.mine == null) {
      if (isSignedIn()) await repositories.account.setHomeChannels(mine);
      return;
    }
    if (normalize(remote.mine).join('|') !== mine.join('|')) applyMine(remote.mine);
  } catch {
    // 离线 / 未登录：本地那份照常用
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** 我的频道（按顺序，常驻的关注 / 推荐在最前） */
export function useHomeChannels() {
  const current = useSyncExternalStore(subscribe, () => mine);
  return { mine: current, setMine };
}
