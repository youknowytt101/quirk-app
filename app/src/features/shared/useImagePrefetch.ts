/**
 * 列表图片预取（m2652 useImagePrefetch）。
 *
 * - 取 `items.slice(startIndex, startIndex + limit)`，经 getUri 转成 URL，留非空字符串
 * - 缺省：enabled true、limit 6、startIndex 0、dedupe true（URL 列表按 JSON 去重，内容不变不重发）、defer true（requestIdleCallback）
 * - 只在页面 focus 时发；blur 时 abort 在途预取、取消还没跑的 idle 回调；卸载同样 abort
 * - 每次发新一批先 abort 上一批；prefetch 函数由调用方传（各网格用 m541 prefetchDisk，For You 用 prefetch）
 *
 * 没有导航上下文时当作一直 focus（参考版 use(NavigationContext) 为空的分支）。
 */
import { NavigationContext } from '@react-navigation/native';
import { use, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { scheduleIdle } from '../../utils/idleCallback';
import type { PrefetchOptions, PrefetchSource } from '../../utils/imagePrefetch';

export type ImagePrefetchFn = (sources: PrefetchSource[], options: Pick<PrefetchOptions, 'signal'>) => Promise<boolean> | boolean;

/** 【本版新增 2026-11-21】带 cacheKey 的预取源（和显示处 AppImage 的 cacheKey 一致才命中，见 utils/imagePrefetch） */
export type KeyedPrefetchUri = { uri: string; cacheKey?: string | null };

export type UseImagePrefetchOptions<T> = {
  enabled?: boolean;
  limit?: number;
  startIndex?: number;
  getUri: (item: T) => string | KeyedPrefetchUri | null | undefined;
  prefetch: ImagePrefetchFn;
  dedupe?: boolean;
  defer?: boolean;
};

/** 原 _temp（本版：字符串统一成 { uri }，空 uri 去掉） */
const toKeyedUri = (value: string | KeyedPrefetchUri | null | undefined): KeyedPrefetchUri | null => {
  if (typeof value === 'string') return value.length > 0 ? { uri: value } : null;
  return value != null && typeof value.uri === 'string' && value.uri.length > 0 ? value : null;
};
const isKeyedUri = (value: KeyedPrefetchUri | null): value is KeyedPrefetchUri => value != null;

export function useImagePrefetch<T>(items: readonly T[], options: UseImagePrefetchOptions<T>) {
  const { enabled = true, limit = 6, startIndex = 0, getUri, prefetch, dedupe = true, defer = true } = options;
  const navigation = use(NavigationContext);
  const focusedRef = useRef(true); // slot4
  /** slot5（本版存取消函数：网页版 Safari 没有 requestIdleCallback，见 utils/idleCallback） */
  const cancelIdleRef = useRef<(() => void) | null>(null);
  const controllerRef = useRef<AbortController | null>(null); // slot6
  const prefetchRef = useRef(prefetch); // slot7
  useLayoutEffect(() => {
    prefetchRef.current = prefetch;
  }, [prefetch]);

  /** t8 */
  const abortCurrent = useCallback(() => {
    if (controllerRef.current != null) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
  }, []);

  // t9：跟踪 focus / blur
  useEffect(() => {
    if (navigation == null) {
      focusedRef.current = true;
      return () => abortCurrent();
    }
    focusedRef.current = navigation.isFocused?.() ?? true;
    const offFocus = navigation.addListener?.('focus', () => {
      focusedRef.current = true;
    });
    const offBlur = navigation.addListener?.('blur', () => {
      focusedRef.current = false;
      abortCurrent();
      cancelIdleRef.current?.();
      cancelIdleRef.current = null;
    });
    return () => {
      offFocus?.();
      offBlur?.();
      abortCurrent();
    };
  }, [navigation, abortCurrent]);

  const uris =
    items.length !== 0
      ? items
          .slice(startIndex, startIndex + limit)
          .map((item) => toKeyedUri(getUri(item)))
          .filter(isKeyedUri)
      : [];
  const key = JSON.stringify(uris);
  const dedupedUris = useMemo(() => JSON.parse(key) as KeyedPrefetchUri[], [key]);
  const list = dedupe ? dedupedUris : uris;

  // t14
  useEffect(() => {
    if (enabled !== true || list.length === 0 || focusedRef.current !== true) {
      abortCurrent();
      return;
    }
    const sources = list.map(({ uri, cacheKey }) => ({ uri, cacheKey })); // 原 _temp2
    const controller = new AbortController();
    abortCurrent();
    controllerRef.current = controller;
    const runPrefetch = () => {
      Promise.resolve(prefetchRef.current(sources, { signal: controller.signal })).finally(() => {
        if (controllerRef.current === controller) controllerRef.current = null;
      });
    };
    if (!defer) {
      if (!controller.signal.aborted && focusedRef.current === true) runPrefetch();
      return () => {
        if (controllerRef.current === controller) {
          controller.abort();
          controllerRef.current = null;
        }
      };
    }
    const cancelIdle = scheduleIdle(() => {
      if (cancelIdleRef.current === cancelIdle) cancelIdleRef.current = null;
      if (!controller.signal.aborted && focusedRef.current === true) runPrefetch();
    });
    cancelIdleRef.current = cancelIdle;
    return () => {
      cancelIdleRef.current?.();
      cancelIdleRef.current = null;
      if (controllerRef.current === controller) {
        controller.abort();
        controllerRef.current = null;
      }
    };
  }, [enabled, list, defer, abortCurrent]);
}
