/**
 * 全局「新建了内容」信号：AI 页发布 / 建合集做完时 bump createdVersion，自己主页（ProfileScreen）听到后刷新作品 / 合集列表。
 *
 * 2026-11-29 ～ 12-18 这里还挂着全局新建面板（底栏 + / 发帖浮钮打开，内容同 CreateFlow）；
 * 2026-12-18 用户要求去掉发帖浮钮、发布一律在 AI 页让 AI 发，面板随之删掉，只留这个信号。
 */
import { createStore } from '@quirk/core/createStore';

type GlobalCreateFlowState = {
  /** 每建成一次 +1，自己主页据此刷新 */
  createdVersion: number;
  markCreated: () => void;
};

export const useGlobalCreateFlowStore = createStore<GlobalCreateFlowState>((api) => ({
  createdVersion: 0,
  markCreated: () => api.setState((s) => ({ createdVersion: s.createdVersion + 1 })),
}));
