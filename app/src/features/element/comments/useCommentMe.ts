/** 登录的我，按评论用户的样子（评论弹窗、帖子页、AI 面板画自己的头像用）；没登录为 null */
import { useMemo } from 'react';

import type { CommentUser } from '@quirk/data/models/comments';
import { useSessionStore } from '@quirk/data/state/session';

export function useCommentMe(): CommentUser | null {
  const user = useSessionStore((s) => s.user);
  return useMemo(
    () => (user ? { id: user.id, username: user.username ?? null, name: user.fullName ?? null, avatar: user.avatar ?? null, isPro: false } : null),
    [user],
  );
}
