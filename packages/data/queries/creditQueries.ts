/**
 * 【本版新增，2026-12-23】AI 积分的读取（服务端 server/src/graphql/creditSchema.ts，规则 docs/PAYWALL_PLAN.md）。
 * - refreshCredits：拉一次放进 state/creditStore。打开侧边栏 / 积分页 / 套餐页、AI 回答完、帖子解析完、开通 Pro 后调
 * - tipUser：打赏（2026-12-24）；creditErrorOf：转积分失败的文案
 * - useCreditHistory：明细，flow 只看收入 / 支出，游标翻页；refresh 重拉第一页（旧内容留着，回来再换）
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '../api/apiError';
import { GetCreditHistoryDocument, GetCreditsDocument, TipUserDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import type { CreditAccount, CreditEntry } from '../models/credits';
import { useCreditStore } from '../state/creditStore';
import { useSessionStore } from '../state/session';

let seq = 0;

/** 没登录不请求；几次同时在路上时只认最后一次 */
export async function refreshCredits(): Promise<void> {
  if (useSessionStore.getState().status !== 'signedIn') return;
  const { generation } = useCreditStore.getState();
  const mine = ++seq;
  const current = () => mine === seq && generation === useCreditStore.getState().generation;
  try {
    const { credits } = await gql<{ credits: CreditAccount }>(GetCreditsDocument);
    if (current()) useCreditStore.setState({ account: credits, failed: false });
  } catch {
    if (current()) useCreditStore.setState({ failed: true });
  }
}

/** 给 useScreenFocusEffect 用：引用不变。写成行内箭头函数会每次渲染都重拉，拉到又渲染，一直循环 */
export const refreshCreditsOnFocus = () => void refreshCredits();

export async function tipUser(userId: string, amount: number, requestId: string): Promise<void> {
  await gql(TipUserDocument, { userId, amount, requestId });
  await refreshCredits();
}

const CREDIT_ERRORS: Record<string, string> = {
  CREDITS_INSUFFICIENT: 'sendCredits.insufficient',
  CREDITS_UNRECEIVABLE: 'sendCredits.unreceivable',
  USER_NOT_FOUND: 'sendCredits.unreceivable',
  CHAT_BLOCKED: 'chat.errorBlocked',
};
/** 打赏 / 转账失败 → i18n key */
export function creditErrorOf(e: unknown): string {
  const detail = e instanceof ApiError ? e.graphQLErrors[0]?.extensions?.detail : null;
  return (typeof detail === 'string' && CREDIT_ERRORS[detail]) || 'errors.pleaseTryAgain';
}

export type CreditFlow = 'IN' | 'OUT';
type Page = { items: CreditEntry[]; nextCursor: string | null };
const fetchPage = async (cursor: string | null, flow: CreditFlow | null) =>
  (await gql<{ creditHistory: Page }>(GetCreditHistoryDocument, { cursor, limit: 30, flow })).creditHistory;

export function useCreditHistory(flow: CreditFlow | null = null) {
  const [page, setPage] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  /** 正在拉的那次；重拉第一页时旧的翻页结果作废 */
  const run = useRef(0);
  const loadingMore = useRef(false);

  const refresh = useCallback(async () => {
    const mine = ++run.current;
    loadingMore.current = false;
    try {
      const first = await fetchPage(null, flow);
      if (mine !== run.current) return;
      setPage(first);
      setFailed(false);
    } catch {
      if (mine === run.current) setFailed(true);
    }
  }, [flow]);

  const cursor = page?.nextCursor ?? null;
  const loadMore = useCallback(async () => {
    if (cursor == null || loadingMore.current) return;
    const mine = run.current;
    loadingMore.current = true;
    try {
      const next = await fetchPage(cursor, flow);
      if (mine === run.current) setPage((p) => ({ items: [...(p?.items ?? []), ...next.items], nextCursor: next.nextCursor }));
    } catch {
      // 翻页失败：留着已有的，再滚到底会重试
    } finally {
      if (mine === run.current) loadingMore.current = false;
    }
  }, [cursor, flow]);

  // 页面关了就不再写状态
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  return { items: page?.items ?? null, failed, refresh, loadMore };
}
