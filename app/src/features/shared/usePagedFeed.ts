/** 分页 Feed 的通用加载逻辑：首屏、下拉刷新、到底加载下一页。 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Page } from '@quirk/data';

type Status = 'loading' | 'ready' | 'error';

export function usePagedFeed<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [isFetchingMore, setFetchingMore] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(true);
  const loadingMoreRef = useRef(false);

  const loadFirst = useCallback(async () => {
    try {
      const page = await fetchPage(null);
      cursorRef.current = page.nextCursor;
      hasMoreRef.current = page.nextCursor !== null;
      setItems(page.items);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [fetchPage]);

  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadFirst();
    setRefreshing(false);
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (!hasMoreRef.current || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setFetchingMore(true);
    try {
      const page = await fetchPage(cursorRef.current);
      cursorRef.current = page.nextCursor;
      hasMoreRef.current = page.nextCursor !== null;
      setItems((prev) => [...prev, ...page.items]);
    } catch {
      // 翻页失败：保留已有内容，下次滚到底再试（参考版 urql 同样只在首屏显示错误态）
    } finally {
      loadingMoreRef.current = false;
      setFetchingMore(false);
    }
  }, [fetchPage]);

  const retry = useCallback(() => {
    setStatus('loading');
    loadFirst();
  }, [loadFirst]);

  // 不显示下拉刷新动画、静默重拉第一页（返回本页时同步别处的改动，如元素页删除元素后参考版 urql 缓存自动更新列表）
  return { items, status, refreshing, isFetchingMore, refresh, loadMore, retry, reloadSilently: loadFirst };
}
