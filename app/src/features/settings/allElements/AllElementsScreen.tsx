/**
 * 全部元素页（m2639 AllElementsScreen + m2640 AllElementsSearchOverlay）。
 *
 * - container：flex 1、底 colors.surfacePage（参考版 SafeAreaView 只给 top，这里由 ScreenHeader 自己加顶部安全区）
 * - 页头：通用 ScreenHeader（m2250）：左返回，右边搜索 + 网格两个 secondary 圆钮；
 *   网格钮（GridIcon 20）在没有元素时禁用、图标变 colors.textTertiary，点了进无限画布（还没实现）
 * - 列表头 headerContainer：paddingBottom xxxl；headerTitleWrap marginTop sm、居中、gap xxs；
 *   标题 typography.title3 primary，副标题 "22 saves"（typography.subtext1 tertiary、lowercase）
 * - 2 列瀑布流，gap DEFAULT_GRID_GAP（参考版 12，现 2），contentContainer paddingBottom = 120 + 底部安全区；
 *   首屏加载是 6 块骨架（宽高照参考版 skeletonItems：1080×1440 / 1200 / 1000 / 1320 / 1180 / 1540）
 * - 动态栏照常显示（设计参考）
 * - 搜索：点放大镜，页头换成搜索框（autoFocus、returnKeyType search）+ Cancel；
 *   提交时 searchTerm = 输入 trim；清空输入时 searchTerm 也清空；Cancel 退出搜索并收键盘。
 *   有 searchTerm 时盖一层 SearchOverlay（m2642）显示搜索结果瀑布流
 * - 点元素：parent.navigate('Explore', …)，图 / 视频进看图页，其余进帖子页（openTile）
 *
 * Cancel 槽按m2256 cancelSlot 做 150ms 展开过渡（components/SearchBarCancelSlot，2026-11-16）；
 * 参考版没截到本页搜索态，尺寸按 m2179 SearchInput 估。
 *
 * 本版 2026-12-19 用户要求顶部同首页：页头改成透明顶栏浮在列表上（TabTitleHeader transparent：左返回；右边搜索 + 网格，
 * 搜索按钮放在中间槽靠右、网格按钮在右槽，两侧槽只有一个按钮宽），上滑整块收走（含状态栏那段）、下滑放出来（collapsibleHeader）；
 * 列表顶部留出顶栏高，下拉刷新的圈从顶栏下沿长出来；点顶栏空白处 / 收起后状态栏下面的感应带回顶（state/scrollToTop）。
 * 搜索态的页头仍是不透明的一条，盖在最上面（绝对定位，高度同顶栏）；进搜索态时先放出顶栏。
 */
import { useCallback, useRef, useState } from 'react';
import { EmptyState } from '../../../components/EmptyState';
import { SearchInput } from '../../../components/SearchInput';
import {
  elementViewerRouteName,
  elementViewerRouteParams,
  useOpenElementViewer,
  type ElementViewerNavigateParams,
} from '../../../navigation/openElementViewer';
import type { ElementViewerSource } from '@quirk/data/models/element';

/** m2639 / m2640：source { kind: 'all-elements' }，元素页菜单「Delete」走 DeleteElements（m2111） */
const ALL_ELEMENTS_SOURCE: ElementViewerSource = { kind: 'all-elements' };
import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { SearchBarCancelSlot } from '../../../components/SearchBarCancelSlot';
import { HeaderBackButton, HeaderIconButton } from '../../../components/HeaderIconButton';
import { CustomRefreshControl } from '../../../components/CustomRefreshControl';
import { useScrollToTopTarget } from '../../../state/scrollToTop';
import type { ScrollableHandle } from '../../../state/tabReselect';
import { ReanimatedFlashList } from '../../../components/ReanimatedFlashList';
import { HEADER_SCROLL_EVENT_THROTTLE, useCollapsibleHeader, useCollapsibleHeaderList } from '../../../components/collapsibleHeader';
import { TabTitleHeader } from '../../../components/TabTitleHeader';
import { SearchIcon } from '../../../components/icons/AppIcons';
import { ChevronLeftIcon, GridIcon } from '../../../components/icons/SvgIcons';
import type { FeedElement } from '@quirk/data/models/feed';
import { createCanvasEntryHandoff } from '../../canvas/canvasDatasets';
import { MoveToClusterSheet } from '../../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../../shared/moveToCluster/useElementMoveLongPress';
import { MasonryTile } from '../../shared/tiles/MasonryTile';
import { MasonryBlurHashOverlay } from '../../../components/MasonryBlurHashOverlay';
import { useAllElements, useProfileSearchElements } from '@quirk/data/queries/profileSearchQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { useImagePrefetch } from '../../shared/useImagePrefetch';
import { prefetchDisk } from '../../../utils/imagePrefetch';
import { GRID_PREFETCH_START_INDEX, tilePrefetchSource } from '../../shared/tiles/tileImage';
import { DEFAULT_GRID_GAP, HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET } from '../../../theme/barConstants';
import { SearchOverlay } from '../../shared/SearchOverlay';
import { useMasonryListProps, resolveEndReachedThreshold } from '../../../components/masonryDefaults';

