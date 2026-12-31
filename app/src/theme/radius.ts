/**
 * 本版自有（参考版没有对应模块）。圆角规则（2026-12-18 用户定，优先于参考版数值），完整说明见 DESIGN.md「圆角」。
 *
 * 1. 曲线：所有圆角都画成连续曲率曲线（iOS cornerCurve = .continuous 同款）。安卓由 plugins/continuous-corners 在原生层统一做，
 *    网页版由 platform/web/continuousCorners.ts 统一做，iOS 由 babel/continuousCorners.js 在编译时补 borderCurve；业务代码照常写 borderRadius，不用也不要手写 borderCurve。
 * 2. 同心：圆角元素贴着圆角容器的角放时，内圆角 = 外圆角 − 两条边之间的距离，用下面的 concentricRadius 算，别手填结果。
 * 3. 胶囊 / 圆（按钮、头像、药丸）是独立的形状，不套同心规则，保持半径 = 高度一半。
 */

/** 同心圆角：outer 是容器圆角，inset 是内元素边缘到容器边缘的距离（padding / inset 等）；小于 0 取 0。 */
export function concentricRadius(outer: number, inset: number): number {
  return Math.max(0, outer - inset);
}
