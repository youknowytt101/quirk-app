/**
 * 【本版新增，2026-12-23】我的积分（docs/PAYWALL_PLAN.md）：侧边栏积分卡、我的积分页、套餐页、积分用完弹层共用一份。
 * null = 还没取到。登出时清空，在路上的查询结果按 generation 丢弃（同 proStore）。
 */
import { createStore } from '@quirk/core/createStore';

import type { CreditAccount } from '../models/credits';

type CreditState = {
  account: CreditAccount | null;
  /** 最近一次没取到（有旧数据时不管它） */
  failed: boolean;
  generation: number;
  reset: () => void;
};

export const useCreditStore = createStore<CreditState>((api) => ({
  account: null,
  failed: false,
  generation: 0,
  reset: () => api.setState((s) => ({ account: null, failed: false, generation: s.generation + 1 })),
}));
