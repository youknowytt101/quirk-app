/**
 * 按下期间页面滚过 / 手指挪开了没有，网页版（2026-12-12，用户报 iPhone 网页版首页拖动、下拉刷新时被当成长按、弹出收藏面板）。
 *
 * 手势库的 Pressable 在 web 上长按不看移动距离（maxDistance 无限大），只靠 pointercancel / 抬手 / 手指移出元素结束计时：
 * - 拖动：浏览器接管滚动后不再发 pointermove，pointercancel 没到（或到晚了）的话，长按计时（网格 280ms）照样走完。
 *   本机脚本复现：按下后只滚列表、不发 pointercancel，收藏面板弹出。
 * - 下拉刷新：列表在顶部，下拉手势（useWebVerticalPull.web）在 touchmove 里 preventDefault 拦住浏览器滚动，没有 scroll 事件，
 *   手指又还在格子范围里，长按照样触发；松手时还会当成点击打开元素。
 * 原生上滚动视图 / 下拉刷新一动就抢走手势，按压被取消。这里补上同样的语义，这次按压不再触发长按和点击，只要：
 * - 按下以后有任何滚动（document 上捕获，元素自己的滚动也算）；按下时列表还在惯性滚动、点一下让它停住也一样不算点击（同原生）；
 * - 或手指离按下的位置超过 MOVE_SLOP（同 RN Pressable 长按允许的移动距离 10）。touchmove / pointermove 都听（捕获、被动，
 *   别的手势 preventDefault 也照样收得到）。
 */
import { useEffect, useMemo, useRef } from 'react';

/** 同原生版 pressScrollGuard.ts（不按名字引它：web 上同名模块解析到本文件） */
export type PressScrollGuard = { begin: (x?: number, y?: number) => void; end: () => void; cancelled: () => boolean };

const MOVE_SLOP = 10;
const LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true };

export function usePressScrollGuard(): PressScrollGuard {
  const state = useRef<{ cancelled: boolean; stop: (() => void) | null }>({ cancelled: false, stop: null });
  useEffect(() => {
    const current = state.current;
    return () => current.stop?.();
  }, []);
  return useMemo(() => {
    const end = () => {
      state.current.stop?.();
      state.current.stop = null;
    };
    return {
      begin: (x?: number, y?: number) => {
        end();
        state.current.cancelled = false;
        // 起点用按下事件的坐标（手势库给的是视口坐标，同 clientX）；拿不到就以第一次移动为起点
        let originX = x != null && Number.isFinite(x) && x >= 0 ? x : null;
        let originY = y != null && Number.isFinite(y) && y >= 0 ? y : null;
        const track = (cx: number, cy: number) => {
          if (originX == null || originY == null) {
            originX = cx;
            originY = cy;
            return;
          }
          if (Math.hypot(cx - originX, cy - originY) > MOVE_SLOP) state.current.cancelled = true;
        };
        const onScroll = () => {
          state.current.cancelled = true;
        };
        const onPointerMove = (e: PointerEvent) => track(e.clientX, e.clientY);
        const onTouchMove = (e: TouchEvent) => {
          const t = e.touches[0];
          if (t != null) track(t.clientX, t.clientY);
        };
        document.addEventListener('scroll', onScroll, LISTENER_OPTIONS);
        document.addEventListener('pointermove', onPointerMove, LISTENER_OPTIONS);
        document.addEventListener('touchmove', onTouchMove, LISTENER_OPTIONS);
        state.current.stop = () => {
          document.removeEventListener('scroll', onScroll, LISTENER_OPTIONS);
          document.removeEventListener('pointermove', onPointerMove, LISTENER_OPTIONS);
          document.removeEventListener('touchmove', onTouchMove, LISTENER_OPTIONS);
        };
      },
      end,
      cancelled: () => state.current.cancelled,
    };
  }, []);
}
