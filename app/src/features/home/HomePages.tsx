/**
 * 首页内容页（本版自有设计，参考版没有）。2026-11-29 起照同类产品：一个频道一页（顺序 = 我的频道，channels.ts；推荐、关注常驻在最前），打开停在推荐。
 * - 漫画（comics）：2026-12-15 ～ 12-16 是这里的常驻页，后来挪到探索页，2026-12-20 整块删掉
 * - 频道广场加进来的 #话题（topic:<名>，2026-12-04）：服务端频道 feed（ExploreTabContent channel）
 * - 穿搭 / 户外 / 校园生活 / 艺术 / 摄影 / 影视六个官方频道、Spotlight 页：2026-12-05 用户要求去掉
 * - 社区：2026-11-30 起不在首页，2026-12-05 整个去掉
 * 下面是 11-28 之前的说明（分类栏顺序那句已作废）：
 * - For You（HOME_FOR_YOU_KEY）：原 For You 个性化 feed。表头原来放探索 Featured 的精选合集轮播，
 *   2026-11-28 用户要求搬到 Quirk Club「收藏家」页顶部（收藏家页后来也去掉了），首页不再放。
 *   2026-11-17 起它同时就是原来的 All 分类（两者逻辑相同，用户要求合并），分类栏里不再单列 All
 * - Following（HOME_FOLLOWING_KEY）：关注动态（FollowingFeed，11-29 起和推荐一样的两列瀑布流）
 * - 其他分类：探索页的分类 feed（ExploreTabContent），2026-11-17 起顶部不放精选合集（用户要求，只有 For You 有）
 * 所有页在同一个横向 HorizontalPager 里，左右滑或点分类栏切换。
 * 挂载：访问过的页 + 当前页左右相邻的页（滑动时相邻页已经有内容），挂上后不卸载，回来保留滚动位置。
 * 每条列表经 useCollapsibleHeaderList 登记自己的 scrollY 和对齐函数；切页时顶栏不展开，见 collapsibleHeader 文件头。
 */
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useRef, type Ref } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import type { HomeStackParamList } from '../../navigation/types';
import type { ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import type { ScrollableHandle } from '../../state/tabReselect';
import { ExploreTabContent } from './categories/ExploreTabContent';
import { isFeedChannel } from './channels';
import { FollowingFeed } from './FollowingFeed';
import { SignInPromptState } from '../shared/FeedStates';
import { useIsSignedIn } from '@quirk/data/state/session';
import { ForYouFeed } from './ForYouFeed';
import { HomeInfoCard } from './HomeInfoCard';
import { headerListId, useCollapsibleHeaderList, type HeaderChrome } from '../../components/collapsibleHeader';

export const HOME_FOR_YOU_KEY = 'forYou';
/** 「最新」页表头的信息卡（没有状态，建一次） */
const HOME_INFO_CARD = <HomeInfoCard />;
export const HOME_FOLLOWING_KEY = 'following';

type PageProps = {
  /** Home 聚焦（ForYouFeed 回访刷新用） */
  isFocused: boolean;
  /** 顶栏 + 频道栏高度 */
  headerHeight: number;
  headerChrome: HeaderChrome;
  onRevealHeader: () => void;
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
};

type Props = PageProps & {
  pagerRef: Ref<HorizontalPagerHandle>;
  /** pager 横向位置（给分类栏指示条插值） */
  pagerX: SharedValue<number>;
  /** 页 key，按分类栏顺序 */
  pageKeys: string[];
  /** 打开时停在哪一页 */
  initialPage: number;
  /** 要挂载的页 */
  mountedKeys: ReadonlySet<string>;
  onIndexChange: (index: number) => void;
  /** 手指开始拖 pager */
  onDragStart: () => void;
};

export function HomePages({ pagerRef, pagerX, pageKeys, initialPage, mountedKeys, onIndexChange, onDragStart, ...rest }: Props) {
  return (
    <HorizontalPager
      ref={pagerRef}
      pageCount={pageKeys.length}
      pagerX={pagerX}
      initialPage={initialPage}
      // 挂载由 mountedKeys 管（含相邻页），pager 自己不做懒加载
      lazy={false}
      onIndexChange={onIndexChange}
      onDragStart={onDragStart}
      renderPage={(i, selected) => {
        const key = pageKeys[i];
        if (key == null || !mountedKeys.has(key)) return null;
        return <HomePage key={key} pageKey={key} selected={selected} {...rest} />;
      }}
    />
  );
}

function HomePage({
  pageKey,
  selected,
  isFocused,
  headerHeight,
  headerChrome,
  onRevealHeader,
  onOpenViewer,
}: PageProps & { pageKey: string; selected: boolean }) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const signedIn = useIsSignedIn();
  const listRef = useRef<ScrollableHandle | null>(null);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, headerListId(pageKey), listRef);

  if (pageKey === HOME_FOR_YOU_KEY) {
    return (
      <ForYouFeed
        pagerActive={selected}
        isActive={isFocused && selected}
        headerHeight={headerHeight}
        // 内容顶部的信息卡（2026-12-19 用户要求，先占位，HomeInfoCard）
        listHeader={HOME_INFO_CARD}
        scrollHandler={scrollHandler}
        listRef={listRef}
        onContentSizeChange={onContentSizeChange}
        onRevealHeader={onRevealHeader}
        onOpenViewer={onOpenViewer}
      />
    );
  }
  if (pageKey === HOME_FOLLOWING_KEY) {
    // 游客没有关注的人：说明 + 登录按钮（2026-12-13 游客浏览）
    if (!signedIn) return <SignInPromptState topInset={headerHeight} titleKey="auth.followingSignInTitle" hintKey="auth.followingSignInHint" />;
    return (
      <FollowingFeed
        pagerActive={selected}
        headerHeight={headerHeight}
        scrollHandler={scrollHandler}
        listRef={listRef}
        onContentSizeChange={onContentSizeChange}
        onOpenViewer={onOpenViewer}
        // m3434 t14：通讯录卡片 synced 态主按钮 → navigate(Routes.ACTIVITY, { initialTab: ActivityTab.SUGGESTIONS })
        onOpenActivitySuggestions={() => navigation.navigate('Activity', { initialTab: 'suggestions' })}
      />
    );
  }
  return (
    <ExploreTabContent
      tabKey={pageKey}
      channel={isFeedChannel(pageKey) ? pageKey : undefined}
      pagerActive={selected}
      topInset={headerHeight}
      scrollHandler={scrollHandler}
      listRef={listRef}
      onContentSizeChange={onContentSizeChange}
      onOpenViewer={onOpenViewer}
    />
  );
}
