/**
 * 网页版横向列表用鼠标按住拖（2026-12-22 用户反馈来源卡片在网页版左右滑不顺）：浏览器只给触摸和触控板横滑，鼠标按住拖没有反应。
 * scrollView.tsx 给每个横向、不分页的列表挂上（分页的横滑容器靠 scroll-snap，不能这样拖）。
 *
 * - 横着拖过 DRAG_START 才算；算了以后内容 1:1 跟着鼠标，松手按最近的速度滑一段
 * - 开始拖时给按下的元素补一个 pointercancel（同手机上浏览器接管滚动时的做法）：手势库的按压和外层横滑（侧边栏）就此取消，
 *   松手也不算点击；之后的 pointermove 不再往下传
 * - 只管鼠标；触摸、触控板、滚轮照旧由浏览器滚
 */
const DRAG_START = 5;
/** 算松手速度用的时间窗 */
const VELOCITY_WINDOW_MS = 80;
/** 惯性每毫秒剩多少（约等于原生列表的手感）、慢到多少就停（px/ms） */
const DECAY_PER_MS = 0.997;
const STOP_VELOCITY = 0.02;

/** 嵌套时只有最里面那个列表接：已经有人接的 pointerdown */
const taken = new WeakSet<Event>();

export function attachMouseDragScroll(node: HTMLElement, callbacks: { onStart: () => void; onEnd: () => void }): () => void {
  let frame: number | null = null;
  let release: (() => void) | null = null;
  const stopInertia = () => {
    if (frame != null) cancelAnimationFrame(frame);
    frame = null;
  };

  const onPointerDown = (down: PointerEvent) => {
    stopInertia();
    if (down.pointerType !== 'mouse' || down.button !== 0 || taken.has(down) || node.scrollWidth <= node.clientWidth) return;
    taken.add(down);
    const startLeft = node.scrollLeft;
    const target = down.target as Element;
    let dragging = false;
    let samples: { t: number; x: number }[] = [];

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId || e.pointerType !== 'mouse') return;
      const dx = e.clientX - down.clientX;
      const dy = e.clientY - down.clientY;
      if (!dragging) {
        if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
        // 竖着拖：不归这里管（选文字、外层手势）
        if (Math.abs(dy) >= Math.abs(dx)) {
          release?.();
          return;
        }
        dragging = true;
        node.style.userSelect = 'none';
        window.getSelection()?.removeAllRanges();
        target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId, pointerType: 'mouse', bubbles: true }));
        callbacks.onStart();
      }
      e.stopPropagation();
      samples = [...samples.filter((s) => e.timeStamp - s.t <= VELOCITY_WINDOW_MS), { t: e.timeStamp, x: e.clientX }];
      node.scrollLeft = startLeft - dx;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId || !e.isTrusted) return;
      release?.();
      if (!dragging) return;
      // 拖完松手浏览器还会发一次 click：吃掉
      const swallow = (click: Event) => {
        click.stopPropagation();
        click.preventDefault();
      };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 0);
      callbacks.onEnd();
      const recent = samples.filter((s) => e.timeStamp - s.t <= VELOCITY_WINDOW_MS);
      const first = recent[0];
      const last = recent[recent.length - 1];
      if (first == null || last == null || last.t <= first.t) return;
      let velocity = -(last.x - first.x) / (last.t - first.t);
      let left = node.scrollLeft;
      let at = performance.now();
      const step = (now: number) => {
        const dt = Math.max(0, now - at);
        at = now;
        left += velocity * dt;
        velocity *= DECAY_PER_MS ** dt;
        node.scrollLeft = left;
        const max = node.scrollWidth - node.clientWidth;
        frame = Math.abs(velocity) > STOP_VELOCITY && left > 0 && left < max ? requestAnimationFrame(step) : null;
      };
      frame = requestAnimationFrame(step);
    };
    /** 浏览器自己的拖图片 / 拖链接会抢走鼠标 */
    const onDragStart = (e: Event) => e.preventDefault();

    release = () => {
      release = null;
      node.style.userSelect = '';
      document.removeEventListener('pointermove', onMove, { capture: true });
      document.removeEventListener('pointerup', onUp, { capture: true });
      document.removeEventListener('pointercancel', onUp, { capture: true });
      node.removeEventListener('dragstart', onDragStart);
    };
    document.addEventListener('pointermove', onMove, { capture: true });
    document.addEventListener('pointerup', onUp, { capture: true });
    document.addEventListener('pointercancel', onUp, { capture: true });
    node.addEventListener('dragstart', onDragStart);
  };

  node.addEventListener('pointerdown', onPointerDown);
  node.addEventListener('wheel', stopInertia, { passive: true });
  return () => {
    stopInertia();
    release?.();
    node.removeEventListener('pointerdown', onPointerDown);
    node.removeEventListener('wheel', stopInertia);
  };
}
