/**
 * For You 首屏闸门（2026-12-12，【本版新增】参考版无对应；挂在 m3455 ForYouFeedContent 上）。
 *
 * 首屏的图有结果之前，网络只给首屏：列表只渲染屏幕里的格子（drawDistance 0），随滚动预取也不发。
 * 放开的条件（任一）：
 * - 这份列表第一次可见回调里的有图格子都出图或失败了（features/shared/tiles/tileLoadEvents）
 * - 用户开始拖动（要看下面了，不再等）
 * 放开后 drawDistance 恢复一屏、预取按最近的可见范围补发。每份列表（第一张元素 id 不同算一份：首次加载、下拉刷新、
 * 持久化的上次首屏被新数据换掉）各走一遍。
 * 某张图一直没结果、用户也不拖动时闸门不开：这时用户只在看首屏，屏外格子和预取晚一点没有影响。
 * 「有图格子」和格子、预取同一条规则（tiles/tileImage hasTileImage）：没有图 URL 的格子不出图也不报失败，算进来闸门就永远等不到。
 * 新列表的可见项靠 ForYouFeed 在第一张元素 id 变了时让 FlashList 重算一次（它按名次比较，停在原处不会自己回调）。
 * 用户正在惯性滑旧列表时被新数据换掉，闸门也会关上，直到这份新列表的首屏有结果或用户再拖一下：这时列表内容整个换了，
 * 本来就要从新列表的首屏重新加载。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { isTileSettled, onTileSettled } from '../shared/tiles/tileLoadEvents';

export function useFirstScreenGate(listKey: string | null) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openKeyRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    openKeyRef.current = openKey;
  }, [openKey]);
  const pendingRef = useRef<{ key: string; ids: Set<string> } | null>(null);

  const openFor = useCallback((key: string) => {
    if (pendingRef.current?.key === key) pendingRef.current = null;
    openKeyRef.current = key;
    setOpenKey(key);
  }, []);

  useEffect(
    () =>
      onTileSettled((elementId) => {
        const pending = pendingRef.current;
        if (pending == null || !pending.ids.delete(elementId) || pending.ids.size > 0) return;
        openFor(pending.key);
      }),
    [openFor],
  );

  /** 每次可见回调都调（key：当前列表第一张元素 id；imageIds：当前可见的有图格子）；只认每份列表的第一次 */
  const onViewable = useCallback(
    (key: string | null, imageIds: readonly string[]) => {
      if (key == null || openKeyRef.current === key || pendingRef.current?.key === key) return;
      const ids = new Set(imageIds.filter((id) => !isTileSettled(id)));
      if (ids.size === 0) openFor(key);
      else pendingRef.current = { key, ids };
    },
    [openFor],
  );

  /** 用户开始拖动：直接放开 */
  const onDragStart = useCallback(
    (key: string | null) => {
      if (key != null && openKeyRef.current !== key) openFor(key);
    },
    [openFor],
  );

  return { open: listKey != null && openKey === listKey, onViewable, onDragStart };
}
