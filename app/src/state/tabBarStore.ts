/**
 * 动态栏的全局状态。
 * 参考版把底部标签的 navigation props 通过 m3494 TabBarBridge 交给全局 store，
 * 动态栏本身渲染在导航器外层（所以推栈到 Search 这种页面时栏不跟着卸载）。
 * 栏的内容态对应m2063 BAR_CONTENT_INDEX（本版 2026-11-29 起没有 global-search 态：搜索是独立页面；
 * 2026-11-29 ～ 12-16 用 searchOpen 表示搜索格选中；现在由前台搜索页登记的 focusSearchInput 同时表示选中和再次点击的动作）。
 */
import { useCallback, useLayoutEffect, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { createStore } from '@quirk/core/createStore';
import type { BarContentKey } from '../theme/barConstants';

type TabBarState = {
  tabNavProps: BottomTabBarProps | null;
  setTabNavProps: (props: BottomTabBarProps | null) => void;
  /** 只有前台搜索页登记，再点底栏搜索时聚焦该页的输入框。 */
  focusSearchInput: (() => void) | null;
  content: BarContentKey;
  /** 栏是否隐藏（设置页这类整页覆盖的页面要把栏收起来，m1747 BAR_HIDE_DURATION / BAR_SHOW_DURATION） */
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
  /** 当前要求收起栏的页面数（设置页 → 子页会叠两层，子页退出不能把设置页的隐藏也撤掉） */
  hideRequests: number;
  /** 申请收起栏；返回撤销函数 */
  requestHide: () => () => void;
  /** 合集页的操作栏（m2197 UserClusterActionTabBarContent） */
  clusterActions: ClusterBarAction[] | null;
  /** 合集操作栏宽度：合集页 TAB_BAR_CLUSTER_USER_WIDTH 280，整理态 TAB_BAR_CLUSTER_ORGANIZE_WIDTH 250 */
  clusterBarWidth: number | null;
  /** see-similar：m2061 ClusterSeeSimilarTabBarContent，只用 actions[0]（不能投稿的合集，6h） */
  clusterBarVariant: 'cluster' | 'organize' | 'see-similar';
  setClusterActions: (
    actions: ClusterBarAction[] | null,
    options?: { width?: number; variant?: 'cluster' | 'organize' | 'see-similar' },
    owner?: string,
  ) => void;
  /** 元素详情页的操作栏（m2108 ElementActionTabBarContent） */
  elementActions: ElementBarActions | null;
  setElementActions: (actions: ElementBarActions | null, owner?: string) => void;
  /**
   * 当前占用合集 / 元素操作栏的页面（route.key）。页面失焦时只在自己仍是 owner 时才还原，
   * 避免推栈到另一页时，旧页的还原把新页刚设上的栏冲掉；返回时旧页重新聚焦再设回来。
   */
  barOwner: string | null;
  releaseBar: (owner: string) => void;
  /** m1746 messageConfig：不为空时栏切到 message 态（优先于其它内容态） */
  barMessage: BarMessage | null;
  /** 原 showSuccess / showError / showAction：duration 默认 TAB_BAR_TOAST_DURATION 3000ms 后自动清除；再次调用会重置计时 */
  showBarMessage: (message: BarMessage, duration?: number) => void;
  clearBarMessage: () => void;
  /** 单个黑色回顶圆钮（m2195 ScrollToTopTabBarContent，BAR_CONTENT_INDEX scroll-to-top）；合集相似页用来回到合集 */
  scrollToTopBar: { onPress: () => void } | null;
  setScrollToTopBar: (bar: { onPress: () => void } | null, owner?: string) => void;
};

/**
 * 元素详情页的底部操作：左边收藏者 / 合集面板、中间 Save、右边更多。
 */
export type ElementBarActions = {
  /** 开收藏者 / 合集面板（ElementConnectionsSheet）；2026-12-15 用户要求替换原来的分享，分享只留在互动面板里 */
  onConnections: () => void;
  onSave: () => void;
  /** 开互动面板（右边评论气泡圆钮） */
  onMore: () => void;
  saved: boolean;
  /** 当前元素 id：Save / Saved 交叉淡化只在"同一个元素的收藏态变了"时播放（m2175 shouldAnimateSaveCrossfade） */
  elementId?: string;
  /** 当前元素发布人 id：左边圆钮画他的头像（详情还没加载时为空，先画默认头像） */
  ownerId?: string;
  /**
   * 别的页借用同一套栏（2026-12-15 为漫画阅读页加的，漫画 2026-12-20 已删）：
   * 左 / 右圆钮换图标和无障碍名（点了仍走 onConnections / onMore），中间药丸换文案。不给就是元素页的样子
   */
  left?: { icon: ReactNode; label: string };
  right?: { icon: ReactNode; label: string };
  saveLabels?: { save: string; saved: string };
};

/** 合集操作栏上的一个按钮 */
/** 栏内消息（m1746 messageConfig，6h-2；渲染见 MessageBarContent） */
export type BarMessage = {
  type: 'success' | 'error';
  text: string;
  imageUrl?: string;
  onPress?: () => void;
  actionText?: string;
};

export type ClusterBarAction = {
  key: string;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  onPress: () => void;
};

let barMessageTimer: ReturnType<typeof setTimeout> | null = null;

export const useTabBarStore = createStore<TabBarState>((api) => ({
  tabNavProps: null,
  setTabNavProps: (props) => api.setState({ tabNavProps: props }),
  focusSearchInput: null,
  content: 'default',
  hidden: false,
  setHidden: (hidden) => api.setState({ hidden }),
  hideRequests: 0,
  requestHide: () => {
    api.setState((s) => ({ hideRequests: s.hideRequests + 1, hidden: true }));
    let released = false;
    return () => {
      if (released) return;
      released = true;
      api.setState((s) => {
        const hideRequests = Math.max(0, s.hideRequests - 1);
        return { hideRequests, hidden: hideRequests > 0 };
      });
    };
  },
  clusterActions: null,
  clusterBarWidth: null,
  clusterBarVariant: 'cluster',
  setClusterActions: (actions, options, owner) =>
    api.setState({
      barOwner: actions ? (owner ?? null) : null,
      elementActions: null,
      scrollToTopBar: null,
      clusterActions: actions,
      clusterBarWidth: actions ? (options?.width ?? null) : null,
      clusterBarVariant: actions ? (options?.variant ?? 'cluster') : 'cluster',
      content: actions ? (options?.variant === 'see-similar' ? 'cluster-see-similar' : 'cluster') : 'default',
    }),
  elementActions: null,
  setElementActions: (actions, owner) =>
    api.setState({
      barOwner: actions ? (owner ?? null) : null,
      clusterActions: null,
      clusterBarWidth: null,
      scrollToTopBar: null,
      elementActions: actions,
      content: actions ? 'element' : 'default',
    }),
  scrollToTopBar: null,
  setScrollToTopBar: (bar, owner) =>
    api.setState({
      barOwner: bar ? (owner ?? null) : null,
      scrollToTopBar: bar,
      clusterActions: null,
      clusterBarWidth: null,
      elementActions: null,
      content: bar ? 'scroll-to-top' : 'default',
    }),
  barMessage: null,
  showBarMessage: (message, duration = 3000) => {
    if (barMessageTimer != null) clearTimeout(barMessageTimer);
    // 参考版 onPress 包一层：先 clearMessage 再调用
    const onPress = message.onPress;
    api.setState({
      barMessage: {
        ...message,
        onPress: onPress
          ? () => {
              api.getState().clearBarMessage();
              onPress();
            }
          : undefined,
      },
    });
    barMessageTimer = setTimeout(() => {
      barMessageTimer = null;
      api.setState({ barMessage: null });
    }, duration);
  },
  clearBarMessage: () => {
    if (barMessageTimer != null) clearTimeout(barMessageTimer);
    barMessageTimer = null;
    api.setState({ barMessage: null });
  },
  barOwner: null,
  releaseBar: (owner) =>
    api.setState((s) =>
      s.barOwner !== owner
        ? {}
        : {
            barOwner: null,
            clusterActions: null,
            clusterBarWidth: null,
            clusterBarVariant: 'cluster',
            elementActions: null,
            scrollToTopBar: null,
            content: 'default',
          },
    ),
}));

/** 整页覆盖的页面（设置页及其子页）用这个把动态栏收起来，失焦 / 离开时还原（按申请数计数）。 */
export function useHideDynamicBar() {
  const requestHide = useTabBarStore((s) => s.requestHide);
  // 只在页面聚焦时生效：设置页上再推一个要显示栏的页面（如 All Elements）时，设置页失焦就撤销申请
  useFocusEffect(useCallback(() => requestHide(), [requestHide]));
}

/** m3494 TabBarBridge：只把标签导航 props 交给 store，自身不渲染。 */
export function TabBarBridge(props: BottomTabBarProps) {
  useLayoutEffect(() => {
    useTabBarStore.getState().setTabNavProps(props);
  }, [props]);
  return null;
}
