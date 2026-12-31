/**
 * 搜索历史（m3510 useSearchHistory，S4：search 领域迁 urql）。
 *
 * - 查询 SearchGlobalSearchHistory({ ownerId })，cache-and-network；没登录或 enabled false 时暂停
 * - 删除类（forgetAll / forgetSearchTerm / forgetVisitedCluster / forgetVisitedUser）：先乐观移除（removeOptimisticItem），
 *   mutation 结束后撤掉乐观项并 network-only 重拉
 * - 记录类（rememberSearchTerm / rememberVisitedCluster / rememberVisitedUser）：best-effort（runBestEffortMutation，失败吞掉）
 *
 * 待确认：参考版乐观队列（slot13 / slot14 / t12）的时序没逐行核，这里按「结束后撤销 + 重拉」实现；
 * rememberSearchTerm 之后是否重拉也没核，这里重拉（本版之前提交搜索后就会刷新历史）。
 */
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from 'urql';

import {
  ForgetAllGlobalSearchHistoryDocument,
  ForgetGlobalSearchHistorySearchTermDocument,
  ForgetGlobalSearchHistoryVisitedUserDocument,
  RememberGlobalSearchHistorySearchTermDocument,
  RememberGlobalSearchHistoryVisitedUserDocument,
  SearchForgetGlobalSearchHistoryVisitedClusterDocument,
  SearchGlobalSearchHistoryDocument,
  SearchRememberGlobalSearchHistoryVisitedClusterDocument,
} from '../api/documents';
import { imageFromUrl } from '../api/mappers';
import type { ImageSource } from '../models/content';
import { useSessionStore } from '../state/session';

type HistoryEntryDto = {
  __typename: string;
  searchTerm?: string;
  clusterId?: string;
  cluster?: { name: string; owner?: { username?: string | null } | null } | null;
  userId?: string;
  user?: { name?: string | null; username?: string | null; avatarUrl?: string | null } | null;
};

/** 原 mapHistoryEntries 的条目 */
export type SearchHistoryEntryItem =
  | { type: 'search'; id: string; label: string; searchTerm: string; entry: HistoryEntryDto }
  | { type: 'cluster'; id: string; label: string; subtitle?: string; clusterId: string; entry: HistoryEntryDto }
  | { type: 'user'; id: string; label: string; subtitle?: string; userId: string; avatar: ImageSource | null; entry: HistoryEntryDto };

const atUsername = (username: string | null | undefined) => (username ? `@${username}` : undefined);

/** m3510 mapHistoryEntries：三种条目各自转成显示项，未知类型丢掉 */
export function mapHistoryEntries(entries: readonly HistoryEntryDto[]): SearchHistoryEntryItem[] {
  return entries.flatMap((entry): SearchHistoryEntryItem[] => {
    if (entry.__typename === 'SearchTermGlobalSearchHistoryEntry' && entry.searchTerm != null) {
      return [{ type: 'search', id: `search-${entry.searchTerm}`, label: entry.searchTerm, searchTerm: entry.searchTerm, entry }];
    }
    if (entry.__typename === 'VisitedClusterGlobalSearchHistoryEntry' && entry.cluster) {
      const clusterId = String(entry.clusterId);
      return [{ type: 'cluster', id: clusterId, label: entry.cluster.name, subtitle: atUsername(entry.cluster.owner?.username), clusterId, entry }];
    }
    if (entry.__typename === 'VisitedUserGlobalSearchHistoryEntry' && entry.user) {
      const userId = String(entry.userId);
      const username = entry.user.username;
      return [
        {
          type: 'user',
          id: userId,
          label: entry.user.name ?? username ?? '',
          subtitle: atUsername(username),
          userId,
          avatar: imageFromUrl(entry.user.avatarUrl),
          entry,
        },
      ];
    }
    return [];
  });
}

export type SearchHistoryOptimisticOp =
  | { kind: 'clear'; ownerId: string }
  | { kind: 'search'; ownerId: string; searchTerm: string }
  | { kind: 'cluster'; ownerId: string; clusterId: string }
  | { kind: 'user'; ownerId: string; userId: string };

/** m3510 removeOptimisticItem：按待提交的删除操作先拿掉对应条目 */
export function removeOptimisticItem(items: SearchHistoryEntryItem[], op: SearchHistoryOptimisticOp): SearchHistoryEntryItem[] {
  if (op.kind === 'clear') return [];
  if (op.kind === 'search') return items.filter((i) => !(i.type === 'search' && i.searchTerm === op.searchTerm));
  if (op.kind === 'cluster') return items.filter((i) => !(i.type === 'cluster' && i.clusterId === op.clusterId));
  return items.filter((i) => !(i.type === 'user' && i.userId === op.userId));
}

/** 原 runBestEffortMutation：失败吞掉 */
async function runBestEffortMutation<T>(run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch {
    return undefined;
  }
}

type SearchHistoryData = { globalSearchHistory?: { entries?: HistoryEntryDto[] | null } | null };

