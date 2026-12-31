/**
 * 本版自有（参考版没有对应模块）。网页版的连续曲率圆角（安卓由 plugins/continuous-corners 在原生层做，规则见 DESIGN.md「圆角」）。
 *
 * 浏览器没有 iOS 那条曲线，用 CSS `corner-shape: superellipse(K)` 拟合：把圆角半径放大到 1.528665 × r（曲线在边上占的长度），
 * K = 1.74 时与连续曲线的最大偏差约 0.007 r（r = 20px 时约 0.15px，看不出）。只有支持 corner-shape 的浏览器（Chrome / Edge 139+）生效，
 * 其他浏览器保持普通圆角。
 *
 * 为什么要跑脚本、不能只写 CSS：曲线放不下时要退回普通圆弧（r = 短边一半时必须是正圆 / 胶囊，头像、胶囊按钮不能变成方圆），
 * 这取决于元素自己的宽高，CSS 拿不到。所以对每个带圆角的元素：读样式写的半径 → 按宽高算平滑程度 s（与安卓 ContinuousCorners 同一算法）
 * → 写内联的放大半径和 corner-*-shape。宽高变了（ResizeObserver）、class / 内联样式变了（MutationObserver）就重算。
 */

const EXTENT = 1.52866498;
const K_CONTINUOUS = 1.74;

type Corner = {
  radius: 'borderTopLeftRadius' | 'borderTopRightRadius' | 'borderBottomRightRadius' | 'borderBottomLeftRadius';
  shape: string;
};

// 顺序：左上、右上、右下、左下
const CORNERS: Corner[] = [
  { radius: 'borderTopLeftRadius', shape: 'corner-top-left-shape' },
  { radius: 'borderTopRightRadius', shape: 'corner-top-right-shape' },
  { radius: 'borderBottomRightRadius', shape: 'corner-bottom-right-shape' },
  { radius: 'borderBottomLeftRadius', shape: 'corner-bottom-left-shape' },
];

type Tracked = {
  /** 样式写的半径（px），0 = 这个角不处理（没圆角，或写的是百分比 / 椭圆角） */
  radii: number[];
  /** 接管前元素自己的内联半径（React Native Web 动态样式写的），重读样式时先还原 */
  inline: string[];
  /** 本模块最后一次写进去的内联半径，用来认出自己触发的 style 变动 */
  written: string[];
};

const tracked = new WeakMap<HTMLElement, Tracked>();
let resizeObserver: ResizeObserver | null = null;
const pending = new Set<HTMLElement>();
let frame = 0;

export function installContinuousCorners() {
  if (resizeObserver != null || typeof document === 'undefined') return;
  if (typeof CSS === 'undefined' || !CSS.supports('corner-shape', 'superellipse(2)')) return;

  resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      const box = entry.borderBoxSize?.[0];
      const w = box ? box.inlineSize : el.offsetWidth;
      const h = box ? box.blockSize : el.offsetHeight;
      apply(el, w, h);
    }
  });

  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'childList') {
        record.addedNodes.forEach((node) => queueTree(node));
        record.removedNodes.forEach((node) => forgetTree(node));
      } else if (record.target instanceof HTMLElement) {
        onAttributeChange(record.target, record.attributeName);
      }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });

  queueTree(document.body);
}

function queueTree(node: Node) {
  if (!(node instanceof HTMLElement)) return;
  pending.add(node);
  node.querySelectorAll<HTMLElement>('*').forEach((child) => pending.add(child));
  schedule();
}

function forgetTree(node: Node) {
  if (!(node instanceof HTMLElement) || resizeObserver == null) return;
  const forget = (el: Element) => {
    if (el instanceof HTMLElement && tracked.has(el)) resizeObserver?.unobserve(el);
  };
  forget(node);
  node.querySelectorAll('*').forEach(forget);
}

function onAttributeChange(el: HTMLElement, attribute: string | null) {
  const state = tracked.get(el);
  if (attribute === 'style') {
    if (state) {
      // 自己写的不算；元素自己（React Native Web）改了内联半径才重读
      if (CORNERS.every((c, i) => el.style[c.radius] === state.written[i])) return;
    } else if (CORNERS.every((c) => el.style[c.radius] === '')) {
      return;
    }
  }
  pending.add(el);
  schedule();
}

