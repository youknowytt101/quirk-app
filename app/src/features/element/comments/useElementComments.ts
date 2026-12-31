/**
 * 【本版新增】元素互动面板的评论状态（2026-11-27）：只在面板打开时加载，状态放组件里（面板关了就丢，下次打开重新拉）。
 *
 * - 头部数字（上传时间 / 查看次数 / 评论数）：repositories.comments.getEngagement
 * - 顶层评论：按 sort 排（默认相关），游标续页（loadMore）；换排序只重拉列表，数字留着；关了再开回到默认排序
 * - 回复：每条顶层各自展开（第一次展开拉第一页，之后「展开更多」续页），自己刚发的回复直接接在后面并展开
 *   元素作者回复过的，第一条回复直接露出来（服务端随列表带来的 ownerReply，当成已经在本地的一条）
 * - 发送：乐观插入（pending），成功换成服务端那条，失败撤掉并把原文还给调用方
 * - 点赞：乐观切换，失败回滚；删除：先从列表拿掉，失败放回
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { repositories } from '@quirk/data';
import { useViewerId } from '@quirk/data/state/session';
import { setTimelineCardCommentCount } from '@quirk/data/queries/timelineCards';
import {
  DEFAULT_COMMENT_SORT,
  type CommentImageDraft,
  type CommentSort,
  type CommentUser,
  type ElementComment,
  type ElementEngagement,
} from '@quirk/data/models/comments';

export type RepliesState = { items: ElementComment[]; nextCursor: string | null; loading: boolean; expanded: boolean; loaded: boolean };

type State = {
  engagement: ElementEngagement & { createdAt?: string | null };
  engagementLoaded: boolean;
  comments: ElementComment[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  error: boolean;
  replies: Record<string, RepliesState>;
};

const emptyReplies: RepliesState = { items: [], nextCursor: null, loading: false, expanded: false, loaded: false };

const initial = (elementId: string): State => ({
  engagement: { elementId, viewCount: 0, saveCount: 0, downloadCount: 0, shareCount: 0, commentCount: 0, createdAt: null },
  engagementLoaded: false,
  comments: [],
  nextCursor: null,
  loading: true,
  loadingMore: false,
  error: false,
  replies: {},
});

/** 一页评论里作者的回复先放进各自的回复列表（还没拉过；第一次展开时和拉回来的合并） */
function ownerReplies(items: readonly ElementComment[]): Record<string, RepliesState> {
  const out: Record<string, RepliesState> = {};
  for (const c of items) if (c.ownerReply) out[c.id] = { ...emptyReplies, items: [c.ownerReply], expanded: true };
  return out;
}

/** 对一条评论（顶层或回复）做同一个改动 */
function mapComment(s: State, id: string, fn: (c: ElementComment) => ElementComment): State {
  const comments = s.comments.map((c) => (c.id === id ? fn(c) : c));
  const replies: Record<string, RepliesState> = {};
  for (const [k, r] of Object.entries(s.replies)) replies[k] = { ...r, items: r.items.map((c) => (c.id === id ? fn(c) : c)) };
  return { ...s, comments, replies };
}

