/**
 * 【本版新增】超级管理员（服务端 server/src/graphql/superAdminSchema.ts、modules/moderation/superAdmin.ts）：App 里超级管理员的判断和操作都从这里进。参考版没有对应接口。
 * - useIsSuperAdmin：只决定界面显不显示（AI 页的「采集」卡片、帖子「…」弹窗的删除），能不能做由服务端每次判
 * - 删帖子 / 删账号（2026-12-22 用户要求）：时间线帖子「…」弹窗（features/timeline/TimelinePostMenu）。删成功后首页三个流立刻去掉
 *   （state/relationships），其他列表里的格子由 fastCacheConfig 的 adminDeletePost 去掉
 * - 游戏仓库（2026-12-27 用户要求）：useGameRepository 列出 AI 做的游戏，reviewRepositoryGame 上架 / 退回 / 下架（app features/games/developer）
 * AI 助手替超级管理员做的（加采集作者、删帖子、删账号）走操作卡片，服务端直接执行，不经这里。
 */
import { useCallback, useEffect, useState } from 'react';
import { useQuery } from 'urql';

import {
  AdminDeletePostDocument,
  AdminDeleteUserDocument,
  CanCollectAuthorsDocument,
  GameRepositoryDocument,
  ReviewRepositoryGameDocument,
} from '../api/documents';
import { gql } from '../api/graphqlClient';
import { trackDeletedPosts, trackDeletedUser } from '../state/relationships';
import { useSessionStore } from '../state/session';
import { mutateOnce } from '../urql/mutation';
import type { GameCategory } from './gamesQueries';

/** 当前账号是不是超级管理员（AI 页据此给「采集」卡片、帖子「…」弹窗据此给删除）；游客 false */
async function canCollectAuthors(): Promise<boolean> {
  const data = await gql<{ canCollectAuthors: boolean }>(CanCollectAuthorsDocument);
  return data.canCollectAuthors === true;
}

/**
 * 当前账号是不是超级管理员：按账号缓存到进程结束（升 / 降超级管理员要重开 App 才变，服务端每次照样鉴权），
 * active（用得上的面板打开）时才查；查失败不记，下次打开再查。游客 / 没登录 false
 */
const superAdminCache = new Map<string, boolean>();

export function useIsSuperAdmin(active: boolean): boolean {
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (!active || userId == null || superAdminCache.has(userId)) return;
    let alive = true;
    canCollectAuthors()
      .then((v) => {
        superAdminCache.set(userId, v);
        if (alive) setLoaded((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [active, userId]);
  return userId != null && superAdminCache.get(userId) === true;
}

/** 删掉这个元素所在的整条帖子（对所有人） */
export async function deletePostAsAdmin(elementId: string): Promise<void> {
  const data = await mutateOnce<{ adminDeletePost: string[] }>(AdminDeletePostDocument, { elementId });
  trackDeletedPosts(data.adminDeletePost, true);
}

/** 删掉这个账号，不能恢复 */
export async function deleteUserAsAdmin(userId: string): Promise<void> {
  await mutateOnce<{ adminDeleteUser: { success: boolean } }>(AdminDeleteUserDocument, { userId });
  trackDeletedUser(userId);
}

/** pending 等审 / listed 已上架 / taken_down 已下架 / returned 已退回 */
export type RepositoryState = 'pending' | 'listed' | 'taken_down' | 'returned';
export type RepositoryOp = 'PUBLISH' | 'RETURN' | 'TAKE_DOWN';
export type RepositoryGame = {
  id: string;
  slug: string;
  title: string;
  category: GameCategory;
  genre: string;
  description: { lang: string; text: string }[];
  /** 图标（方图）；2026-12-27 以前的游戏可能没有 */
  icon: { key: string; url: string; width: number; height: number } | null;
  cover: { key: string; url: string; width: number; height: number } | null;
  owner: string | null;
  state: RepositoryState;
  reason: string | null;
  version: {
    id: string;
    seq: number;
    status: string;
    sizeBytes: number;
    notes: string | null;
    createdAt: string;
    submittedAt: string | null;
    /** 包里的图和视频还没扫完，现在不能上架 */
    scanning: boolean;
  } | null;
  liveSeq: number | null;
  updatedAt: string;
};

/** 游戏仓库。active 为假（不是超级管理员、没登录）时不查 */
export function useGameRepository(active: boolean) {
  const [result, reexecute] = useQuery<{ gameRepository: RepositoryGame[] }>({
    query: GameRepositoryDocument,
    pause: !active,
    requestPolicy: 'cache-and-network',
  });
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return {
    games: result.data?.gameRepository ?? [],
    loading: active && result.fetching && result.data == null,
    error: result.error != null && result.data == null,
    refetch,
  };
}

/** 上架 / 退回（要写原因）/ 下架；做不了时 detail 是 GAME_REPOSITORY_* */
export async function reviewRepositoryGame(gameId: string, op: RepositoryOp, reason: string | null): Promise<RepositoryGame> {
  return (await mutateOnce<{ reviewRepositoryGame: RepositoryGame }>(ReviewRepositoryGameDocument, { gameId, op, reason })).reviewRepositoryGame;
}