export function useSearchHistory({ enabled = true }: { enabled?: boolean } = {}) {
  const userId = useSessionStore((s) => s.user?.id);
  const ownerId = userId ?? '';
  const variables = useMemo(() => ({ ownerId }), [ownerId]);
  const [result, reexecute] = useQuery<SearchHistoryData>({
    query: SearchGlobalSearchHistoryDocument,
    variables,
    pause: !enabled || userId == null,
    requestPolicy: 'cache-and-network',
  });
  const [, forgetAll] = useMutation(ForgetAllGlobalSearchHistoryDocument);
  const [, forgetTerm] = useMutation(ForgetGlobalSearchHistorySearchTermDocument);
  const [, forgetCluster] = useMutation(SearchForgetGlobalSearchHistoryVisitedClusterDocument);
  const [, forgetUser] = useMutation(ForgetGlobalSearchHistoryVisitedUserDocument);
  const [, rememberTerm] = useMutation(RememberGlobalSearchHistorySearchTermDocument);
  const [, rememberCluster] = useMutation(SearchRememberGlobalSearchHistoryVisitedClusterDocument);
  const [, rememberUser] = useMutation(RememberGlobalSearchHistoryVisitedUserDocument);
  const [pending, setPending] = useState<SearchHistoryOptimisticOp[]>([]);
  const [isMutating, setMutating] = useState(false);

  /** 原 t10 */
  const refresh = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);

  const entries = result.data?.globalSearchHistory?.entries;
  const items = useMemo(() => pending.reduce(removeOptimisticItem, mapHistoryEntries(entries ?? [])), [entries, pending]);

  /** 原 t15：按 kind 发对应 mutation */
  const runRemoval = useCallback(
    (op: SearchHistoryOptimisticOp) => {
      switch (op.kind) {
        case 'clear':
          return forgetAll({ ownerId: op.ownerId });
        case 'search':
          return forgetTerm({ ownerId: op.ownerId, searchTerm: op.searchTerm });
        case 'cluster':
          return forgetCluster({ ownerId: op.ownerId, clusterId: op.clusterId });
        default:
          return forgetUser({ ownerId: op.ownerId, userId: op.userId });
      }
    },
    [forgetAll, forgetTerm, forgetCluster, forgetUser],
  );

  /** 原 t12 / slot14：乐观移除 → 发 mutation → 撤掉乐观项 → 重拉 */
  const applyOptimisticRemoval = useCallback(
    async (op: SearchHistoryOptimisticOp) => {
      setPending((p) => [...p, op]);
      setMutating(true);
      await runBestEffortMutation(() => runRemoval(op));
      setPending((p) => p.filter((x) => x !== op));
      setMutating(false);
      refresh();
    },
    [runRemoval, refresh],
  );

  const clearHistory = useCallback(async () => {
    if (!userId) return;
    await applyOptimisticRemoval({ kind: 'clear', ownerId });
  }, [applyOptimisticRemoval, ownerId, userId]);
  const forgetSearchTerm = useCallback(
    async (searchTerm: string) => {
      if (!userId) return;
      await applyOptimisticRemoval({ kind: 'search', ownerId, searchTerm });
    },
    [applyOptimisticRemoval, ownerId, userId],
  );
  const forgetVisitedCluster = useCallback(
    async (clusterId: string) => {
      if (!userId) return;
      await applyOptimisticRemoval({ kind: 'cluster', ownerId, clusterId });
    },
    [applyOptimisticRemoval, ownerId, userId],
  );
  const forgetVisitedUser = useCallback(
    async (targetUserId: string) => {
      if (!userId) return;
      await applyOptimisticRemoval({ kind: 'user', ownerId, userId: targetUserId });
    },
    [applyOptimisticRemoval, ownerId, userId],
  );
  /** 原 t22：按条目类型分派 */
  const forgetHistoryItem = useCallback(
    (item: SearchHistoryEntryItem) => {
      if (item.type === 'search') return forgetSearchTerm(item.searchTerm);
      if (item.type === 'cluster') return forgetVisitedCluster(item.clusterId);
      return forgetVisitedUser(item.userId);
    },
    [forgetSearchTerm, forgetVisitedCluster, forgetVisitedUser],
  );
  const rememberSearchTerm = useCallback(
    async (searchTerm: string) => {
      if (!userId) return;
      await runBestEffortMutation(() => rememberTerm({ ownerId, searchTerm }));
      refresh();
    },
    [ownerId, rememberTerm, refresh, userId],
  );
  const rememberVisitedCluster = useCallback(
    async (clusterId: string) => {
      if (!userId) return;
      await runBestEffortMutation(() => rememberCluster({ ownerId, clusterId }));
    },
    [ownerId, rememberCluster, userId],
  );
  const rememberVisitedUser = useCallback(
    async (targetUserId: string) => {
      if (!userId) return;
      await runBestEffortMutation(() => rememberUser({ ownerId, userId: targetUserId }));
      refresh();
    },
    [ownerId, rememberUser, refresh, userId],
  );

  return {
    canMutate: userId != null,
    entries: entries ?? [],
    items,
    loading: result.fetching,
    error: result.error,
    stale: result.stale,
    isMutating,
    refresh,
    clearHistory,
    forgetSearchTerm,
    forgetVisitedCluster,
    forgetVisitedUser,
    forgetHistoryItem,
    rememberSearchTerm,
    rememberVisitedCluster,
    rememberVisitedUser,
  };
}
