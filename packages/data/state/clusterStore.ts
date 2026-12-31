/**
 * 合集页用的共享状态（原 useClusterStore 的 selectedCluster / setSelectedCluster，m3256；pinnedClusterOverrides，m3084）。
 *
 * 参考版 selectedCluster 是从列表点进合集时存的整份 cluster（UserClusters 条目带 isPinnedToUserProfile），合集页先显示它，
 * ClusterDetails 回来后再用详情覆盖。本版【简化】只存 id + isPinnedToUserProfile：ClusterDetails 不带置顶状态，
 * 合集页的「置顶 / 取消置顶」靠它；整份 cluster 先显示的那一步没做（详情查询是 cache-first，再进同一合集本来就直接命中缓存）。
 * pinnedClusterOverrides：置顶切换成功后记一笔，列表 / 合集页都以它为准，直到下次列表刷新。
 * S4 profile 批补（m1730 同名字段，供 m3101 useUserClusters）：deletedClusterIds / addDeletedClusterId（m3030 删除合集成功后记）、
 * optimisticClusterCoverUrls / clearOptimisticClusterCoverUrls、clearPinnedClusterOverrides、pinRecencyByClusterId。
 * 参考版写 optimisticClusterCoverUrls（setOptimisticClusterCoverUrl）与 pinRecencyByClusterId（markClusterPinnedRecent 等）的调用方还没迁，现在只读。
 */
import { createStore } from '@quirk/core/createStore';

export type SelectedCluster = { id: string; isPinnedToUserProfile?: boolean | null };

type State = {
  selectedCluster: SelectedCluster | null;
  pinnedClusterOverrides: Record<string, boolean>;
  pinRecencyByClusterId: Record<string, number>;
  optimisticClusterCoverUrls: Record<string, string>;
  deletedClusterIds: string[];
  setSelectedCluster: (cluster: SelectedCluster | null) => void;
  setPinnedClusterOverride: (clusterId: string, pinned: boolean) => void;
  /** 原 clearPinnedClusterOverrides(ids)：删掉这些 id 的覆盖，没有变化就不更新 */
  clearPinnedClusterOverrides: (clusterIds: string[]) => void;
  /** 原 clearOptimisticClusterCoverUrls(ids) */
  clearOptimisticClusterCoverUrls: (clusterIds: string[]) => void;
  /** 原 addDeletedClusterId(id)：放到最前，已有就不动 */
  addDeletedClusterId: (clusterId: string) => void;
};

/** 从 map 里删掉若干键；一个都没删到就返回 null（调用方据此不更新状态） */
function omitKeys<T>(map: Record<string, T>, keys: string[]): Record<string, T> | null {
  if (keys.length === 0) return null;
  const next = { ...map };
  let changed = false;
  for (const key of keys) {
    if (key in next) {
      delete next[key];
      changed = true;
    }
  }
  return changed ? next : null;
}

export const useClusterStore = createStore<State>((api) => ({
  selectedCluster: null,
  pinnedClusterOverrides: {},
  pinRecencyByClusterId: {},
  optimisticClusterCoverUrls: {},
  deletedClusterIds: [],
  setSelectedCluster: (selectedCluster) => api.setState({ selectedCluster }),
  setPinnedClusterOverride: (clusterId, pinned) => api.setState((s) => ({ pinnedClusterOverrides: { ...s.pinnedClusterOverrides, [clusterId]: pinned } })),
  clearPinnedClusterOverrides: (clusterIds) => {
    const next = omitKeys(api.getState().pinnedClusterOverrides, clusterIds);
    if (next) api.setState({ pinnedClusterOverrides: next });
  },
  clearOptimisticClusterCoverUrls: (clusterIds) => {
    const next = omitKeys(api.getState().optimisticClusterCoverUrls, clusterIds);
    if (next) api.setState({ optimisticClusterCoverUrls: next });
  },
  addDeletedClusterId: (clusterId) =>
    api.setState((s) => (s.deletedClusterIds.includes(clusterId) ? s : { deletedClusterIds: [clusterId, ...s.deletedClusterIds] })),
}));
