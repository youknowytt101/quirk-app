/**
 * 画布的手势物理（2026-12-24，本版自有）。都能在 UI 线程跑（worklet），单测直接调。
 *
 * 惯性用指数衰减：位置 = 起点 + v/k × (1 − e^(−kt))。终点在松手时就知道（调度器提前备好那一屏），和帧率无关
 * ——Reanimated 的 withDecay 每帧把衰减叠乘在速度上，120Hz 比 60Hz 少滑约三成。
 */

/** 衰减系数（1/s），同系统常规滚动手感（每毫秒 ×0.998） */
export const FLING_FRICTION = 2;
const FLING_STOP_SPEED = 8;
const MIN_FLING_SPEED = 60;
const MAX_FLING_SPEED = 9000;
/** 缩放越过上下限时的阻尼指数 */
const RUBBER_EXPONENT = 0.3;

/** 松手速度（屏幕 dp/s）→ 手指方向上还要走多远（屏幕 dp）、走多久；太慢返回 null */
export function planFling(velocityX: number, velocityY: number) {
  'worklet';
  const speed = Math.hypot(velocityX, velocityY);
  if (speed < MIN_FLING_SPEED) return null;
  const capped = Math.min(speed, MAX_FLING_SPEED);
  const seconds = Math.log(capped / FLING_STOP_SPEED) / FLING_FRICTION;
  const distance = (capped - FLING_STOP_SPEED) / FLING_FRICTION;
  return { dx: (velocityX / speed) * distance, dy: (velocityY / speed) * distance, duration: seconds * 1000 };
}

/** withTiming 的缓动：进度 u ∈ [0, 1] → 走完的比例，正好是指数衰减那条曲线 */
export function flingProgress(u: number, durationMs: number) {
  'worklet';
  const k = (FLING_FRICTION * durationMs) / 1000;
  return (1 - Math.exp(-k * u)) / (1 - Math.exp(-k));
}

/** 缩放：上下限之内原样，越过之后越拉越紧 */
export function rubberScale(requested: number, min: number, max: number) {
  'worklet';
  if (requested > max) return max * Math.pow(requested / max, RUBBER_EXPONENT);
  if (requested < min) return min * Math.pow(requested / min, RUBBER_EXPONENT);
  return requested;
}

/** 缩放从 scale 换到 next 时，让离屏幕中心 offset 处的那个世界点不动的镜头坐标 */
export function anchoredCamera(camera: number, offset: number, scale: number, next: number) {
  'worklet';
  return camera + offset / scale - offset / next;
}