function schedule() {
  if (frame !== 0) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const els = [...pending];
    pending.clear();
    for (const el of els) if (el.isConnected) read(el);
  });
}

/** 读样式写的半径；有圆角就接管并交给 ResizeObserver（它会立刻回调一次当前宽高） */
function read(el: HTMLElement) {
  let state = tracked.get(el);
  const wasTracked = state != null;
  if (state) {
    // 先撤掉自己写的放大半径和形状，露出样式本来的值
    CORNERS.forEach((c, i) => {
      const current = el.style[c.radius];
      if (current === state!.written[i]) el.style[c.radius] = state!.inline[i];
      else state!.inline[i] = current;
      el.style.removeProperty(c.shape);
    });
  }
  const computed = getComputedStyle(el);
  const radii = CORNERS.map((c) => parseRadius(computed[c.radius]));
  if (radii.every((r) => r === 0)) {
    if (state) {
      tracked.delete(el);
      resizeObserver?.unobserve(el);
    }
    return;
  }
  if (!state) {
    state = { radii, inline: CORNERS.map((c) => el.style[c.radius]), written: ['', '', '', ''] };
    tracked.set(el, state);
  } else {
    state.radii = radii;
  }
  // 同步写成最终值，不留「还原后」的中间态：MutationObserver 的回调在本帧之后才到，那时内联值已经等于 written，认得出是自己写的；
  // 留到 ResizeObserver 回调再写的话，回调先看到中间态，判成外部改动又排队重读，每帧转一圈停不下来
  apply(el, el.offsetWidth, el.offsetHeight);
  if (!wasTracked) resizeObserver?.observe(el);
}

/** 只处理单个 px 值（圆角）；百分比、椭圆角（两个值）保持浏览器原样 */
function parseRadius(value: string): number {
  const match = /^([\d.]+)px$/.exec(value.trim());
  return match ? Number(match[1]) : 0;
}

/** 与安卓 ContinuousCorners.add 同一算法：先按边长等比缩小半径，再按每条边剩余空间定每个角的平滑程度 s */
function apply(el: HTMLElement, w: number, h: number) {
  const state = tracked.get(el);
  if (!state || w <= 0 || h <= 0) return;
  let [tl, tr, br, bl] = state.radii;
  let f = 1;
  f = fit(f, w, tl + tr);
  f = fit(f, w, bl + br);
  f = fit(f, h, tl + bl);
  f = fit(f, h, tr + br);
  tl *= f;
  tr *= f;
  br *= f;
  bl *= f;
  const top = smoothing(w, tl, tr);
  const bottom = smoothing(w, bl, br);
  const left = smoothing(h, tl, bl);
  const right = smoothing(h, tr, br);
  const corners: [number, number][] = [
    [tl, Math.min(top, left)],
    [tr, Math.min(top, right)],
    [br, Math.min(bottom, right)],
    [bl, Math.min(bottom, left)],
  ];
  corners.forEach(([r, s], i) => {
    const c = CORNERS[i];
    if (state.radii[i] === 0) {
      state.written[i] = el.style[c.radius];
      return;
    }
    const value = `${r * (1 + (EXTENT - 1) * s)}px`;
    el.style[c.radius] = value;
    // 浏览器会把写进去的值规范化，记录读回来的样子，才能认出自己触发的 style 变动
    state.written[i] = el.style[c.radius];
    el.style.setProperty(c.shape, `superellipse(${1 + (K_CONTINUOUS - 1) * s})`);
  });
}

function fit(f: number, length: number, sum: number) {
  return sum > length ? Math.min(f, length / sum) : f;
}

function smoothing(length: number, r1: number, r2: number) {
  const want = (EXTENT - 1) * (r1 + r2);
  if (want <= 0) return 1;
  return Math.max(0, Math.min(1, (length - r1 - r2) / want));
}
