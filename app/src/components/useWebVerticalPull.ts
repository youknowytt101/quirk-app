/**
 * 竖向下拉手势的网页版接法（web 实现见 useWebVerticalPull.web.ts）。App 端不用：下拉照旧走手势库的 GestureDetector，这里返回 undefined。
 */
import type { ViewInstance } from 'react-native';

export type VerticalPullHandlers = {
  /** 手指第一次移动超过判定距离时调用（target 是按下时的元素）：返回 true 接管这次拖动（之后不让浏览器滚动） */
  shouldActivate: (dx: number, dy: number, target: EventTarget | null) => boolean;
  /** 判定距离，缺省 4 */
  decisionDistance?: number;
  /** 接管后每次移动：相对按下点的竖向位移 */
  onMove: (translationY: number) => void;
  /** 接管后松手 / 被打断：竖向位移、竖向速度（px/s） */
  onEnd: (translationY: number, velocityY: number) => void;
};

export function useWebVerticalPull(_handlers: VerticalPullHandlers): ((node: ViewInstance | null) => void) | undefined {
  return undefined;
}
