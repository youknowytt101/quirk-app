/**
 * 按下期间页面滚过 / 手指挪开了没有（CustomPressable 用；网页版实现见 pressScrollGuard.web.ts）。
 * 原生上一开始滚动 / 下拉刷新，滚动视图就把手势抢走、按压被取消，这里不用管，永远回答「没取消」。
 */
export type PressScrollGuard = {
  /** 按下时开始记（x / y：按下位置的视口坐标） */
  begin: (x?: number, y?: number) => void;
  /** 松开 / 取消时停止记（结果留到下次按下，onPress 在 onPressOut 之后才调） */
  end: () => void;
  /** 这次按下以来滚过或手指挪开过，不该再触发点击 / 长按 */
  cancelled: () => boolean;
};

const NOOP_GUARD: PressScrollGuard = { begin: () => {}, end: () => {}, cancelled: () => false };

export function usePressScrollGuard(): PressScrollGuard {
  return NOOP_GUARD;
}
