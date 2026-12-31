/**
 * 本次会话里自己改过的关注 / 拉黑 / 隐藏 / 屏蔽（本版新增，参考版没有对应模块；2026-12-21，首页时间线「…」菜单加关注 / 拉黑）。
 *
 * 时间线卡片（queries/timelineCards）不经 urql 规范化缓存，别处（主页、互动面板、活动页）改了关系它不知道，所以由
 * 写操作的仓库方法（setFollowing / setBlocked，隐藏 / 屏蔽是 queries/authorMute）统一记在这里：
 * - 关注：记改动时刻。卡片数据比它早发出请求的，以这里为准；比它晚的，以卡片自己带回来的为准
 * - 拉黑：首页三个流立刻去掉这个人的帖子（服务端之后的结果本来就不含），解除后恢复
 * - 隐藏 / 屏蔽（2026-12-23）：信息流立刻去掉这个人的帖子，取消就恢复；搜索结果里不去（自己去找的看得到，同服务端 access/mutes.ts）
 * - 超级管理员删掉的账号 / 帖子（2026-12-22）：同样立刻从三个流里去掉；账号记进拉黑那份，帖子按元素 id 记，AI 卡片上撤销时放回来
 * 键带当前看的人，换账号不沿用；只在内存里。
 */
import { useMemo } from 'react';

import { createStore } from '@quirk/core/createStore';

import type { FeedElement } from '../models/feed';
import type { AuthorMute, TimelineCard } from '../models/timeline';
import { currentViewerId, useViewerId } from './session';

type Follow = { followed: boolean; at: number };

const useRelationshipStore = createStore<{
  follows: ReadonlyMap<string, Follow>;
  blocked: ReadonlySet<string>;
  mutes: ReadonlyMap<string, AuthorMute>;
  deletedPosts: ReadonlySet<string>;
}>(() => ({
  follows: new Map(),
  mutes: new Map(),
  blocked: new Set(),
  deletedPosts: new Set(),
}));

const keyOf = (viewerId: string | null, userId: string) => `${viewerId}:${userId}`;

function putFollow(key: string, follow: Follow | undefined) {
  const follows = new Map(useRelationshipStore.getState().follows);
  if (follow) follows.set(key, follow);
  else follows.delete(key);
  useRelationshipStore.setState({ follows });
}

/** 关注 / 取消关注：先记成改后的样子，请求失败放回原样并照旧抛出 */
export async function trackFollowing(userId: string, followed: boolean, request: () => Promise<unknown>): Promise<void> {
  const key = keyOf(currentViewerId(), userId);
  const before = useRelationshipStore.getState().follows.get(key);
  const mine: Follow = { followed, at: Date.now() };
  // 连点时只有最后一次能写回，免得前一次完成后把状态闪回去
  const isLatest = () => useRelationshipStore.getState().follows.get(key) === mine;
  putFollow(key, mine);
  try {
    await request();
  } catch (e) {
    if (isLatest()) putFollow(key, before);
    throw e;
  }
  // 请求途中发出的卡片查询可能读到改之前的值，时刻推到完成以后
  if (isLatest()) putFollow(key, { followed, at: Date.now() });
}

/** 拉黑 / 解除成功后记一笔；拉黑同时解除关注（同服务端） */
export async function trackBlocked(userId: string, blocked: boolean, request: () => Promise<unknown>): Promise<void> {
  const key = keyOf(currentViewerId(), userId);
  await request();
  const next = new Set(useRelationshipStore.getState().blocked);
  if (blocked) next.add(key);
  else next.delete(key);
  useRelationshipStore.setState({ blocked: next });
  if (blocked) putFollow(key, { followed: false, at: Date.now() });
}

/** 隐藏 / 屏蔽 / 取消成功后记一笔 */
export async function trackMute(userId: string, mute: AuthorMute, request: () => Promise<unknown>): Promise<void> {
  const key = keyOf(currentViewerId(), userId);
  await request();
  useRelationshipStore.setState({ mutes: new Map(useRelationshipStore.getState().mutes).set(key, mute) });
}

/** 超级管理员删了这个账号：和拉黑一样，三个流里去掉他的帖子 */
export function trackDeletedUser(userId: string): void {
  useRelationshipStore.setState({ blocked: new Set(useRelationshipStore.getState().blocked).add(keyOf(currentViewerId(), userId)) });
}

/** 超级管理员删掉（deleted）/ 撤销删除的帖子，传整条帖子的元素 id */
export function trackDeletedPosts(elementIds: string[], deleted: boolean): void {
  const next = new Set(useRelationshipStore.getState().deletedPosts);
  for (const id of elementIds) {
    if (deleted) next.add(id);
    else next.delete(id);
  }
  useRelationshipStore.setState({ deletedPosts: next });
}

/** 这张卡片的作者关注了没有；卡片还没到为 false */
export function useIsAuthorFollowed(card: TimelineCard | null | undefined): boolean {
  const viewerId = useViewerId();
  const local = useRelationshipStore((s) => (card ? s.follows.get(keyOf(viewerId, card.author.id)) : undefined));
  if (card == null) return false;
  return local != null && local.at >= card.requestedAt ? local.followed : card.author.isFollowed;
}

/** 我隐藏 / 屏蔽了这个人没有；fetched 是数据里带回来的，本次会话自己改过的优先 */
export function useMuteState(userId: string | undefined, fetched: AuthorMute | undefined): AuthorMute {
  const viewerId = useViewerId();
  const local = useRelationshipStore((s) => (userId != null ? s.mutes.get(keyOf(viewerId, userId)) : undefined));
  return local ?? fetched ?? 'NONE';
}

/** 去掉本次会话里拉黑 / 删掉的人发的帖子、因为他们收藏才出现的帖子，和删掉的帖子；没有要去掉的返回原数组。
 * 隐藏 / 屏蔽的人的也去掉，keepMuted（搜索结果）时留着
 */
export function useWithoutBlocked(elements: FeedElement[], { keepMuted = false }: { keepMuted?: boolean } = {}): FeedElement[] {
  const viewerId = useViewerId();
  const blocked = useRelationshipStore((s) => s.blocked);
  const mutes = useRelationshipStore((s) => s.mutes);
  const deletedPosts = useRelationshipStore((s) => s.deletedPosts);
  return useMemo(() => {
    if (blocked.size === 0 && deletedPosts.size === 0 && (keepMuted || mutes.size === 0)) return elements;
    const isBlocked = (userId: string | undefined) => {
      if (userId == null) return false;
      const key = keyOf(viewerId, userId);
      return blocked.has(key) || (!keepMuted && (mutes.get(key) ?? 'NONE') !== 'NONE');
    };
    const kept = elements.filter((el) => !deletedPosts.has(el.id) && !isBlocked(el.ownerId) && !isBlocked(el.savedBy?.id));
    return kept.length === elements.length ? elements : kept;
  }, [elements, blocked, mutes, deletedPosts, viewerId, keepMuted]);
}
