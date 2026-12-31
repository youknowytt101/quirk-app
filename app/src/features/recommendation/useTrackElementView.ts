/**
 * 图片页 / 视频页 / 帖子页的浏览上报（原 useTrackElementView，静态分析 1125731）：
 * - 元素成为当前元素：ViewElement({ userId, elementIds: [id] })，记下开始时间；
 * - 离开这个元素（视频页滑到下一个 / 关页面）或 App 切后台：RecordElementEvent(ELEMENT_VIEWED, viewTime = 停留毫秒)，
 *   回到前台重新开始计时（参考版 onAppStateChange：background / inactive 时结束当前这次）。
 * 上报失败丢掉。
 * contextId（本版加的，推荐 V2 埋点）：来源页上下文（相关元素 = 种子 id 等），两条都带。
 *
 * 【本版 2026-12-15】只有打开时的那一个（从列表点进来的）报 ViewElement（服务端记 open）；
 * 之后视频页上下滑到的（含滑回点开的那个）报 RecordElementEvent(ELEMENT_SWIPED_TO)（服务端记 swipe）：
 * 划过一串不该记成点开了一串，推荐会把「划过」当成「挑中」。
 * 从帖子页点图进来的由帖子页报打开（alreadyOpened），这里不再报；失焦时传 null，两页的停留时长不重复算。
 * 停留时长两种都照报，滑到后停得久仍是兴趣信号。
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { repositories } from '@quirk/data';

type Current = { elementId: string; startMs: number; slateId: string | null };

export function useTrackElementView(
  elementId: string | null | undefined,
  userInteractionSource: string,
  slateId?: string | null,
  contextId?: string | null,
  alreadyOpened = false,
) {
  const current = useRef<Current | null>(null);
  /** 上一次报「成为当前元素」的是哪张：null = 这一页还没报过（下一张就是点开的那张）；同一张只是依赖变了不重报 */
  const lastEntered = useRef<string | null>(alreadyOpened ? (elementId ?? null) : null);

  useEffect(() => {
    if (elementId == null) return;
    const start = () => {
      current.current = { elementId, startMs: Date.now(), slateId: slateId ?? null };
    };
    const finish = () => {
      const c = current.current;
      current.current = null;
      if (c == null) return;
      repositories.element
        .recordEvent({
          elementId: c.elementId,
          eventType: 'ELEMENT_VIEWED',
          viewTime: Date.now() - c.startMs,
          userInteractionSource,
          slateId: c.slateId,
          contextId,
        })
        .catch(() => {});
    };
    if (lastEntered.current == null) {
      repositories.element.recordView(elementId, userInteractionSource, slateId, contextId).catch(() => {});
    } else if (lastEntered.current !== elementId) {
      repositories.element
        .recordEvent({ elementId, eventType: 'ELEMENT_SWIPED_TO', userInteractionSource, slateId: slateId ?? null, contextId })
        .catch(() => {});
    }
    lastEntered.current = elementId;
    start();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (current.current == null) start();
      } else finish();
    });
    return () => {
      sub.remove();
      finish();
    };
  }, [elementId, userInteractionSource, slateId, contextId]);
}
