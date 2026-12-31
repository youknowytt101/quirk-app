/**
 * 【本版新增】登录门卫（2026-12-13 游客浏览）：没登录也能浏览，收藏 / 关注 / 评论 / 发帖 / 消息 / 我的等要登录的操作先过这里。
 *
 * - requireSignIn(action)：已登录直接做；没登录弹登录页（根栈 Onboarding 弹层，navigation/RootNavigator.tsx），
 *   记下 action，登录成功、弹层收起后接着做（「点收藏 → 登录 → 回来已经收藏上」）。弹层没登录就关掉则丢弃
 * - 数据层兜底：游客发出要登录的 mutation 时 urql 本地拦下并调 setLoginRequiredHandler 的回调（本文件末尾接到 openSignIn；
 *   不放 platform/hostBindings.ts：底层不引导航，这个文件跟着各页面加载，第一个请求发出前已经接上），
 *   页面上漏拦的写操作也会弹登录页，只是不会自动重做
 */
import { setLoginRequiredHandler } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';

import { navigationRef } from './navigationRef';
import type { AuthMode } from './types';
import { afterAllSheetsClosed } from '../state/sheetStore';
import { setSignInPromptOpen } from '../state/signInPrompt';

/** 等底部面板关完的上限：和 AppSheet 代码关闭的上限一致（收键盘 320 + 收起 800） */
const SHEETS_CLOSE_MAX_MS = 1120;

let pendingAction: (() => void) | null = null;

const isSignedIn = () => useSessionStore.getState().status === 'signedIn';

/** 弹出登录页（已经开着就不重复推） */
export function openSignIn(mode?: AuthMode) {
  if (isSignedIn() || !navigationRef.isReady()) return;
  if (navigationRef.getCurrentRoute()?.name === 'Auth') return;
  setSignInPromptOpen(true);
  // 底部面板是原生窗口（TrueSheet），会盖在登录页上面：先关掉再弹
  afterAllSheetsClosed(() => {
    if (navigationRef.getCurrentRoute()?.name === 'Auth') return;
    if (isSignedIn() || !navigationRef.isReady()) {
      setSignInPromptOpen(false);
      return;
    }
    navigationRef.navigate('Onboarding', { screen: 'Auth', params: mode ? { mode } : undefined });
  }, SHEETS_CLOSE_MAX_MS);
}

/** 已登录返回 true 并执行 action；没登录弹登录页、返回 false，登录成功后再执行 action */
export function requireSignIn(action?: () => void, mode?: AuthMode): boolean {
  if (isSignedIn()) {
    action?.();
    return true;
  }
  pendingAction = action ?? null;
  openSignIn(mode);
  return false;
}

/**
 * 处理函数开头用：已登录返回 true（调用方接着往下做）；没登录弹登录页、返回 false（调用方直接 return），登录成功后调 retry 重做一遍。
 * 和 requireSignIn 的区别：已登录时不替调用方执行，适合「整个处理函数都要登录」的写法：`if (!ensureSignedIn(() => onPress())) return;`
 */
export function ensureSignedIn(retry?: () => void): boolean {
  if (isSignedIn()) return true;
  pendingAction = retry ?? null;
  openSignIn();
  return false;
}

/** 登录弹层关掉（不管登没登录）时调：没登录就丢掉记下的操作（navigation/OnboardingNavigator.tsx 卸载时） */
export function dropPendingSignInAction() {
  if (!isSignedIn()) pendingAction = null;
}

// 登录成功：弹层随 Onboarding 路由卸掉而收起，等这一轮渲染完再做记下的操作（页面已经换成账号视角的数据）
useSessionStore.subscribe(() => {
  if (!isSignedIn() || pendingAction == null) return;
  const action = pendingAction;
  pendingAction = null;
  requestAnimationFrame(() => action());
});

setLoginRequiredHandler(() => openSignIn());
