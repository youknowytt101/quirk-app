/**
 * 竖向下拉手势的网页版（下拉刷新、合集相似页下拉返回、面板下拉关闭）。
 *
 * 手势库在 web 上给手势容器设 touch-action: none，而 touch-action 会被所有上层一起限制：
 * 包在列表外面的下拉手势会让手机浏览器里整个列表都滑不动。竖向下拉又和竖向滚动同方向，
 * 改成 pan-y 的话浏览器一接管滚动就会取消手势。所以网页版不用手势库，直接听原生触摸事件：
 * 按下 → 第一次移动超过判定距离时问 shouldActivate（在顶部、往下拉才接管）→ 接管后 touchmove 里 preventDefault
 * 拦住浏览器滚动，持续回调 onMove → 松手回调 onEnd。没接管的触摸完全交给浏览器（正常滚动）。
 * - 只跟按下的那一根手指（按 identifier 找），它抬起 / 被取消就结算；
 * - 这次触摸里出现过第二根手指、又还没接管的，整次都不接管（双指缩放等交给浏览器 / 其他手势），全部抬起后才复位；
 * - 判定那一刻 touchmove 已经不可取消（浏览器已开始滚动 / 回弹）就不接管，免得位移和浏览器滚动叠在一起；
 * - 松手速度按最近 VELOCITY_WINDOW_MS 内的移动算（同手势库），停住一会儿再松手速度为 0。
 * - touchmove / touchend / touchcancel 同时挂在这次触摸的目标元素上（2026-12-12）：手指下的元素在触摸中被列表回收 / 换掉、
 *   离开 DOM 后，事件只发给那个脱离的元素、不再冒泡到容器。以前抬手丢了 touchId 就一直占着，这个容器之后的下拉（刷新 / 关面板）
 *   全都不再响应；同一个事件冒泡上来按对象去重。万一还是丢了，下一次只有一根手指的按下会先把上一次结算掉。
 * 返回回调 ref：挂到要听手势的那个 View 上（节点换了会自动重新挂）。
 */
import { useCallback, useRef } from 'react';
import type { ViewInstance } from 'react-native';

import type { VerticalPullHandlers } from './useWebVerticalPull';

export type { VerticalPullHandlers } from './useWebVerticalPull';

const DEFAULT_DECISION_DISTANCE = 4;
/** 算松手速度用的时间窗 */
const VELOCITY_WINDOW_MS = 100;

type Sample = { y: number; t: number };

function findTouch(list: TouchList, id: number): Touch | null {
  for (let i = 0; i < list.length; i += 1) {
    const t = list.item(i);
    if (t != null && t.identifier === id) return t;
  }
  return null;
}

/** 时间窗内首尾两个采样算竖向速度（px/s）；窗内不足两个采样为 0 */
function velocityAt(samples: Sample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0]!;
  const last = recent[recent.length - 1]!;
  const dt = last.t - first.t;
  return dt > 0 ? ((last.y - first.y) / dt) * 1000 : 0;
}

export function useWebVerticalPull(handlers: VerticalPullHandlers): (node: ViewInstance | null) => void {
  const latest = useRef(handlers);
  latest.current = handlers;
  const detach = useRef<(() => void) | null>(null);

  return useCallback((view: ViewInstance | null) => {
    detach.current?.();
    detach.current = null;
    const node = view as unknown as HTMLElement | null;
    if (node == null || typeof node.addEventListener !== 'function') return;

    /** 跟踪的手指；null = 没有进行中的触摸 */
    let touchId: number | null = null;
    let startX = 0;
    let startY = 0;
    let decided = false;
    let active = false;
    let samples: Sample[] = [];
    let target: EventTarget | null = null;
    let lastDy = 0;
    /** 目标元素上和容器上会各收到一次同一个事件：处理过的跳过 */
    let handledMove: Event | null = null;
    let handledEnd: Event | null = null;

    const detachTarget = () => {
      if (target == null) return;
      target.removeEventListener('touchmove', onMove as EventListener);
      target.removeEventListener('touchend', onEnd as EventListener);
      target.removeEventListener('touchcancel', onEnd as EventListener);
    };

    const reset = () => {
      detachTarget();
      touchId = null;
      decided = false;
      active = false;
      samples = [];
      target = null;
      lastDy = 0;
    };

    const onStart = (e: TouchEvent) => {
      // 上一次触摸的抬手没收到（见文件头），现在只有这一根手指：先把上一次结算掉
      if (touchId != null && e.touches.length === 1) {
        if (active) latest.current.onEnd(lastDy, 0);
        reset();
      }
      if (touchId != null) {
        // 又落下一根手指：接管中的照旧只跟原来那根；还没判定的这次不再接管
        if (!active) decided = true;
        return;
      }
      const t = e.changedTouches[0];
      if (t == null) return;
      touchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
      // 一开始就是多指（几根手指同时落下）：不算下拉
      decided = e.touches.length !== 1;
      active = false;
      samples = [{ y: t.clientY, t: e.timeStamp }];
      target = e.target;
      if (target != null && target !== node) {
        target.addEventListener('touchmove', onMove as EventListener, { passive: false });
        target.addEventListener('touchend', onEnd as EventListener);
        target.addEventListener('touchcancel', onEnd as EventListener);
      }
    };

    function onMove(e: TouchEvent) {
      if (e === handledMove) return;
      handledMove = e;
      if (touchId == null) return;
      const t = findTouch(e.touches, touchId);
      if (t == null) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (!decided) {
        const d = latest.current.decisionDistance ?? DEFAULT_DECISION_DISTANCE;
        if (Math.abs(dx) < d && Math.abs(dy) < d) return;
        decided = true;
        active = e.cancelable && latest.current.shouldActivate(dx, dy, target);
      }
      if (!active) return;
      if (e.cancelable) e.preventDefault();
      samples.push({ y: t.clientY, t: e.timeStamp });
      if (samples.length > 32) samples = samples.filter((s) => e.timeStamp - s.t <= VELOCITY_WINDOW_MS);
      lastDy = dy;
      latest.current.onMove(dy);
    }

    function onEnd(e: TouchEvent) {
      if (e === handledEnd) return;
      handledEnd = e;
      if (touchId == null) return;
      const t = findTouch(e.changedTouches, touchId);
      if (t == null) {
        // 抬起的是别的手指：没接管、也没有手指按着了就复位
        if (!active && e.touches.length === 0) reset();
        return;
      }
      if (active) {
        samples.push({ y: t.clientY, t: e.timeStamp });
        latest.current.onEnd(t.clientY - startY, velocityAt(samples, e.timeStamp));
        reset();
        return;
      }
      // 没接管：还有别的手指按着时保持「已判定、不接管」，等全部抬起
      if (e.touches.length === 0) reset();
      else {
        touchId = -1;
        decided = true;
      }
    }

    node.addEventListener('touchstart', onStart, { passive: true });
    node.addEventListener('touchmove', onMove, { passive: false });
    node.addEventListener('touchend', onEnd);
    node.addEventListener('touchcancel', onEnd);
    detach.current = () => {
      detachTarget();
      node.removeEventListener('touchstart', onStart);
      node.removeEventListener('touchmove', onMove);
      node.removeEventListener('touchend', onEnd);
      node.removeEventListener('touchcancel', onEnd);
    };
  }, []);
}
