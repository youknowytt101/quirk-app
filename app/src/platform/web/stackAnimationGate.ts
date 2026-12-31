/**
 * 网页版导航栈的「这一下不播动画」开关（2026-12-11 用户：iPhone 网页版边缘右滑返回后要等一段才到上一页）。
 *
 * iPhone 上边缘右滑是浏览器返回：系统先用自己的动画把页面滑走，松手后 App 才收到 popstate 退一页；
 * 这时 JS 版 stack 再放一遍退页动画（约 350ms），两段叠起来像是卡住在加载。所以浏览器返回在 iOS 上退页时不放 JS 动画
 * （platform/web/backHandler.ts 调 runWithoutStackAnimation）。
 *
 * stack 关页时用的是关之前那次渲染存下的页面配置（StackView 的 state.descriptors），所以要先让所有导航栈带着
 * animation 'none' 重新渲染一次（nativeStack.tsx 的 Navigator 读本开关），再执行退页，最后恢复。三步都用 flushSync 同步提交，
 * 保证顺序。
 */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

let disabled = false;
const subscribers = new Set<() => void>();

function setDisabled(next: boolean) {
  if (disabled === next) return;
  disabled = next;
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

/** 导航器用：为 true 时所有页面配置都换成 animation 'none' */
export function useStackAnimationDisabled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => disabled,
    () => false,
  );
}

/** 在「导航栈不播动画」的状态下执行 fn（fn 里的退页 / 跳转立即完成），返回 fn 的结果 */
export function runWithoutStackAnimation<T>(fn: () => T): T {
  let result!: T;
  flushSync(() => setDisabled(true));
  try {
    flushSync(() => {
      result = fn();
    });
  } finally {
    flushSync(() => setDisabled(false));
  }
  return result;
}
