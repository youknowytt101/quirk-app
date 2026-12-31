/**
 * 游廊（2026-12-19 用户要求；本版自有，参考版没有）：探索页的「游廊」分类，网页游戏的两列封面瀑布流，
 * 2026-12-20 起探索页「工具」分类也是这一页（category tool：玩家做的网页工具，和游戏共用一套平台），
 * 点卡片在应用内浏览器（Custom Tabs，utils/openInAppBrowser；网页版开新标签页，openInAppBrowser.web.ts）打开游戏网页。
 * - 游戏目录在服务端（server/src/modules/games/catalog.ts），这里只列
 * - 卡片（features/shared/CoverCard）：封面按原比例、左下角浏览量，下面游戏名，再一行类型（左）+ 网站域名（右）
 * - 点开计一次浏览量（服务端同一个人 30 分钟内只算一次，游客也算），回来的数写进缓存，卡片跟着变
 * - 挂在探索页的浮动顶栏 + 分类栏下面：topInset；scrollHandler、listRef、onContentSizeChange 接探索页顶栏收起（collapsibleHeader）
 */
import type { MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { recordGameView, useGames, type GameCategory, type GameSummary } from '@quirk/data/queries/gamesQueries';
import { spacing } from '@quirk/tokens/tokens';
import { EmptyState } from '../../components/EmptyState';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { HEADER_SCROLL_EVENT_THROTTLE, type ChromeScrollHandler } from '../../components/collapsibleHeader';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { useTabListReselect, type ScrollableHandle } from '../../state/tabReselect';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS, getBarReservedSpace } from '../../theme/barConstants';
import { navigationRef } from '../../navigation/navigationRef';
import { openInAppBrowser } from '../../utils/openInAppBrowser';
import { CoverCard } from '../shared/CoverCard';
import { genreText } from './developer/gameDevText';
import { FeedErrorState, MasonrySkeleton } from '../shared/FeedStates';

const HALF_GAP = DEFAULT_GRID_GAP / 2;

type Props = {
  /** game 游廊 / tool 工具 */
  category: GameCategory;
  pagerActive: boolean;
  topInset: number;
  scrollHandler?: ChromeScrollHandler;
  listRef?: MutableRefObject<ScrollableHandle | null>;
  onContentSizeChange?: () => void;
};

/** 网站域名（去掉协议和 www.）：卡片右下角显示 */
const siteOf = (url: string) =>
  url
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[/?#]/)[0] ?? '';

/** 点开一个游戏 / 工具（游廊、工具页、作者主页的游戏行共用） */
export function openGame(game: GameSummary) {
  // 玩家游戏直接进游戏页（2026-12-21 用户定，原来先进详情页）：介绍、排行榜、分享、举报都在游戏页右上角三点打开的面板里。
  // 详情页留给网页版地址 /games/<slug>（分享链接、启动票据失效时跳回）。有 slug 才行；万一没有就当站外游戏开网页
  if (game.kind === 'hosted' && game.slug) {
    if (navigationRef.isReady()) navigationRef.navigate('Main', { screen: 'GamePlay', params: { gameId: game.id, slug: game.slug ?? undefined } });
    return;
  }
  recordGameView(game.id);
  void openInAppBrowser(game.url);
}

export function GamesPage({ category, pagerActive, topInset, scrollHandler, listRef, onContentSizeChange }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const masonryListProps = useMasonryListProps();
  const { games, loading, refreshing, error, refetch } = useGames(category);
  const reselect = useTabListReselect({ pagerActive, refresh: refetch, listRef });
  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;

  if (error) return <FeedErrorState topInset={topInset} onRetry={refetch} />;

  return (
    <View style={styles.page}>
      <CustomRefreshControl isRefreshing={refreshing} onRefresh={refetch} onScroll={scrollHandler} scrollY={reselect.scrollY} indicatorTopInset={topInset}>
        {({ onScroll }) => (
          <ReanimatedFlashList
            {...masonryListProps}
            ref={reselect.listRef as never}
            data={games}
            masonry
            numColumns={DEFAULT_NUM_COLUMNS}
            keyExtractor={(item: GameSummary) => item.id}
            ListHeaderComponent={
              loading ? (
                <View style={{ marginHorizontal: -HALF_GAP }}>
                  <MasonrySkeleton topInset={-HALF_GAP} />
                </View>
              ) : null
            }
            ListEmptyComponent={
              loading ? null : (
                <EmptyState
                  inline
                  title={category === 'tool' ? t('games.toolsEmpty') : t('games.empty')}
                  description={category === 'tool' ? t('games.toolsEmptyHint') : t('games.emptyHint')}
                />
              )
            }
            renderItem={({ item }: { item: GameSummary }) => (
              <CoverCard
                cover={item.cover}
                width={columnWidth}
                title={item.title}
                metaStart={genreText(item.category, item.genre)}
                metaEnd={item.kind === 'hosted' ? (item.authorName ?? item.slug ?? '') : siteOf(item.url)}
                viewCount={item.kind === 'hosted' ? (item.playCount ?? 0) : item.viewCount}
                onPress={() => openGame(item)}
              />
            )}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            contentContainerStyle={{
              paddingHorizontal: HALF_GAP,
              paddingTop: topInset,
              paddingBottom: spacing.lg + getBarReservedSpace(insets.bottom),
            }}
          />
        )}
      </CustomRefreshControl>
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  page: { flex: 1 },
}));
