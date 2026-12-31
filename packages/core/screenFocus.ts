/**
 * 「页面重新获得焦点时」的副作用 hook。数据层的查询 hook 用它做 refetchOnFocus，但不知道宿主用什么导航库，
 * 由宿主启动时注入（app 用 @react-navigation/native 的 useFocusEffect，见 app/src/platform/hostBindings.ts）。
 * 没注入时退化成挂载时执行一次（没有导航焦点概念的宿主）。
 *
 * 注入必须在第一次渲染前完成，之后不能再换（hook 的调用顺序要稳定）。
 */
import { useEffect, type EffectCallback } from 'react';

type FocusEffectHook = (effect: EffectCallback) => void;

/** effect 要用 useCallback 包住，依赖变了才会重跑（同 react-navigation 的约定） */
const useMountEffect: FocusEffectHook = (effect) => useEffect(effect, [effect]);

let impl: FocusEffectHook = useMountEffect;

export function setScreenFocusEffect(hook: FocusEffectHook) {
  impl = hook;
}

export function useScreenFocusEffect(effect: EffectCallback) {
  impl(effect);
}
