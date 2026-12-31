/**
 * 网页版：页面是否「活跃」（2026-12-12 用户报 iPhone 网页版用久了被系统杀掉重新载入；内存大头是图片解码后的位图）。
 *
 * 导航栈里推进新页面后，下面的页面照旧挂着（组件状态、滚动位置、图片页往外拖时露出的下层页都要留着），
 * 但它们里面的图片没必要一直占着解码内存。这里按导航状态给每个页面算一个「离当前页几步」：
 * - 栈里：当前页 0 步，下面一页 1 步，再下面 2 步……；标签导航里不是当前标签的直接算不活跃；嵌套导航的步数逐层累加
 * - 0、1 步的页面活跃（下面那一页留着图，返回一页时立刻有图，不闪占位）；更远的页面和后台标签不活跃
 * 不活跃的页面里，网页版的图片组件（expoImage.tsx）不挂图片地址，浏览器就能丢掉解码数据；回到活跃时再挂上，从 HTTP 缓存重新解码。
 *
 * 变成不活跃要等 DEACTIVATE_DELAY_MS（推页转场放完）再生效，免得转场途中下面的页面先变成占位；变回活跃立即生效。
 * 状态来源：navigation/webNavigationState.web.ts 在导航就绪和每次导航后调 updateScreenActivity(根状态)。
 * 每个页面的 Provider 由导航栈替身（nativeStack.tsx）包在页面组件外面；不在任何页面里的组件（底栏、全局弹层）没有 Provider，一律活跃。
 */
import type { NavigationState, PartialState } from '@react-navigation/native';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';

type AnyState = NavigationState | PartialState<NavigationState>;

const DEACTIVATE_DELAY_MS = 700;
/** 离当前页最多几步的页面算活跃 */
const MAX_ACTIVE_DISTANCE = 1;

let distances = new Map<string, number>();
const subscribers = new Set<() => void>();

function walk(state: AnyState, base: number, out: Map<string, number>) {
  const focused = state.index ?? state.routes.length - 1;
  state.routes.forEach((route, i) => {
    const step = state.type === 'stack' ? Math.max(0, focused - i) : i === focused ? 0 : Number.POSITIVE_INFINITY;
    const distance = base + step;
    if (route.key) out.set(route.key, distance);
    if (route.state) walk(route.state as AnyState, distance, out);
  });
}

/** 导航状态变了（根状态）：重算每个页面离当前页几步 */
export function updateScreenActivity(rootState: AnyState | undefined) {
  const next = new Map<string, number>();
  if (rootState) walk(rootState, 0, next);
  distances = next;
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

/** 这个页面现在按导航状态是否活跃（没算到的页面当活跃） */
function useComputedActive(routeKey: string | undefined): boolean {
  return useSyncExternalStore(
    subscribe,
    () => routeKey == null || (distances.get(routeKey) ?? 0) <= MAX_ACTIVE_DISTANCE,
    () => true,
  );
}

const ScreenActiveContext = createContext(true);

/** 当前组件所在的页面是否活跃（不在页面里的一律 true） */
export function useScreenActive(): boolean {
  return useContext(ScreenActiveContext);
}

function ScreenActivityProvider({ routeKey, children }: { routeKey: string | undefined; children: ReactNode }) {
  const computed = useComputedActive(routeKey);
  const [active, setActive] = useState(computed);
  useEffect(() => {
    if (computed) {
      setActive(true);
      return;
    }
    const timer = setTimeout(() => setActive(false), DEACTIVATE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [computed]);
  return <ScreenActiveContext.Provider value={active}>{children}</ScreenActiveContext.Provider>;
}

type ScreenProps = { route?: { key?: string } };
// 页面组件的 props 由导航器传，类型各不相同
type AnyScreen = ComponentType<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const wrapped = new WeakMap<AnyScreen, AnyScreen>();

/** 给页面组件包上 Provider（同一个组件始终返回同一个包装，React Navigation 要求 component 引用稳定） */
export function withScreenActivity(Component: AnyScreen): AnyScreen {
  const cached = wrapped.get(Component);
  if (cached) return cached;
  function ScreenWithActivity(props: ScreenProps) {
    return (
      <ScreenActivityProvider routeKey={props.route?.key}>
        <Component {...props} />
      </ScreenActivityProvider>
    );
  }
  ScreenWithActivity.displayName = `WithScreenActivity(${Component.displayName ?? Component.name ?? 'Screen'})`;
  wrapped.set(Component, ScreenWithActivity);
  return ScreenWithActivity;
}