const COLUMNS = 2;
/** 列表在顶栏收起逻辑里的 id（只有这一条） */
const ALL_ELEMENTS_LIST_ID = 'list:allElements';
/** m2639 contentContainer：paddingBottom = 120 + 底部安全区 */
const LIST_BOTTOM_PADDING = 120;
/** m2639 skeletonItems 的宽高 */
const SKELETON_SIZES: [number, number][] = [
  [1080, 1440],
  [1080, 1200],
  [1080, 1000],
  [1080, 1320],
  [1080, 1180],
  [1080, 1540],
];

type Props = {
  navigation: {
    goBack: () => void;
    navigate: (route: string, params?: object) => void;
  };
};

export function AllElementsScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (COLUMNS + 1)) / COLUMNS;
  // 长按保存（m2639 t19 / m2640 t11 → m2643 useElementMoveLongPress，6j-2）
  const moveLongPress = useElementMoveLongPress();
  const onLongPressTile = (el: FeedElement) => moveLongPress.onLongPressElement(el.id);

  // S4：m2639 GetAllElementsUser 经 m2614 分页（40、LATEST、refetchOnFocus——回到页面后台重拉，替代之前的 reloadSilently）
  const allElements = useAllElements();
  const items = allElements.elements;
  const loadMore = allElements.fetchMore;
  const refresh = allElements.refresh;
  const refreshing = allElements.isPullingToRefresh;
  // m2639：前 6 张落盘预取（F11）
  // 【本版 2026-11-21】取格子显示的缩略图 + `id:thumb` 键（原来取原图 URL，MasonryTile 用不上，见 home/tileImage）
  useImagePrefetch(items, {
    enabled: items.length > 0,
    startIndex: GRID_PREFETCH_START_INDEX,
    getUri: (e: FeedElement) => tilePrefetchSource(e),
    prefetch: prefetchDisk,
  });
  const loading = allElements.isLoadingInitial;
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef);
  // 顶栏随滚动收起（同首页，见文件头）
  const [headerHeight, setHeaderHeight] = useState(0);
  const { headerChrome, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(insets.top + HEADER_CONTENT_HEIGHT, ALL_ELEMENTS_LIST_ID);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, ALL_ELEMENTS_LIST_ID, listRef);

  // 副标题：m2639 取本查询的 allElements.meta.count（formatCount），加载完之前显示 0（参考版 loading 截图就是 "0 saves"）。
  // 之前读主页资料的 statistics.numberOfElements（只算主页作品），收进合集的元素不算，显示成 0（2026-11-24 用户反馈）。
  // 从元素页回来（可能删了元素）由列表的 refetchOnFocus 重拉，计数跟着更新
  const elementCount = allElements.totalCount;

  const [searchActive, setSearchActive] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // S6 / F12：m2639 / m2640 经 useOpenElementViewer 打开（带 loadMore / hasMore / source）
  const navigateToElementViewer = useCallback(
    (params: ElementViewerNavigateParams) =>
      navigation.navigate('Explore', { screen: elementViewerRouteName(params), params: elementViewerRouteParams(params) }),
    [navigation],
  );
  const gridViewer = useOpenElementViewer({
    elements: items,
    source: ALL_ELEMENTS_SOURCE,
    onNavigate: navigateToElementViewer,
  });

  // m2639 t21：有元素才响应；createCanvasEntryHandoff({ elements, interactionSource: AllElements }) →
  // push { source: 'elements', handoffId, datasetKey: 'all-elements', title: settings.allElements }，画布里就是这批元素
  const openCanvas = () => {
    if (items.length === 0) return;
    const handoffId = createCanvasEntryHandoff({ elements: items });
    navigation.navigate('Explore', {
      screen: 'InfiniteCanvas',
      params: { source: 'elements', handoffId, datasetKey: 'all-elements', title: t('settings.allElements'), requestAt: Date.now() },
    });
  };

  const cancelSearch = () => {
    setSearchActive(false);
    setSearchInput('');
    setSearchTerm('');
    Keyboard.dismiss();
  };

  const onChangeSearch = (text: string) => {
    setSearchInput(text);
    if (text.trim().length === 0) setSearchTerm('');
  };

  const renderTile = ({ item }: { item: FeedElement }) => (
    <View style={styles.itemWrap}>
      <MasonryTile element={item} width={columnWidth} onPress={gridViewer.openTile} onLongPress={onLongPressTile} />
    </View>
  );

  const header = (
    <View style={styles.headerContainer}>
      <View style={styles.headerTitleWrap}>
        <Text style={styles.headerTitle}>{t('settings.allElements')}</Text>
        <Text style={styles.headerMeta}>{t('settings.allElementsDescription', { formattedCount: loading ? 0 : (elementCount ?? items.length) })}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={[styles.listFill, { paddingTop: headerHeight }]}>
          {header}
          <View style={styles.skeletonRow}>
            {[0, 1].map((c) => (
              <View key={c} style={styles.skeletonColumn}>
                {SKELETON_SIZES.filter((_, i) => i % COLUMNS === c).map(([w, h], i) => (
                  <View key={i} style={[styles.skeletonTile, { height: (columnWidth * h) / w }]} />
                ))}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <CustomRefreshControl isRefreshing={refreshing} onRefresh={refresh} onScroll={scrollHandler} indicatorTopInset={headerHeight}>
          {({ onScroll }) => (
            <ReanimatedFlashList
              ref={listRef as never}
              onScroll={onScroll}
              onContentSizeChange={onContentSizeChange}
              scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
              // m2639 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
              {...masonryListProps}
              data={items}
              masonry
              numColumns={COLUMNS}
              keyExtractor={(item: FeedElement) => item.id}
              renderItem={renderTile}
              ListHeaderComponent={header}
              ListEmptyComponent={<EmptyState inline title={t('profile.searchElementsEmptyTitle')} description={t('profile.searchElementsEmptyHint')} />}
              onEndReached={loadMore}
              // m2639 传 0.6，m2325 网格取 max(阈值, 1)（F8）
              onEndReachedThreshold={resolveEndReachedThreshold(0.6, true)}
              contentContainerStyle={{
                paddingHorizontal: DEFAULT_GRID_GAP / 2,
                paddingTop: headerHeight,
                paddingBottom: LIST_BOTTOM_PADDING + insets.bottom,
              }}
            />
          )}
        </CustomRefreshControl>
      )}

      {searchActive ? (
        <View style={[styles.searchHeader, { paddingTop: insets.top, height: HEADER_CONTENT_HEIGHT + insets.top }]}>
          <HeaderIconButton
            Icon={<ChevronLeftIcon size={24} color={theme.colors.textPrimary} />}
            onPress={navigation.goBack}
            accessibilityLabel={t('common.back')}
          />
          <SearchInput
            value={searchInput}
            onChangeText={onChangeSearch}
            autoFocus
            onSubmitEditing={() => setSearchTerm(searchInput.trim())}
            style={styles.searchInput}
          />
          {/* m2256 cancelSlot：150ms 展开过渡（components/SearchBarCancelSlot） */}
          <SearchBarCancelSlot active label={t('common.cancel')} onPress={cancelSearch} />
        </View>
      ) : (
        <TabTitleHeader
          transparent
          topInset={insets.top}
          startAccessory={<HeaderBackButton onPress={navigation.goBack} accessibilityLabel={t('common.back')} />}
          // 两侧槽只有一个按钮宽：搜索放中间槽靠右，网格放右槽（见文件头）
          center={
            <View style={styles.centerActions} pointerEvents="box-none">
              <HeaderIconButton
                Icon={<SearchIcon size={24} color={theme.colors.textPrimary} />}
                onPress={() => {
                  revealHeader();
                  setSearchActive(true);
                }}
                accessibilityLabel={t('common.search')}
              />
            </View>
          }
          endAccessory={
            <HeaderIconButton
              Icon={<GridIcon size={20} color={items.length === 0 ? theme.colors.textTertiary : theme.colors.textPrimary} />}
              disabled={items.length === 0}
              onPress={openCanvas}
              accessibilityLabel={t('canvas.viewCanvas')}
            />
          }
          rootStyle={rootStyle}
          contentStyle={contentStyle}
          collapsed={collapsed}
          onRevealHeader={revealHeader}
          onLayout={setHeaderHeight}
        />
      )}

      <AllElementsSearchOverlay
        visible={searchActive && searchTerm.length > 0}
        searchTerm={searchTerm}
        columnWidth={columnWidth}
        onOpenViewer={navigateToElementViewer}
        onItemLongPress={onLongPressTile}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

/** m2640 AllElementsSearchOverlay：搜索结果瀑布流盖在列表上 */
function AllElementsSearchOverlay({
  visible,
  searchTerm,
  columnWidth,
  onOpenViewer,
  onItemLongPress,
}: {
  visible: boolean;
  searchTerm: string;
  columnWidth: number;
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  onItemLongPress: (element: FeedElement) => void;
}) {
  const masonryListProps = useMasonryListProps();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // S4：m2640 → m2648 useProfileSearchElements（自己的元素，分页 40）；第一页回来（或出错）前不出结果
  const viewerId = useSessionStore((s) => s.user?.id);
  const search = useProfileSearchElements({ userId: viewerId, searchTerm, skip: !visible });
  const settled = search.hasResolvedFirstPage || search.error != null;
  // m2640：visible && 有搜索词 && (loading || isLoadingInitial) && 已有元素 → 网格照旧显示，上面盖 m2641 blurhash 遮罩
  const showBlurHashOverlay = visible && searchTerm.length > 0 && (search.loading || search.isLoadingInitial) && search.elements.length > 0;
  const results: FeedElement[] | null = visible && settled && (!search.isLoadingInitial || showBlurHashOverlay) ? search.elements : null;
  const gridContentStyle = {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingTop: DEFAULT_GRID_GAP,
    paddingBottom: LIST_BOTTOM_PADDING + insets.bottom,
  };
  const { openTile } = useOpenElementViewer({
    elements: search.elements,
    source: ALL_ELEMENTS_SOURCE,
    onNavigate: onOpenViewer,
  });

  return (
    <SearchOverlay visible={visible}>
      {results == null ? null : (
        <ReanimatedFlashList
          // m2640 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
          {...masonryListProps}
          data={results}
          onEndReached={search.loadMore}
          masonry
          numColumns={COLUMNS}
          keyExtractor={(item: FeedElement) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }: { item: FeedElement }) => (
            <View style={styles.itemWrap}>
              <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={onItemLongPress} />
            </View>
          )}
          ListEmptyComponent={<EmptyState inline title={t('profile.searchElementsEmptyTitle')} description={t('profile.searchElementsEmptyHint')} />}
          contentContainerStyle={gridContentStyle}
        />
      )}
      {showBlurHashOverlay ? (
        <MasonryBlurHashOverlay
          elements={search.elements}
          numColumns={COLUMNS}
          columnWidth={columnWidth}
          contentContainerStyle={gridContentStyle}
          itemWrapStyle={styles.itemWrap}
          overlayElevation={2}
        />
      ) : null}
    </SearchOverlay>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  // 中间槽：搜索按钮靠右，和右槽的网格按钮隔 spacing.xs（同原来两个按钮的间距）
  centerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingRight: theme.spacing.xs,
  },
  // 搜索态页头：不透明，盖在列表最上面（绝对定位，高度同顶栏）
  searchHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.surfacePage,
    zIndex: 110,
  },
  searchInput: { flex: 1 },
  listFill: {
    flex: 1,
  },
  headerContainer: {
    paddingBottom: theme.spacing.xxxl,
  },
  // m2639 写的是 marginTop spacing.sm，但设计参考里标题 Text 顶边正好贴着页头底边（y 305 / 页头 304），
  // 按实测取 0
  headerTitleWrap: {
    marginTop: 0,
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  headerTitle: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
  },
  headerMeta: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    textTransform: 'lowercase',
  },
  // m2325 tileContainer：四周各半个 gap，行距和列距都是 12
  itemWrap: {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingVertical: DEFAULT_GRID_GAP / 2,
  },
  skeletonRow: {
    paddingTop: DEFAULT_GRID_GAP / 2,
    flexDirection: 'row',
    paddingHorizontal: DEFAULT_GRID_GAP,
    gap: DEFAULT_GRID_GAP,
  },
  skeletonColumn: {
    flex: 1,
    gap: DEFAULT_GRID_GAP,
  },
  skeletonTile: {
    borderRadius: theme.borderRadius.element,
    backgroundColor: theme.colors.surfaceCard,
  },
}));
