/**
 * 对应m2059 easeGradient（react-native-easing-gradient）：
 * 每段过渡默认插 12 个额外色标，缓动 cubic-bezier(0.42, 0, 0.58, 1)。
 * 这里只处理"同一颜色、不同透明度"的情况，输出每个色标的位置和不透明度。
 */

function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      const d = sampleDX(t);
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(Math.min(1, Math.max(0, t)));
  };
}

const EASE_IN_OUT = cubicBezier(0.42, 0, 0.58, 1);
const EXTRA_COLOR_STOPS_PER_TRANSITION = 12;

export type GradientStop = { offset: number; opacity: number };

/** 从 fromOpacity 渐到 toOpacity（位置 0 → 1），共 EXTRA+2 个色标 */
export function easeOpacityStops(fromOpacity: number, toOpacity: number): GradientStop[] {
  const count = EXTRA_COLOR_STOPS_PER_TRANSITION + 1;
  const stops: GradientStop[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    stops.push({ offset: t, opacity: fromOpacity + (toOpacity - fromOpacity) * EASE_IN_OUT(t) });
  }
  return stops;
}
