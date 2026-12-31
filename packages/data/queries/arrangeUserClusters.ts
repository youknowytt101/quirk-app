/**
 * m3101 useUserClusters 的列表派生，单独放一个不依赖原生模块的文件（单测直接引）。
 */
import type { ClusterListItemDto } from '../api/mappers';

export const coverUrlOf = (c: ClusterListItemDto) => c.coverImageUrl ?? c.cover?.url;

/**
 * m3101 列表派生（memo 里那段）：缺封面时补乐观封面 URL → 去掉已删除的合集 →
 * 置顶（覆盖优先）在前、都置顶时 pinRecency 大的在前、其余保持原顺序（原 _t4）
 */
export function arrangeUserClusters(
  items: ClusterListItemDto[],
  state: {
    optimisticCoverUrls: Record<string, string>;
    deletedClusterIds: string[];
    pinnedOverrides: Record<string, boolean>;
    pinRecency: Record<string, number>;
  },
): ClusterListItemDto[] {
  const { optimisticCoverUrls, deletedClusterIds, pinnedOverrides, pinRecency } = state;
  let result = items;
  if (result.length !== 0) {
    // 缺封面时用乐观封面 URL
    let changed = false;
    const withCovers = result.map((c) => {
      const optimistic = optimisticCoverUrls[c.id];
      if (coverUrlOf(c) != null || optimistic == null) return c;
      changed = true;
      return { ...c, coverImageUrl: optimistic };
    });
    if (changed) result = withCovers;
  }
  if (deletedClusterIds.length !== 0) {
    const deleted = new Set(deletedClusterIds);
    result = result.filter((c) => !deleted.has(c.id));
  }
  if (result.length > 1) {
    // 原 _t4：置顶（覆盖优先）在前；都置顶时 pinRecency 大的在前；其余按原顺序
    const isPinned = (c: ClusterListItemDto) => pinnedOverrides[c.id] ?? c.isPinnedToUserProfile ?? false;
    result = result
      .map((cluster, index) => ({ cluster, index }))
      .sort((a, b) => {
        const pa = isPinned(a.cluster);
        const pb = isPinned(b.cluster);
        if (pa !== pb) return pa ? -1 : 1;
        if (pa && pb) {
          const ra = pinRecency[a.cluster.id] ?? 0;
          const rb = pinRecency[b.cluster.id] ?? 0;
          if (ra !== rb) return rb - ra;
        }
        return a.index - b.index;
      })
      .map((entry) => entry.cluster);
  }
  return result;
}
