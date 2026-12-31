/**
 * 带着搜索词打开全局搜索（m2066 useGlobalSearchRequestStore + m2065 openWithRequest / pushGlobalSearch，
 * 搜索页那头见 SearchScreen 的 pendingRequest 处理，m3496 t27 / t28）。
 *
 * - m2066：zustand store { pendingRequest, setPendingRequest(request)（浅拷贝存入）, clearPendingRequest(request)（是同一个才清）}
 * - m2065 openWithRequest(request, navigate)：request 非空先 setPendingRequest；navigate() 返回 false 时把刚存的请求清掉；抛错同样清掉再抛
 * - m2065 pushGlobalSearch(request)：openWithRequest(request, () => 导航就绪 && tabBarStore.tabNavProps.navigation.getParent()
 *   存在时 dispatch(StackActions.push(SEARCH)) 返回 true，否则 false)
 * - m3521 getSearchLinkApplyDelayMs 只给 resultTab 'products' 延时 2000ms；本版 2026-11-18 去掉了 Products 标签，其余都是 0，删除
 */
import { StackActions } from '@react-navigation/native';

import type { SearchResultTabKey } from '@quirk/data/models/search';
import { createStore } from '@quirk/core/createStore';
import { useTabBarStore } from './tabBarStore';

export type GlobalSearchRequest = {
  searchTerm: string;
  resultTab?: SearchResultTabKey;
};

type GlobalSearchRequestState = {
  pendingRequest: GlobalSearchRequest | null;
  setPendingRequest: (request: GlobalSearchRequest) => void;
  clearPendingRequest: (request: GlobalSearchRequest) => void;
};

/** m2066 */
export const useGlobalSearchRequestStore = createStore<GlobalSearchRequestState>((api) => ({
  pendingRequest: null,
  setPendingRequest: (request) => api.setState({ pendingRequest: { ...request } }),
  clearPendingRequest: (request) => api.setState((state) => (state.pendingRequest === request ? { pendingRequest: null } : {})),
}));

/** m2065 openWithRequest */
function openWithRequest(request: GlobalSearchRequest | null, navigate: () => boolean): boolean {
  let stored: GlobalSearchRequest | null = null;
  if (request != null) {
    useGlobalSearchRequestStore.getState().setPendingRequest(request);
    stored = useGlobalSearchRequestStore.getState().pendingRequest;
  }
  try {
    if (navigate()) return true;
    if (stored != null) useGlobalSearchRequestStore.getState().clearPendingRequest(stored);
    return false;
  } catch (e) {
    if (stored != null) useGlobalSearchRequestStore.getState().clearPendingRequest(stored);
    throw e;
  }
}

/** m2065 pushGlobalSearch：在主栈上再压一个搜索页 */
export function pushGlobalSearch(request: GlobalSearchRequest): boolean {
  return openWithRequest(request, () => {
    const parent = useTabBarStore.getState().tabNavProps?.navigation.getParent();
    if (parent == null) return false;
    parent.dispatch(StackActions.push('Search'));
    return true;
  });
}
