/**
 * 居中对话框内容进出场的 web 实现（原生版和参考版数值见 dialogMotion.ts）。
 *
 * Reanimated 在 web 上的进出场是 CSS 动画，只认预设动画和 Keyframe；原生版那种自定义 worklet（withSpring / withTiming 组合）
 * 在 web 上被直接跳过（会打警告），对话框内容没有任何动画就出现。这里把原生版的同一组曲线按时间采样成 Keyframe：
 * - 进场：opacity 按 withTiming 缺省缓动（Easing.inOut(quad)）在 MOTION_DURATION.fast 内 0→1；scale 按 MOTION_SPRING.dialog 的
 *   弹簧解析解 0.97→1（过阻尼不回弹；overshootClamping 时越过终值就钳住），时长取到弹簧停稳
 * - 出场：opacity 1→0、scale 1→0.97，MOTION_DURATION.fast 内同一缓动
 * 关键帧之间是线性插值（web 上 Keyframe 的逐帧缓动只有几种 ease-in 曲线可选），所以采样要密：每 SAMPLE_STEP_PERCENT 一帧。
 */
import { Keyframe } from 'react-native-reanimated';

import { MOTION_DURATION, MOTION_SPRING } from '../theme/motion';

const SAMPLE_STEP_PERCENT = 5;
/** 弹簧离终值小于这个比例（相对起止距离）算停稳 */
const SPRING_REST_RATIO = 0.01;
const SPRING_MAX_MS = 1000;
const SCALE_FROM = 0.97;

/** withTiming 的缺省缓动 Easing.inOut(Easing.quad) */
function inOutQuad(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
}

/** 初速度 0 的弹簧在 t 毫秒时离终值的位移（起点位移 x0） */
function springDisplacement(x0: number, tMs: number) {
  const { stiffness: k, damping: c, mass: m, overshootClamping } = MOTION_SPRING.dialog;
  const t = tMs / 1000;
  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  let x: number;
  if (zeta > 1) {
    const root = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - root);
    const r2 = -omega0 * (zeta + root);
    const a = (x0 * r2) / (r2 - r1);
    x = a * Math.exp(r1 * t) + (x0 - a) * Math.exp(r2 * t);
  } else if (zeta === 1) {
    x = x0 * (1 + omega0 * t) * Math.exp(-omega0 * t);
  } else {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    x = Math.exp(-zeta * omega0 * t) * (x0 * Math.cos(omegaD * t) + ((zeta * omega0 * x0) / omegaD) * Math.sin(omegaD * t));
  }
  // 越过终值（符号和起点相反）时钳在终值
  if (overshootClamping && x * x0 < 0) return 0;
  return x;
}

function springSettleMs(x0: number) {
  for (let t = 0; t <= SPRING_MAX_MS; t += 1) {
    if (Math.abs(springDisplacement(x0, t)) <= Math.abs(x0) * SPRING_REST_RATIO) return t;
  }
  return SPRING_MAX_MS;
}

type Frame = { opacity: number; transform: [{ scale: number }] };

function sampled(durationMs: number, frameAt: (tMs: number) => { opacity: number; scale: number }) {
  const definitions: Record<number, Frame> = {};
  for (let p = 0; p <= 100; p += SAMPLE_STEP_PERCENT) {
    const { opacity, scale } = frameAt((durationMs * p) / 100);
    definitions[p] = { opacity, transform: [{ scale }] };
  }
  // 0 和 100 两帧上面的循环一定会写（0、100 都是步长的整数倍），类型上看不出来
  return new Keyframe(definitions as Record<number, Frame> & { 0: Frame; 100: Frame }).duration(durationMs);
}

const scaleX0 = SCALE_FROM - 1;
const enterMs = Math.max(MOTION_DURATION.fast, springSettleMs(scaleX0));

// 最后一帧放终值 1：弹簧到 enterMs 时还差 SPRING_REST_RATIO 那一点，动画结束停在最后一帧，不补齐会一直是 0.9997 倍
export const dialogContentEntering = sampled(enterMs, (t) => ({
  opacity: inOutQuad(Math.min(1, t / MOTION_DURATION.fast)),
  scale: t >= enterMs ? 1 : 1 + springDisplacement(scaleX0, t),
}));

export const dialogContentExiting = sampled(MOTION_DURATION.fast, (t) => {
  const progress = inOutQuad(t / MOTION_DURATION.fast);
  return { opacity: 1 - progress, scale: 1 - (1 - SCALE_FROM) * progress };
});
