/**
 * 【本版新增】Pro 会员状态（2026-11-21，替代原 elementAccessStore / purchaseStore / paidClusterStore）：
 * - status：当前用户是不是 Pro（features/pro/useProStatus 拉取；付费墙开通后直接写入）。null = 还没取到
 * 2026-11-24 去掉元素 Pro 标缓存（收藏门槛整套删除）。登出时清空（下一个账号的状态不一样）。
 */
import type { ProStatus } from '../models/pro';
import { createStore } from '@quirk/core/createStore';

type ProState = {
  status: ProStatus | null;
  /** 每次 reset 加一：在路上的查询结果属于上一个账号，丢弃 */
  generation: number;
  setStatus: (status: ProStatus) => void;
  reset: () => void;
};

export const useProStore = createStore<ProState>((api) => ({
  status: null,
  generation: 0,
  setStatus: (status) => api.setState({ status }),
  reset: () => api.setState((s) => ({ status: null, generation: s.generation + 1 })),
}));
