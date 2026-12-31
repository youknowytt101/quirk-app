/**
 * 重复点当前标签：回顶部 / 刷新（6g）。
 *
 * - m2067 useTabDoubleTapStore（名字叫 DoubleTap，实际是单击已选中的标签）：
 *   tokens { HOME, EXPLORE, SHOP, PROFILE } 初始 0，trigger(route) 把该标签 token +1
 * - m2064 DefaultTabsContent 标签 onPressIn：标签已聚焦、没有关掉全局搜索浮层、是底部标签路由 → trigger(route.name)
 * - m3224 resolveTabReselect({ token, lastHandledToken, isActive, isAtTop })：
 *   token === lastHandled → none；不在前台 → none 但记下 token；在前台：在顶部 → refresh，否则 → scroll-to-top
 * - m3223 useTabReselect({ token, isActive, isAtTop, refresh, scrollToTop })：lastHandled 初值 = 挂载时的 token，
 *   token 变了跑一次 resolve；参考版在 m3455 For You / Following、m3207 Explore、m3482 Shop、m3305 Profile 内容组件里各调一次
 *
 * 本版 isActive = 页面聚焦（useIsFocused）且是 pager 当前页；isAtTop = 列表 scrollY ≤ 0.5（同 CustomRefreshControl 的判顶）。
 * 页面沿导航树找到所属标签，只看这个标签的 token。
 */
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { createStore } from '@quirk/core/createStore';

import { scrollListToTop, useScrollToTopTarget } from './scrollToTop';

type TabReselectState = {
  tokens: Record<string, number>;
  trigger: (routeName: string) => void;
};

export const useTabReselectStore = createStore<TabReselectState>((api) => ({
  tokens: { Home: 0, Discover: 0, Assistant: 0, Chat: 0, Profile: 0 },
  trigger: (routeName) => api.setState({ tokens: { ...api.getState().tokens, [routeName]: (api.getState().tokens[routeName] ?? 0) + 1 } }),
}));

/** m2064 isBottomTabRouteName */
export function isBottomTabRouteName(name: string) {
  return name === 'Home' || name === 'Discover' || name === 'Assistant' || name === 'Chat' || name === 'Profile';
}

type ReselectAction = 'none' | 'refresh' | 'scroll-to-top';

/** m3224 resolveTabReselect */
export function resolveTabReselect({
  token,
  lastHandledToken,
  isActive,
  isAtTop,
}: {
  token: number;
  lastHandledToken: number;
  isActive: boolean;
  isAtTop: boolean;
}): { action: ReselectAction; nextLastHandledToken: number } {
  if (token === lastHandledToken) return { action: 'none', nextLastHandledToken: lastHandledToken };
  if (!isActive) return { action: 'none', nextLastHandledToken: token };
  return { action: isAtTop ? 'refresh' : 'scroll-to-top', nextLastHandledToken: token };
}

/** m3223 useTabReselect */
export function useTabReselect({
  token,
  isActive,
  isAtTop,
  refresh,
  scrollToTop,
}: {
  token: number;
  isActive: () => boolean;
  isAtTop: () => boolean;
  refresh: () => void;
  scrollToTop: () => void;
}) {
  const lastHandled = useRef(token);
  useEffect(() => {
    const { action, nextLastHandledToken } = resolveTabReselect({
      token,
      lastHandledToken: lastHandled.current,
      isActive: isActive(),
      isAtTop: isAtTop(),
    });
    lastHandled.current = nextLastHandledToken;
    if (action === 'scroll-to-top') scrollToTop();
    else if (action === 'refresh') refresh();
    // 参考版依赖 [token, isActive, isAtTop, refresh, scrollToTop]；这里只在 token 变时判定，避免函数引用变化重复触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
}

export type ScrollableHandle = {
  scrollToOffset?: (params: { offset: number; animated?: boolean }) => void;
  scrollTo?: (params: { y: number; animated?: boolean }) => void;
  /** FlashList 才有：现在滚到哪 */
  getAbsoluteLastScrollOffset?: () => number;
};

/**
 * 列表页的便捷封装：给出 listRef（挂到 FlashList）和 scrollY（交给 CustomRefreshControl），
 * scrollToTop = 列表 scrollToOffset(0) / ScrollView scrollTo(y 0)，带动画。pagerActive：是否 pager 当前页（不在 pager 里传 true）。
 */
/**
 * 本页所属底部标签的 token。沿导航树往上找到 tab 导航器，取包含本页所在栈的那个 tab 路由名
 * （不能用「挂载时的当前标签」：切标签时新页首帧渲染早于标签栏 store 更新）。
 */
export function useOwnTabToken() {
  const navigation = useNavigation();
  const ownTab = useRef<string | null>(null);
  if (ownTab.current == null) {
    let nav: NavigationLike | undefined = navigation as unknown as NavigationLike;
    while (nav) {
      const parent = nav.getParent();
      if (parent == null) break;
      const parentState = parent.getState();
      if (parentState?.type === 'tab') {
        const ownKey = nav.getState()?.key;
        // 首帧 tab 路由的 nested state 可能还没挂上：退回 tab 导航器自己的当前 index（新页总是挂在当前标签里）
        ownTab.current = parentState.routes.find((r) => r.state?.key === ownKey)?.name ?? parentState.routes[parentState.index ?? 0]?.name ?? null;
        break;
      }
      nav = parent;
    }
  }
  return useTabReselectStore((s) => (ownTab.current ? (s.tokens[ownTab.current] ?? 0) : 0));
}

type NavigationLike = {
  getParent: () => NavigationLike | undefined;
  getState: () => { key?: string; type?: string; index?: number; routes: { name: string; state?: { key?: string } }[] } | undefined;
};

export function useTabListReselect({
  pagerActive,
  refresh,
  listRef: externalListRef,
}: {
  pagerActive: boolean;
  refresh: () => void;
  /** 外部要拿到列表实例时传进来（首页分类页对齐顶栏用），不传就内部建 */
  listRef?: MutableRefObject<ScrollableHandle | null>;
}) {
  const token = useOwnTabToken();
  const focused = useIsFocused();
  const ownListRef = useRef<ScrollableHandle | null>(null);
  const listRef = externalListRef ?? ownListRef;
  const scrollY = useSharedValue(0);
  useTabReselect({
    token,
    isActive: () => focused && pagerActive,
    isAtTop: () => scrollY.get() <= 0.5,
    refresh,
    scrollToTop: () => scrollListToTop(listRef.current),
  });
  // 点顶栏回顶（state/scrollToTop）：底栏标签页的列表都走这里，顺手登记
  useScrollToTopTarget(listRef, pagerActive);
  return { listRef, scrollY };
}
