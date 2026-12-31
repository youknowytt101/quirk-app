/**
 * AI 操作卡片的执行中轮询（2026-12-21）：客户端 GraphQL 请求 15 秒超时，但服务端的写操作可能还在跑
 * （添加采集作者要同步等采集平台查资料、建号，最长 60 秒）。卡片在 running / undoing 时按固定间隔回查，
 * 直到拿到终态、被停掉或超时。
 */
import type { AssistantAction, AssistantActionStatus } from '../queries/assistantQueries';

/** 服务端还在执行中的操作状态（server/src/modules/assistant/actions.ts） */
export const isAssistantActionRunning = (status: AssistantActionStatus): boolean => status === 'running' || status === 'undoing';

/** 回查间隔：服务端 connect_link 最长 60 秒，卡片晚 2 秒显示结果可以接受 */
export const ASSISTANT_ACTION_POLL_MS = 2_000;
/** 服务端把 running / undoing 超过 5 分钟当成中断（actions.ts STALE_MS），多等 15 秒拿到这个结果 */
export const ASSISTANT_ACTION_POLL_MAX_MS = 5 * 60_000 + 15_000;

type PollAssistantActionOptions = {
  fetchAction: () => Promise<AssistantAction>;
  /** 每次成功取到状态就回调（调用方写回消息） */
  onAction: (action: AssistantAction) => void;
  /** 返回 true 就停止（卡片卸载 / 换对话 / 消息没了）；默认不停 */
  shouldStop?: () => boolean;
  intervalMs?: number;
  maxMs?: number;
};

/**
 * 定时回查一个还在 running / undoing 的操作，返回最后一次拿到（或传入）的操作。
 * 网络出错这一拍跳过，下一拍再试；到 maxMs 截止，后续交给服务端的过期判定（DTO 会按 failed / done 返回）。
 */
export async function pollAssistantAction(initial: AssistantAction, options: PollAssistantActionOptions): Promise<AssistantAction> {
  const { fetchAction, onAction, shouldStop = () => false, intervalMs = ASSISTANT_ACTION_POLL_MS, maxMs = ASSISTANT_ACTION_POLL_MAX_MS } = options;
  let action = initial;
  const deadline = Date.now() + maxMs;
  while (!shouldStop() && isAssistantActionRunning(action.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    if (shouldStop() || Date.now() >= deadline) break;
    try {
      const next = await fetchAction();
      if (shouldStop()) break;
      onAction(next);
      action = next;
    } catch {
      // 网络抖动：下一拍再试，到截止时间为止
    }
  }
  return action;
}