export function useElementComments(elementId: string, active: boolean, me: CommentUser | null) {
  const [state, setState] = useState<State>(() => initial(elementId));
  const [sort, setSort] = useState<CommentSort>(DEFAULT_COMMENT_SORT);
  const viewerId = useViewerId();
  // 面板关掉 / 换元素后，还在路上的请求结果丢掉
  const generation = useRef(0);

  const load = useCallback(() => {
    const gen = ++generation.current;
    setState((s) =>
      s.engagement.elementId === elementId ? { ...initial(elementId), engagement: s.engagement, engagementLoaded: s.engagementLoaded } : initial(elementId),
    );
    Promise.all([repositories.comments.getEngagement(elementId), repositories.comments.listComments(elementId, sort)])
      .then(([engagement, page]) => {
        if (gen !== generation.current) return;
        setState((s) => ({
          ...s,
          engagement,
          engagementLoaded: true,
          comments: page.items,
          nextCursor: page.nextCursor,
          replies: ownerReplies(page.items),
          loading: false,
        }));
      })
      .catch(() => {
        if (gen !== generation.current) return;
        setState((s) => ({ ...s, loading: false, error: true }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 换了看的人（游客登录回来）要重取：赞过没有、不安全的配图给不给
  }, [elementId, sort, viewerId]);

  /** 只重取计数（面板开着时收藏了） */
  const refreshEngagement = useCallback(() => {
    const gen = generation.current;
    repositories.comments
      .getEngagement(elementId)
      .then((engagement) => {
        if (gen === generation.current) setState((s) => ({ ...s, engagement }));
      })
      .catch(() => {});
  }, [elementId]);

  useEffect(() => {
    if (active) load();
    else {
      generation.current++;
      setSort(DEFAULT_COMMENT_SORT);
    }
  }, [active, load]);

  // 请求要读最新状态，但副作用不能放进 setState 的更新函数（StrictMode 下会跑两遍）
  const stateRef = useRef(state);
  stateRef.current = state;
  const inFlight = useRef(new Set<string>());

  const loadMore = useCallback(() => {
    const s = stateRef.current;
    if (s.loading || s.nextCursor == null || inFlight.current.has('more')) return;
    const gen = generation.current;
    inFlight.current.add('more');
    setState((x) => ({ ...x, loadingMore: true }));
    repositories.comments
      .listComments(elementId, sort, s.nextCursor)
      .then((page) => {
        if (gen !== generation.current) return;
        setState((x) => {
          const seen = new Set(x.comments.map((c) => c.id));
          const added = page.items.filter((c) => !seen.has(c.id));
          return {
            ...x,
            comments: [...x.comments, ...added],
            replies: { ...x.replies, ...ownerReplies(added) },
            nextCursor: page.nextCursor,
            loadingMore: false,
          };
        });
      })
      .catch(() => gen === generation.current && setState((x) => ({ ...x, loadingMore: false })))
      .finally(() => inFlight.current.delete('more'));
  }, [elementId, sort]);

  /** 展开 / 续页一条顶层的回复 */
  const loadReplies = useCallback((commentId: string) => {
    const r = stateRef.current.replies[commentId] ?? emptyReplies;
    const key = `replies:${commentId}`;
    if (inFlight.current.has(key)) return;
    // 已经拉过、没有更多：只是展开
    if (r.loaded && r.nextCursor == null) {
      setState((s) => ({ ...s, replies: { ...s.replies, [commentId]: { ...(s.replies[commentId] ?? emptyReplies), expanded: true } } }));
      return;
    }
    const gen = generation.current;
    inFlight.current.add(key);
    setState((s) => ({ ...s, replies: { ...s.replies, [commentId]: { ...(s.replies[commentId] ?? emptyReplies), loading: true } } }));
    repositories.comments
      .listReplies(commentId, r.loaded ? r.nextCursor : null)
      .then((page) => {
        if (gen !== generation.current) return;
        setState((x) => {
          const cur = x.replies[commentId] ?? emptyReplies;
          // 第一次拉之前本地已经插了自己刚发的回复：拉回来的放前面，本地那几条（拉回来里没有的）接在后面
          const base = cur.loaded ? cur.items : [];
          const seen = new Set(base.map((c) => c.id));
          const fetched = page.items.filter((c) => !seen.has(c.id));
          const fetchedIds = new Set(fetched.map((c) => c.id));
          const localOnly = cur.loaded ? [] : cur.items.filter((c) => !fetchedIds.has(c.id));
          const items = [...base, ...fetched, ...localOnly];
          return { ...x, replies: { ...x.replies, [commentId]: { items, nextCursor: page.nextCursor, loading: false, expanded: true, loaded: true } } };
        });
      })
      .catch(
        () =>
          gen === generation.current &&
          setState((x) => ({ ...x, replies: { ...x.replies, [commentId]: { ...(x.replies[commentId] ?? emptyReplies), loading: false } } })),
      )
      .finally(() => inFlight.current.delete(key));
  }, []);

  const collapseReplies = useCallback((commentId: string) => {
    setState((s) => {
      const r = s.replies[commentId];
      return r ? { ...s, replies: { ...s.replies, [commentId]: { ...r, expanded: false } } } : s;
    });
  }, []);

  /**
   * 发评论 / 回复。replyTo 是被点「回复」的那条（顶层或回复）。成功返回 true；失败返回 false（调用方把原文放回输入框、提示）
   */
  const send = useCallback(
    async (body: string, replyTo: ElementComment | null, image: CommentImageDraft | null = null): Promise<unknown> => {
      const gen = generation.current;
      const tempId = `pending_${Date.now()}`;
      const topId = replyTo ? (replyTo.parentId ?? replyTo.id) : null;
      const temp: ElementComment = {
        id: tempId,
        elementId,
        parentId: topId,
        authorId: me?.id ?? '',
        author: me,
        replyToUser: replyTo?.author ?? null,
        body: body.trim(),
        image: image && { ...image, blurhash: null },
        createdAt: new Date().toISOString(),
        likeCount: 0,
        likedByMe: false,
        replyCount: 0,
        isElementOwner: false,
        canDelete: true,
        likedByElementOwner: false,
        ownerReply: null,
        pending: true,
      };
      const insert = (s: State, c: ElementComment): State => {
        if (topId == null) return { ...s, comments: [c, ...s.comments] };
        const r = s.replies[topId] ?? emptyReplies;
        return {
          ...s,
          comments: s.comments.map((x) => (x.id === topId ? { ...x, replyCount: x.replyCount + 1 } : x)),
          replies: { ...s.replies, [topId]: { ...r, items: [...r.items, c], expanded: true } },
        };
      };
      setState((s) => ({ ...insert(s, temp), engagement: { ...s.engagement, commentCount: s.engagement.commentCount + 1 } }));
      try {
        const saved = await repositories.comments.createComment(elementId, body, replyTo?.id ?? null, image);
        if (gen === generation.current) setState((s) => mapComment(s, tempId, () => saved));
        return null;
      } catch (e) {
        if (gen === generation.current) {
          setState((s) => {
            const next = removeLocal(s, tempId);
            return { ...next, engagement: { ...next.engagement, commentCount: Math.max(0, next.engagement.commentCount - 1) } };
          });
        }
        return e ?? new Error('send failed');
      }
    },
    [elementId, me],
  );

  const toggleLike = useCallback((c: ElementComment) => {
    if (c.pending) return;
    const liked = !c.likedByMe;
    const apply = (likedByMe: boolean, likeCount: number) => setState((s) => mapComment(s, c.id, (x) => ({ ...x, likedByMe, likeCount })));
    apply(liked, Math.max(0, c.likeCount + (liked ? 1 : -1)));
    repositories.comments
      .setLiked(c.id, liked)
      .then((r) => apply(r.likedByMe, r.likeCount))
      .catch(() => apply(c.likedByMe, c.likeCount));
  }, []);

  /** 删除；失败返回错误（调用方提示），列表恢复 */
  const remove = useCallback(async (c: ElementComment): Promise<unknown> => {
    const snapshot = stateRef.current;
    const gen = generation.current;
    setState((s) => {
      const removedReplies = c.parentId == null ? (s.replies[c.id]?.items.length ?? 0) : 0;
      const next = removeLocal(s, c.id);
      const dropped = 1 + Math.max(removedReplies, c.parentId == null ? c.replyCount : 0);
      return { ...next, engagement: { ...next.engagement, commentCount: Math.max(0, next.engagement.commentCount - dropped) } };
    });
    try {
      await repositories.comments.deleteComment(c.id);
      return null;
    } catch (e) {
      // 期间换过排序 / 重拉过，列表已经是服务端的了
      if (gen === generation.current) setState(snapshot);
      return e ?? new Error('delete failed');
    }
  }, []);

  // 卡片上的评论数跟着对齐（时间线）
  const { loading, error, engagement } = state;
  useEffect(() => {
    if (active && !loading && !error) setTimelineCardCommentCount(elementId, engagement.commentCount);
  }, [active, loading, error, elementId, engagement.commentCount]);

  return { ...state, sort, setSort, reload: load, refreshEngagement, loadMore, loadReplies, collapseReplies, send, toggleLike, remove };
}

/** 本地拿掉一条（顶层连同它的回复；回复给顶层的回复数减一） */
function removeLocal(s: State, id: string): State {
  const top = s.comments.find((c) => c.id === id);
  if (top) {
    const replies = { ...s.replies };
    delete replies[id];
    return { ...s, comments: s.comments.filter((c) => c.id !== id), replies };
  }
  const replies: Record<string, RepliesState> = {};
  let parentId: string | null = null;
  for (const [k, r] of Object.entries(s.replies)) {
    if (r.items.some((c) => c.id === id)) parentId = k;
    replies[k] = { ...r, items: r.items.filter((c) => c.id !== id) };
  }
  const comments = parentId ? s.comments.map((c) => (c.id === parentId ? { ...c, replyCount: Math.max(0, c.replyCount - 1) } : c)) : s.comments;
  return { ...s, comments, replies };
}
