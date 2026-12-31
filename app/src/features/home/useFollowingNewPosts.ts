/**
 * 关注流的新帖检查（本版新增，参考版没有对应模块；2026-12-21，照 X：有新帖时顶上浮出提示，点了回顶并刷新）。
 *
 * 看着关注页的时候每 CHECK_INTERVAL_MS 查一次最前面几条；切回这一页 / 回到前台时也查，两次之间至少隔 MIN_GAP_MS。
 * 列表里没有的就是新帖。列表不自动换，免得正在看的内容跳走。
 * 只有关注流有：它严格按时间排，「有新帖」才有准确的意思；「最新」和话题按推荐顺序出，刷新换的是下一批，不是更新的帖子。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { FeedElement } from '@quirk/data';
import { fetchFollowingHead, type FollowingHeadPost } from '@quirk/data/queries/followingHead';
import { useSessionStore } from '@quirk/data/state/session';

const CHECK_INTERVAL_MS = 2 * 60 * 1000;
const MIN_GAP_MS = 30 * 1000;
const NONE: FollowingHeadPost[] = [];

export function useFollowingNewPosts({ enabled, loaded }: { enabled: boolean; loaded: readonly FeedElement[] }) {
  // 登录用户（同 useFollowingFeed），游客没有关注流
  const viewerId = useSessionStore((state) => state.user?.id ?? null);
  const [head, setHead] = useState<{ viewerId: string | null; posts: FollowingHeadPost[] }>({ viewerId: null, posts: NONE });
  // 挂载时列表自己刚拉过第一页，不用马上查
  const checkedAt = useRef(0);
  useEffect(() => {
    checkedAt.current = Date.now();
  }, [viewerId]);

  useEffect(() => {
    if (!enabled || !viewerId) return;
    let alive = true;
    const check = () => {
      if (AppState.currentState !== 'active' || Date.now() - checkedAt.current < MIN_GAP_MS) return;
      checkedAt.current = Date.now();
      fetchFollowingHead(viewerId).then(
        (posts) => {
          if (alive) setHead({ viewerId, posts });
        },
        // 离线 / 出错：等下一次
        () => {},
      );
    };
    check();
    const timer = setInterval(check, CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', check);
    return () => {
      alive = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled, viewerId]);

  const newPosts = useMemo(() => {
    if (head.viewerId !== viewerId || head.posts.length === 0) return NONE;
    const ids = new Set(loaded.map((el) => el.id));
    return head.posts.filter((post) => !ids.has(post.id));
  }, [head, loaded, viewerId]);
  const clear = useCallback(() => setHead({ viewerId: null, posts: NONE }), []);
  return { newPosts, clear };
}
