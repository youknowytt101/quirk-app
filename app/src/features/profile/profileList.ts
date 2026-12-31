/** 主页各标签页的列表共用的东西（2026-12-22 从 ProfileGrids 抽出来）：传给列表的公共参数、滚动余量 */
import { useCallback, useLayoutEffect, useRef, useState, type Ref } from 'react';

export type ProfileListProps = {
  listRef?: Ref<unknown>;
  headerHeight: number;
  bottomInset: number;
  scrollHandler: unknown;
  /** 到底翻页（S4：主页元素 / 合集经 m2614 分页） */
  onEndReached?: () => void;
  /** 头部最多收起多少（ProfileScreen collapseMax）：内容至少比视口高这么多，见 useScrollRoom */
  minScrollDistance?: number;
};

/**
 * 滚动余量（2026-11-25 修切栏上下抖动；同 react-native-collapsible-tab-view 给每页内容 minHeight = 视口高 + 头部可收起距离）：
 * 内容不够高时把底部留白补到「视口高 + minScrollDistance」，短列表 / 空态也能滚到当前头部收起的位置，
 * ProfileScreen 切栏前把各页对齐到同一头部位置（syncInactiveLists）才对得上；否则 scrollToOffset 被内容高度截住，头部会跳。
 * 量的是去掉补白后的内容高（onContentSizeChange 减去当前已提交的补白）。
 */
export function useScrollRoom(viewportHeight: number, minScrollDistance: number, basePaddingBottom: number) {
  const extraRef = useRef(0);
  const [bareHeight, setBareHeight] = useState(0);
  const extra = bareHeight > 0 ? Math.max(0, Math.ceil(viewportHeight + minScrollDistance - bareHeight)) : 0;
  useLayoutEffect(() => {
    extraRef.current = extra;
  }, [extra]);
  const onContentSizeChange = useCallback((_w: number, h: number) => {
    const bare = Math.round(h - extraRef.current);
    setBareHeight((prev) => (Math.abs(prev - bare) < 1 ? prev : bare));
  }, []);
  return { paddingBottom: basePaddingBottom + extra, onContentSizeChange };
}
