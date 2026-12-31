/**
 * 活动未读（m3390 useActivityStore.setHasUnread）。底栏消息格的点、消息页「动态」行的点读它。
 * 拉取（2026-12-22）：登录后主界面一挂上就开始（startActivityUnreadSync），回到前台、前台每 5 分钟、消息页下拉刷新时再拉；
 * 以前只在消息页挂载时拉一次，没进过消息页就一直没有提醒。活动页聚焦标记已读成功后置 false，登出时清掉。
 */
import { currentAppActivity, onAppActivityChange } from '@quirk/core/appState';
import { createStore } from '@quirk/core/createStore';

import { repositories } from '..';

const SAFETY_REFRESH_MS = 5 * 60_000;

type ActivityUnreadState = {
  hasUnread: boolean;
  setHasUnread: (value: boolean) => void;
};

/** 每次改状态、每次发请求都加一：路上的旧结果（标已读之前、上一个账号的）回来时对不上就丢掉 */
let version = 0;

export const useActivityUnreadStore = createStore<ActivityUnreadState>((api) => ({
  hasUnread: false,
  setHasUnread: (value) => {
    version++;
    api.setState({ hasUnread: value });
  },
}));

export function refreshActivityUnread() {
  const mine = ++version;
  repositories.feed
    .getActivityUnread()
    .then((value) => {
      if (mine === version) useActivityUnreadStore.setState({ hasUnread: value });
    })
    // 拉不到就保持原样，等下一次
    .catch(() => {});
}

let stopAppActivity: (() => void) | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

/** 登录后主栈挂载时调 */
export function startActivityUnreadSync() {
  if (timer) return;
  refreshActivityUnread();
  stopAppActivity = onAppActivityChange((state) => {
    if (state === 'active') refreshActivityUnread();
  });
  timer = setInterval(() => {
    if (currentAppActivity() === 'active') refreshActivityUnread();
  }, SAFETY_REFRESH_MS);
}

/** 登出时调：停掉并清空 */
export function stopActivityUnreadSync() {
  stopAppActivity?.();
  stopAppActivity = null;
  if (timer) clearInterval(timer);
  timer = null;
  useActivityUnreadStore.getState().setHasUnread(false);
}
