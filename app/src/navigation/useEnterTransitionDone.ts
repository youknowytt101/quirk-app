/**
 * 页面推进来的转场放完了没有（2026-12-05，用户报进作者主页转场卡）。
 * 重的内容（主页的几列瀑布流）在转场途中挂载，和原生推入动画抢同一批帧；等转场放完再挂，转场期间先画骨架。
 *
 * - 不是推进来的（标签页的根页、栈里第一页）：一开始就是 true
 * - 推进来的：等 native-stack 的 transitionEnd（closing = false）。嵌套栈的根页（如 Profile 路由里 ProfileNavigator 的 ProfileRoot）
 *   推入动画属于外层栈的那个路由，所以自己和外层导航器的事件都听
 */
import { useNavigation, type NavigationProp, type NavigationState, type ParamListBase } from '@react-navigation/native';
import { useEffect, useState } from 'react';

/** 比推入动画（安卓缺省 450ms）长，等不到就当没有转场 */
const NO_TRANSITION_MS = 1000;

type Nav = NavigationProp<ParamListBase>;

/** 这个导航器（栈）里当前路由不是第一页 = 是推进来的 */
const pushedIn = (state: NavigationState | undefined) => state != null && state.type === 'stack' && state.index > 0;

function isPushed(navigation: Nav): boolean {
  if (pushedIn(navigation.getState())) return true;
  // 自己是嵌套栈的第一页：看外层栈里装着这个栈的路由是不是推进来的
  return navigation.getState().index === 0 && pushedIn(navigation.getParent()?.getState());
}

export function useEnterTransitionDone(): boolean {
  const navigation = useNavigation<Nav>();
  const [done, setDone] = useState(() => !isPushed(navigation));
  useEffect(() => {
    if (done) return;
    const targets = [navigation, navigation.getParent()].filter((n): n is Nav => n != null);
    const unsubscribes = targets.map((n) =>
      // transitionEnd 只有栈导航器有；类型上 NavigationProp<ParamListBase> 不带栈的事件表，这里按名字订
      (n.addListener as (type: string, cb: (e: { data?: { closing?: boolean } }) => void) => () => void)('transitionEnd', (e) => {
        if (!e.data?.closing) setDone(true);
      }),
    );
    // 没有转场的推进（网页版刷新 / 直接打开地址，栈是恢复出来的）不会有 transitionEnd
    const fallback = setTimeout(() => setDone(true), NO_TRANSITION_MS);
    return () => {
      clearTimeout(fallback);
      unsubscribes.forEach((u) => u());
    };
  }, [done, navigation]);
  return done;
}
