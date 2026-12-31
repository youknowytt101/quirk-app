/**
 * 历史（本版 11-28，首页侧边栏；2026-12-22 用户定把 浏览历史 / 下载记录 合成一个入口，顶栏中间 浏览 / 下载 两段切换）：自己打开过 / 下载过的元素，最后一次新的在前（服务端 myViewHistory / myDownloadHistory）。
 * 版式照全部元素页（settings/allElements/AllElementsScreen）：页头返回、居中个数、2 列瀑布流、长按收藏、点了进元素页；
 * 回到页面时后台重拉（refetchOnFocus）。
 * 顶部同首页（2026-12-19 用户要求）：透明顶栏浮在列表上（TabTitleHeader transparent，左边返回键、中间两段切换），
 * 上滑整块收走（含状态栏那段）、下滑放出来（collapsibleHeader，收起距离 = 状态栏 + 标题行）；下拉刷新的圈从顶栏下沿长出来；
 * 点顶栏空白处 / 收起后状态栏下面的感应带回顶（state/scrollToTop）。
 */
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { HEADER_SCROLL_EVENT_THROTTLE, useCollapsibleHeader, useCollapsibleHeaderList } from '../../components/collapsibleHeader';
import { HeaderBackButton } from '../../components/HeaderIconButton';
import { Segments } from '../../components/Segments';
import { TabTitleHeader } from '../../components/TabTitleHeader';
import { resolveEndReachedThreshold, useMasonryListProps } from '../../components/masonryDefaults';
import type { FeedElement } from '@quirk/data/models/feed';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { elementViewerRouteName, elementViewerRouteParams, useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { DEFAULT_GRID_GAP, HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';
import { useElementHistory, type ElementHistoryKind } from '@quirk/data/queries/creatorQueries';

const COLUMNS = 2;
const LIST_BOTTOM_PADDING = 120;
/** 列表在顶栏收起逻辑里的 id（只有这一条） */
const HISTORY_LIST_ID = 'list:history';

type Props = {
  navigation: { goBack: () => void; navigate: (route: 'Explore', params: object) => void; setParams: (params: { kind: ElementHistoryKind }) => void };
  route: { params: { kind: ElementHistoryKind } };
};

/** 切换时整份重来：两份列表的数据、滚动位置、顶栏收起状态都不通用。选哪份记在路由参数里，网页地址跟着变 */
export function ElementHistoryScreen({ navigation, route }: Props) {
  const kind = route.params.kind;
  return <HistoryList key={kind} kind={kind} navigation={navigation} />;
}

function HistoryList({ kind, navigation }: { kind: ElementHistoryKind; navigation: Props['navigation'] }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (COLUMNS + 1)) / COLUMNS;
  const moveLongPress = useElementMoveLongPress();

  const history = useElementHistory(kind);
  const items = history.elements;
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef);
  // 顶栏随滚动收起（同首页，见文件头）
  const [headerHeight, setHeaderHeight] = useState(0);
  const { headerChrome, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(insets.top + HEADER_CONTENT_HEIGHT, HISTORY_LIST_ID);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, HISTORY_LIST_ID, listRef);
  const total = (history.data as Record<string, { meta?: { count?: number | null } | null } | null> | undefined)?.[
    kind === 'views' ? 'myViewHistory' : 'myDownloadHistory'
  ]?.meta?.count;

  const navigateToElementViewer = useCallback(
    (params: ElementViewerNavigateParams) =>
      navigation.navigate('Explore', { screen: elementViewerRouteName(params), params: elementViewerRouteParams(params) }),
    [navigation],
  );
  const viewer = useOpenElementViewer({ elements: items, onNavigate: navigateToElementViewer });

  const header = (
    <View style={styles.headerContainer}>
      {!history.isLoadingInitial ? <Text style={styles.headerMeta}>{t('history.count', { count: total ?? items.length })}</Text> : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <CustomRefreshControl isRefreshing={history.isPullingToRefresh} onRefresh={history.refresh} onScroll={scrollHandler} indicatorTopInset={headerHeight}>
        {({ onScroll }) => (
          <ReanimatedFlashList
            ref={listRef as never}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            {...masonryListProps}
            data={items}
            masonry
            numColumns={COLUMNS}
            keyExtractor={(item: FeedElement) => item.id}
            renderItem={({ item }: { item: FeedElement }) => (
              <View style={styles.itemWrap}>
                <MasonryTile element={item} width={columnWidth} onPress={viewer.openTile} onLongPress={(el) => moveLongPress.onLongPressElement(el.id)} />
              </View>
            )}
            ListHeaderComponent={header}
            ListEmptyComponent={
              history.isLoadingInitial ? null : <EmptyState inline description={t(kind === 'views' ? 'history.viewEmpty' : 'history.downloadEmpty')} />
            }
            onEndReached={history.fetchMore}
            onEndReachedThreshold={resolveEndReachedThreshold(0.6, true)}
            contentContainerStyle={{ paddingHorizontal: DEFAULT_GRID_GAP / 2, paddingTop: headerHeight, paddingBottom: LIST_BOTTOM_PADDING + insets.bottom }}
          />
        )}
      </CustomRefreshControl>
      <TabTitleHeader
        transparent
        topInset={insets.top}
        startAccessory={<HeaderBackButton onPress={navigation.goBack} accessibilityLabel={t('common.back')} />}
        center={
          <View style={styles.segments} pointerEvents="box-none">
            <Segments
              testIDPrefix="history"
              value={kind}
              options={[
                { value: 'views', label: t('drawer.viewHistory') },
                { value: 'downloads', label: t('drawer.downloadHistory') },
              ]}
              onChange={(next) => navigation.setParams({ kind: next })}
            />
          </View>
        }
        rootStyle={rootStyle}
        contentStyle={contentStyle}
        collapsed={collapsed}
        onRevealHeader={revealHeader}
        onLayout={setHeaderHeight}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  segments: { alignItems: 'center' },
  headerContainer: { alignItems: 'center', gap: theme.spacing.xxs, paddingBottom: theme.spacing.xl },
  headerMeta: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  itemWrap: { paddingHorizontal: DEFAULT_GRID_GAP / 2, paddingVertical: DEFAULT_GRID_GAP / 2 },
}));
