/**
 * 探索页（2026-12-16 用户要求：底栏原「搜索」格改回探索页，搜索挪到首页右上角；本版自有，参考版没有这一页的这种排法）。
 * 底栏第二格，路由 Discover（底部标签；主栈里另有一个 Explore 路由，是搜索页借来推详情页的栈，和这里无关）。
 *
 * - 顶栏（TabTitleHeader）：左三道杠开侧边栏，中间是分类栏，右边空着。分类栏和个人主页、搜索页是同一个 ExpandingIconTabBar
 *   （2026-12-23 用户要求切换动效对齐个人主页、复用同一份，以后统一调整）：平分两侧按钮之间的宽度，选中的长出小图标、下划线跟手。
 *   顶栏是实底（不像首页那样透明），同搜索页
 * - 分类：游廊 / 工具 / 社区，一类一页（HorizontalPager，左右滑或点分类栏切换），打开停在游廊。
 *   12-16 首版还有 漫剧 / 电影 / 听书 / 小说（都是占位），2026-12-17 用户要求去掉；虚拟陪伴（占位）2026-12-18 用户要求去掉；漫画 2026-12-20 用户要求整块删掉
 *   游廊（2026-12-19 用户要求，网页游戏，features/games/GamesPage）、工具（2026-12-20 用户要求，玩家做的网页工具，同一个 GamesPage 按 category 列）有内容，社区先占位「即将上线」
 * - 分类栏滑到最左一栏时，再往右滑带出侧边栏（同首页 useDrawerSwipeTarget）
 * - 底栏探索格重复点：当前列表页回顶 / 刷新（useTabListReselect，token 按所属标签 Discover 找）
 * - 顶栏随滚动收起（2026-12-19 用户要求，同首页）：收起距离 = 状态栏 + 标题行，漫画列表接 useCollapsibleHeaderList；
 *   切分类（横滑开始 / 点分类栏）时放出顶栏，没有列表的占位页不收。点当前分类 / 顶栏空白处 / 收起后状态栏下面的感应带回顶（state/scrollToTop）
 */
import { useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import { headerListId, useCollapsibleHeader, useCollapsibleHeaderList, type HeaderChrome } from '../../components/collapsibleHeader';
import { SafeAreaView } from '../../components/SafeAreaView';
import { ExpandingIconTabBar, type IconTab } from '../../components/ExpandingIconTabBar';
import { Gamepad2Icon, UsersIcon, WrenchIcon } from '../../components/icons';
import { TabTitleHeader } from '../../components/TabTitleHeader';
import { useHapticsEnabled } from '../../state/preferences';
import { scrollActiveToTop } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { HEADER_CONTENT_HEIGHT, HEADER_CONTROL_SIZE, HEADER_HORIZONTAL_INSET } from '../../theme/barConstants';
import { GamesPage } from '../games/GamesPage';
import { openHomeDrawer, useDrawerSwipeTarget } from '../home/HomeDrawerLayout';

/** 分类顺序（用户定）；文案 explore.categories.<key> */
const CATEGORIES = ['arcade', 'tools', 'community'] as const;
type Category = (typeof CATEGORIES)[number];

/** 分类小图标（lucide）：游廊 手柄 / 工具 扳手 / 社区 多人 */
const CATEGORY_ICONS: Record<Category, IconTab['Icon']> = {
  arcade: Gamepad2Icon,
  tools: WrenchIcon,
  community: UsersIcon,
};

export function DiscoverScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const pagerX = useSharedValue(0);
  const [index, setIndex] = useState(0);
  /** 整块顶栏（状态栏 + 标题行）的高度，各页顶部留这么多 */
  const [headerHeight, setHeaderHeight] = useState(0);
  /** 分类栏夹在标题行两侧按钮中间，比整屏窄 */
  const rowWidth = width - 2 * (HEADER_HORIZONTAL_INSET + HEADER_CONTROL_SIZE);
  useDrawerSwipeTarget('discover', isFocused && index === 0);
  // 顶栏随滚动收起（同首页 m3469 useHomeChrome），见文件头
  const { headerChrome, activateList, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(
    insets.top + HEADER_CONTENT_HEIGHT,
    headerListId(CATEGORIES[0]),
  );

  const hapticsEnabled = useHapticsEnabled();
  const onIndexChange = useCallback(
    (i: number) => {
      setIndex(i);
      const key = CATEGORIES[i];
      if (key != null) activateList(headerListId(key));
      // 切分类轻震一下，同首页切频道
      if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    },
    [activateList, hapticsEnabled],
  );

  const tabs = CATEGORIES.map((key) => ({ key, title: t(`explore.categories.${key}`), Icon: CATEGORY_ICONS[key] }));

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.content}>
        <HorizontalPager
          ref={pagerRef}
          pageCount={CATEGORIES.length}
          pagerX={pagerX}
          onIndexChange={onIndexChange}
          onDragStart={revealHeader}
          renderPage={(i, selected) => {
            const key = CATEGORIES[i];
            if (key == null) return null;
            return <DiscoverPage key={key} category={key} selected={selected} topInset={headerHeight} headerChrome={headerChrome} />;
          }}
        />
        <TabTitleHeader
          collapseStatusBar
          topInset={insets.top}
          onMenuPress={openHomeDrawer}
          rootStyle={rootStyle}
          contentStyle={contentStyle}
          collapsed={collapsed}
          onRevealHeader={revealHeader}
          onLayout={setHeaderHeight}
          center={
            <ExpandingIconTabBar
              tabs={tabs}
              pagerX={pagerX}
              layoutWidth={rowWidth}
              pageWidth={width}
              activeIndex={index}
              testIDPrefix="discover.tab"
              // 点当前分类：列表回顶（state/scrollToTop）
              onActivePress={scrollActiveToTop}
              onTabPress={(i) => {
                // 切分类时放出顶栏（同首页 goToPage；横滑开始时由 onDragStart 放）
                revealHeader();
                pagerRef.current?.goToPage(i);
              }}
            />
          }
        />
      </View>
    </SafeAreaView>
  );
}

function DiscoverPage({ category, selected, topInset, headerChrome }: { category: Category; selected: boolean; topInset: number; headerChrome: HeaderChrome }) {
  const { t } = useTranslation();
  const listRef = useRef<ScrollableHandle | null>(null);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, headerListId(category), listRef);
  if (category === 'arcade' || category === 'tools')
    return (
      <GamesPage
        category={category === 'tools' ? 'tool' : 'game'}
        pagerActive={selected}
        topInset={topInset}
        scrollHandler={scrollHandler}
        listRef={listRef}
        onContentSizeChange={onContentSizeChange}
      />
    );
  // 其他分类还没有内容：占位
  return (
    <EmptyState topInset={topInset} title={t('explore.comingSoon', { name: t(`explore.categories.${category}`) })} description={t('explore.comingSoonHint')} />
  );
}

const styles = StyleSheet.create((theme) => ({
  safeArea: { flex: 1, backgroundColor: theme.colors.surfacePage },
  content: { flex: 1 },
}));
