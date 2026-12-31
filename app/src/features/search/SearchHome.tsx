/**
 * 搜索页默认内容（没进搜索态、没出结果时）：两个标签页「探索」（ExploreTopics）和「当前趋势」（TrendingTopics），点标签或左右滑切换。
 * 2026-12-23 用户要求：原来一页里上面话题榜、下面热门帖子，改成两个标签页，热门帖子去掉。更早的「最近观看」在侧边栏「浏览历史」。
 * 标签栏画在 SearchScreen 的顶栏里，跟着顶栏一起随滚动收起；两页各有一条列表，都接同一个收起顶栏（headerChrome）。
 */
import { useRef, type MutableRefObject, type Ref } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { headerListId, useCollapsibleHeaderList, type ChromeScrollHandler, type HeaderChrome } from '../../components/collapsibleHeader';
import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import type { ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { ExploreTopics } from './ExploreTopics';
import { TrendingTopics } from './TrendingTopics';

/** 标签顺序（用户定）；文案 search.<key> */
export const SEARCH_HOME_TABS = ['explore', 'trending'] as const;
export type SearchHomeTab = (typeof SEARCH_HOME_TABS)[number];
export const searchHomeListId = (key: SearchHomeTab) => headerListId(`search-${key}`);

type CommonProps = {
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  onTopicPress: (topic: string) => void;
  topInset: number;
  bottomInset: number;
};

/** 两个标签页共用的列表接线（顶栏随滚动收起，见 components/collapsibleHeader） */
export type SearchHomePageProps = CommonProps & {
  scrollHandler: ChromeScrollHandler;
  listRef: MutableRefObject<ScrollableHandle | null>;
  onContentSizeChange: () => void;
};

type Props = CommonProps & {
  /** 搜索页在前台 */
  active: boolean;
  /** 停在哪个标签（记在 SearchScreen：搜完回来重新挂载，还停在原来那个） */
  index: number;
  pagerRef: Ref<HorizontalPagerHandle>;
  pagerX: SharedValue<number>;
  onIndexChange: (index: number) => void;
  onDragStart: () => void;
  headerChrome: HeaderChrome;
};

export function SearchHome({ active, index, pagerRef, pagerX, onIndexChange, onDragStart, headerChrome, ...common }: Props) {
  return (
    <HorizontalPager
      ref={pagerRef}
      pageCount={SEARCH_HOME_TABS.length}
      initialPage={index}
      pagerX={pagerX}
      onIndexChange={onIndexChange}
      onDragStart={onDragStart}
      renderPage={(i, selected) => {
        const tab = SEARCH_HOME_TABS[i];
        return tab == null ? null : <Page key={tab} tab={tab} active={active && selected} headerChrome={headerChrome} {...common} />;
      }}
    />
  );
}

function Page({ tab, active, headerChrome, ...common }: CommonProps & { tab: SearchHomeTab; active: boolean; headerChrome: HeaderChrome }) {
  const listRef = useRef<ScrollableHandle | null>(null);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, searchHomeListId(tab), listRef);
  // 点顶栏 / 收起后状态栏下面的感应带回顶（2026-12-19，state/scrollToTop）：只认当前标签
  useScrollToTopTarget(listRef, active);
  const Content = tab === 'explore' ? ExploreTopics : TrendingTopics;
  return <Content {...common} scrollHandler={scrollHandler} listRef={listRef} onContentSizeChange={onContentSizeChange} />;
}
