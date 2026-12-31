/**
 * 动效语言（2026-12-22 用户要求整理成一套，优先于参考版量出来的各处散值）。规则和例外见 DESIGN.md「动效」。
 *
 * 时长三档、缓动五条、弹簧三种，数值在 packages/tokens/tokens.ts，页面里只引用这里的，不写数字；`npm run check:design` 会拦。
 * - 点按反馈、淡出、小控件的状态：fast
 * - 淡入、滑块、换色、小位移：base
 * - 大块面积的位移和变形：slow
 * - 退场不比进场慢；跟手松开以后一律用 settle 弹簧，不回弹
 *
 * 留在各自组件里的例外（在 scripts/check-design.mjs 登记）：循环动画的周期、引导手势的逐段关键帧、
 * 画布首次揭示和付费墙大图这类一次性的展示动画、媒体翻页的物理弹簧。
 *
 * 减弱动态（系统「移除动画」）：Reanimated 的 withTiming / withSpring / withRepeat / 进退场动画
 * 默认就是 ReduceMotion.System（animation/util.ts getReduceMotionFromConfig），开了就直接跳到终值，
 * 所以这些不用再手写守卫。要手写 useReducedMotion() 的只有 Reanimated 管不到的东西：
 * Lottie 的 progress、useDerivedValue 里自己算的插值、JS 侧的 setTimeout 编排、原生 Modal / 原生面板的动画。
 */
import { Easing } from 'react-native-reanimated';

export { MOTION_DURATION, MOTION_SPRING } from '@quirk/tokens/tokens';

/** 缓动。不写 easing 时是 Reanimated 缺省的 inOut(quad)，淡入淡出和换色用缺省就行 */
export const MOTION_EASING = {
  /** 进场、位移、缩放收尾 */
  decelerate: Easing.out(Easing.cubic),
  /** 退场 */
  accelerate: Easing.bezier(0.4, 0, 1, 1),
  /** 从一个状态到另一个状态，两头都停着 */
  standard: Easing.inOut(Easing.ease),
  /** 要引起注意的进场：提示条、付费墙大图、画布揭示 */
  emphasized: Easing.bezier(0.22, 1, 0.36, 1),
  /** 无限旋转、跟着时间轴走的进度 */
  linear: Easing.linear,
} as const;
