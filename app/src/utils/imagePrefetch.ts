/**
 * 图片预取包装（m541：prefetch / prefetchDisk / getDiskCacheUri，依赖 F9 的 expo-image 补丁 cancelPrefetch）。
 *
 * - prefetch(sources, options)：sources 是 `{ uri }` 列表，取有 uri 的（参考版 flatMap(s => s.uri ? [s.uri] : [])），
 *   一个都没有直接返回 false；每次调用自增 prefetchRequestId 传给原生
 * - options：字符串当 cachePolicy（原 resolvePrefetchOptions），对象取 cachePolicy / signal，null 当 {}
 * - signal：调用时已 abort → 发出请求后立刻 cancelPrefetch，返回 false；之后 abort → cancelPrefetch，返回 false；
 *   请求先结束就移除监听，返回原生结果。原生 prefetch 抛错一律当 false，cancelPrefetch 的错误吞掉
 * - prefetchDisk：同 prefetch，cachePolicy 固定 'disk'（原生补丁里 DISK = 跳过内存缓存只落盘）
 * - getDiskCacheUri：Image.getCachePathAsync，取不到或出错为 null；绝对路径补 'file://'
 *
 * 【本版专有】随包图片是资源号（不是 `{ uri }`），按参考版的取法自然被跳过。
 */
import { Image } from 'expo-image';

import { mediaUrl } from '@quirk/data/endpoints';

export type PrefetchCachePolicy = 'disk' | 'memory-disk' | 'memory';
export type PrefetchOptions = { cachePolicy?: PrefetchCachePolicy; signal?: AbortSignal | null };
/**
 * 【本版新增 2026-11-21】cacheKey：显示处 `<AppImage cacheKey>` 用的同一个键（如 `元素 id:thumb`）。
 * Glide 磁盘缓存按 cacheKey 存，不带键按 URL 预取的话，显示处永远命中不了。
 */
export type PrefetchSource = { uri?: string | null; cacheKey?: string | null } | number | null | undefined;

let lastPrefetchRequestId = 0;

/** 原 resolvePrefetchOptions */
function resolvePrefetchOptions(options: PrefetchCachePolicy | PrefetchOptions | null | undefined): PrefetchOptions {
  if (typeof options === 'string') return { cachePolicy: options };
  return options ?? {};
}

function entriesOf(sources: readonly PrefetchSource[]): { uri: string; cacheKey: string | null }[] {
  return sources.flatMap((source) =>
    // C-01：媒体 URL 换成当前媒体域名（存下来的老 URL 也能用）
    source != null && typeof source === 'object' && source.uri ? [{ uri: mediaUrl(source.uri), cacheKey: source.cacheKey ?? null }] : [],
  );
}

/** m541 prefetch */
export async function prefetch(sources: readonly PrefetchSource[], options?: PrefetchCachePolicy | PrefetchOptions | null): Promise<boolean> {
  const entries = entriesOf(sources);
  if (entries.length === 0) return false;
  const uris = entries.map((entry) => entry.uri);
  // 都没键就不传（和参考版调用一样），有一个带键就整组对齐传
  const cacheKeys = entries.some((entry) => entry.cacheKey != null) ? entries.map((entry) => entry.cacheKey) : undefined;
  const { cachePolicy, signal } = resolvePrefetchOptions(options);
  lastPrefetchRequestId += 1;
  const prefetchRequestId = lastPrefetchRequestId;
  const cancelPrefetch = () => {
    Image.cancelPrefetch(prefetchRequestId).catch(() => undefined);
  };
  const request = Image.prefetch(uris, { cachePolicy, prefetchRequestId, cacheKeys }).catch(() => false);
  if (signal == null) return request;
  if (signal.aborted) {
    cancelPrefetch();
    return false;
  }
  return new Promise<boolean>((resolve) => {
    const handleAbort = () => {
      signal.removeEventListener('abort', handleAbort);
      cancelPrefetch();
      resolve(false);
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    request.then((result) => {
      signal.removeEventListener('abort', handleAbort);
      resolve(result);
    });
  });
}

/**
 * 【本版专有】F11 预取钩子的 getUri 用：页面模型的 ImageSource 取 `{ uri }` 的 uri，随包资源号返回 null。
 * 参考版各网格的 getUri 是按格子尺寸算的缩略图 URL（m2176 / m1725），随元素领域迁移再换，待确认。
 */
export function uriOfImageSource(source: unknown): string | null {
  if (source != null && typeof source === 'object' && !Array.isArray(source) && 'uri' in source) {
    const uri = (source as { uri?: unknown }).uri;
    return typeof uri === 'string' ? uri : null;
  }
  return null;
}

/** m541 prefetchDisk */
export function prefetchDisk(sources: readonly PrefetchSource[], options?: Omit<PrefetchOptions, 'cachePolicy'> | null) {
  return prefetch(sources, { ...options, cachePolicy: 'disk' });
}

/** m541 getDiskCacheUri */
export async function getDiskCacheUri(cacheKey: string): Promise<string | null> {
  let path: string | null;
  try {
    path = await Image.getCachePathAsync(cacheKey);
  } catch {
    return null;
  }
  if (path == null) return null;
  return path.startsWith('/') ? `file://${path}` : path;
}
