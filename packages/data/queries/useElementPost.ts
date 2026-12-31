/**
 * 元素的帖子标题 / 正文（ElementTile.post，互动面板 PostText 用）：进程内按元素缓存，切回同一个元素不闪。
 * undefined = 还没取到；null = 没有帖子（或取不到）。
 * 2026-12-05 从 features/element/comments/PostText.tsx 挪进数据层（页面不直接碰 Document / graphqlClient）。
 */
import { useEffect, useState } from 'react';

import { gql } from '../api/graphqlClient';
import { ElementPostDocument } from '../api/documents';
import type { ElementPostInfo } from '../models/post';

type Data = { elementView: { element: { post?: ElementPostInfo | null } | null } | null };

const cache = new Map<string, ElementPostInfo | null>();

export function useElementPost(elementId: string): ElementPostInfo | null | undefined {
  const [post, setPost] = useState(() => cache.get(elementId));
  useEffect(() => {
    let cancelled = false;
    setPost(cache.get(elementId));
    gql<Data>(ElementPostDocument, { id: elementId })
      .then((r) => {
        const p = r.elementView?.element?.post ?? null;
        cache.set(elementId, p);
        if (!cancelled) setPost(p);
      })
      .catch(() => {
        if (!cancelled) setPost((current) => current ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [elementId]);
  return post;
}
