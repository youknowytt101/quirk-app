/**
 * 注销账号（2026-12-06 本版）：输密码确认后当场删号，服务端 auth.deleteOwnProfile（server/src/graphql/writeSchema.ts）。
 * 参考版这里是发确认邮件（m2779 的位置），本版没有邮件服务，改成密码确认。
 * 失败原因：BAD_USER_INPUT = 密码不对；RATE_LIMITED = 同一账号 15 分钟输错太多次；其余（网络等）归 other。
 * 成功后服务端已吊销全部会话，调用方只需清本地登录态。
 */
import { useCallback } from 'react';
import { useMutation } from 'urql';

import { DeleteOwnProfileDocument } from '../api/documents';
import type { AccountDeletionResult } from '../models/account';
import { useSessionStore } from '../state/session';

export function useDeleteOwnProfile() {
  const [{ fetching }, run] = useMutation(DeleteOwnProfileDocument);

  const deleteOwnProfile = useCallback(
    async (password: string): Promise<AccountDeletionResult> => {
      const userId = useSessionStore.getState().user?.id;
      if (userId == null) return { ok: false, reason: 'other' };
      const result = await run({ input: { userId, password } });
      if (result.error == null && result.data != null) return { ok: true };
      const codes = result.error?.graphQLErrors.map((e) => e.extensions?.code) ?? [];
      if (codes.includes('BAD_USER_INPUT')) return { ok: false, reason: 'wrongPassword' };
      if (codes.includes('RATE_LIMITED')) return { ok: false, reason: 'rateLimited' };
      return { ok: false, reason: 'other' };
    },
    [run],
  );

  return { deleting: fetching, deleteOwnProfile };
}
