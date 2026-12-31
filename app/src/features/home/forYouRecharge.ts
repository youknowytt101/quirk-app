/**
 * For You「补货」状态机（m2761 forYouRechargeReducer / getForYouRechargePollDelayMs）。
 *
 * 推荐流翻到空页（服务端还没补好下一批推荐）时进 waiting，按 2 / 4 / 8 秒…轮询重取当前页；
 * 有内容的页回 idle。恢复请求（轮询发起的重取）应答 7 次仍是空页、或连续失败 15 次，进 given-up 停止轮询。
 */

export type ForYouRechargeState = {
  status: 'idle' | 'waiting' | 'given-up';
  answeredAttemptCount: number;
  failureCount: number;
};

export type ForYouRechargeAction =
  | { type: 'content-page' }
  | { type: 'reset' }
  | { type: 'revive' }
  | { type: 'empty-page'; isRecoveryRequest: boolean }
  | { type: 'request-failed'; isRecoveryRequest: boolean };

/** 原 _closure0_slot0：轮询间隔，长度也是恢复请求应答次数上限 */
const POLL_DELAYS_MS = [2000, 4000, 8000, 8000, 8000, 8000, 8000];
/** 原 _closure0_slot1：恢复请求失败次数上限 */
const MAX_FAILURES = 15;

export const INITIAL_FOR_YOU_RECHARGE_STATE: ForYouRechargeState = { status: 'idle', answeredAttemptCount: 0, failureCount: 0 };
const WAITING_STATE: ForYouRechargeState = { status: 'waiting', answeredAttemptCount: 0, failureCount: 0 };

export function forYouRechargeReducer(state: ForYouRechargeState, action: ForYouRechargeAction): ForYouRechargeState {
  switch (action.type) {
    case 'content-page':
    case 'reset':
      return INITIAL_FOR_YOU_RECHARGE_STATE;
    case 'revive':
      return state.status === 'given-up' ? WAITING_STATE : state;
    case 'empty-page': {
      if (!action.isRecoveryRequest) return state.status !== 'given-up' ? WAITING_STATE : state;
      const answeredAttemptCount = state.answeredAttemptCount + 1;
      return { ...state, status: answeredAttemptCount >= POLL_DELAYS_MS.length ? 'given-up' : 'waiting', answeredAttemptCount };
    }
    case 'request-failed': {
      if (!action.isRecoveryRequest) return state;
      const failureCount = state.failureCount + 1;
      return { ...state, status: failureCount >= MAX_FAILURES ? 'given-up' : 'waiting', failureCount };
    }
    default:
      return state;
  }
}

/** waiting 且没到上限时返回下一次轮询的延迟，否则 undefined */
export function getForYouRechargePollDelayMs(state: ForYouRechargeState): number | undefined {
  if (state.status !== 'waiting') return undefined;
  if (state.answeredAttemptCount >= POLL_DELAYS_MS.length) return undefined;
  if (state.failureCount >= MAX_FAILURES) return undefined;
  return POLL_DELAYS_MS[Math.min(Math.max(state.answeredAttemptCount, state.failureCount), POLL_DELAYS_MS.length - 1)];
}
