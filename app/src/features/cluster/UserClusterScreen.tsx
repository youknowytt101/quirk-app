/**
 * 合集详情页（m3262 UserClusterScreen，路由 Routes.USER_CLUSTER_ROOT）。
 *
 * - container：flex 1、底色 colors.surfacePage
 * - 页头：悬浮在内容上（absolute、透明底，2026-11-29 用户要求同主页 / 详情页：顶部不要背景色条，
 *   网格直接滚到屏幕顶边、从按钮底下过）；左边返回按钮，右边搜索 + 更多，都是 HEADER_CONTROL_SIZE 40 的纯图标按钮
 *   （HeaderIconButton，2026-12-18 用户定全站顶栏按钮不要圆底）。网格 contentContainerStyle 的 paddingTop = 安全区 + 页头高，
 *   相似页同样（2026-12-18 起也从页头下面滚过）；整理态从页头下面开始
 * - 列表头是 UserClusterHeader（m3278）：标题 + "@owner · N elements" + 协作者头像行
 * - 下面是 2 列瀑布流，复用 Home / Profile 的 MasonryTile
 * - 底部动态栏切到合集操作态（m2197）：Organize / Add / Similar / Share，
 *   栏宽 TAB_BAR_CLUSTER_USER_WIDTH 280、高 TAB_BAR_HEIGHT_TALL 60，没有右侧圆钮
 *
 * - 点 Organize 进整理态（见 OrganizeGrid）：元素可点选、长按拖动排序；动态栏换成 Move / Remove / Done
 *
 * 参考版这一页还有相似模式、搜索浮层、合集菜单 / 邀请 / 分享三个面板、Shop 区块，
 * 都还没做，见 31 号报告。
 */
import { useIsFocused, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  elementViewerRouteName,
  elementViewerRouteParams,
  openElementViewer,
  useOpenElementViewer,
  type ElementViewerNavigateParams,
} from '../../navigation/openElementViewer';
import type { ElementViewerSource } from '@quirk/data/models/element';
import { useTranslation } from 'react-i18next';
import { BackHandler, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderBackButton, HeaderIconButton } from '../../components/HeaderIconButton';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useLatestCompletedUpload } from '../../upload/uploadRecords';
import { useLinkPublishes } from '../../upload/linkPublishQueue';
import { useSessionStore } from '@quirk/data/state/session';
import { UploadFeedStateTile } from '../upload/UploadFeedStateCard';
import { isUploadPlaceholderItem, useUploadGrid } from '../upload/uploadFeed';
import { CheckIcon, MagicSearchIcon, MoreIcon, MoveIcon, OrganizeIcon, PlusIcon, ShareIcon, TrashIcon } from '../../components/icons/SvgIcons';
import { SearchIcon } from '../../components/icons/AppIcons';
import { EmptyState, LoadErrorState } from '../../components/EmptyState';
import { ScreenHeader } from '../../components/ScreenHeader';
import { repositories } from '@quirk/data';
import type { FeedElement } from '@quirk/data/models/feed';
import { CLUSTER_ELEMENT_PAGE_SIZE } from '@quirk/data/models/pageSizes';
import type { ProfileCollection } from '@quirk/data/models/profile';
import { useToastStore } from '../../state/toastStore';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import { ScrollToTopLayer } from '../../components/ScrollToTopLayer';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import {
  DEFAULT_GRID_GAP,
  HEADER_CONTENT_HEIGHT,
  HEADER_CONTROL_SIZE,
  HEADER_ICON_SIZE,
  TAB_BAR_PROFILE_ELEMENTS_WIDTH,
  HEADER_HORIZONTAL_INSET,
  getBarReservedSpace,
} from '../../theme/barConstants';
import { useTabBarStore } from '../../state/tabBarStore';
import { ClusterMenuSheet } from './ClusterMenuSheet';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { OrganizeGrid, reconcileGridItems } from './OrganizeGrid';
import { UserClusterHeader } from './UserClusterHeader';
import { CreateFlow } from '../create/CreateFlow';
import { ScopedSearchOverlay } from '../search/ScopedSearchOverlay';
import { ClusterSimilarPage, SIMILAR_PAGE_TRANSITION_MS } from './ClusterSimilarPage';
import { ClusterSuggestedElementsEmptyState } from './ClusterSuggestedElementsEmptyState';
import { DeferredShareClusterSheet as ShareClusterSheet } from './DeferredShareClusterSheet';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { useImagePrefetch } from '../shared/useImagePrefetch';
import { prefetchDisk } from '../../utils/imagePrefetch';
import { GRID_PREFETCH_START_INDEX, tilePrefetchSource } from '../shared/tiles/tileImage';
import { useCluster } from '@quirk/data/queries/useCluster';
import { useClusterSearchElements } from '@quirk/data/queries/clusterSearchQueries';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { INTERACTION_SOURCE, type InteractionContext } from '@quirk/data/models/interactions';
import { useClusterMenuActions } from './useClusterMenuActions';
import { useClusterOrganize } from './useClusterOrganize';

const ELEMENT_COLUMNS = 2;
const EMPTY_ELEMENTS: FeedElement[] = [];

type Props = {
  route?: {
    params?: {
      clusterId?: string;
      /** 原 Routes.SUB_CLUSTER 的 parentClusterName / subClusterName（KI-38）；parentClusterId 是本版为面包屑回跳加的 */
      parentClusterName?: string;
      parentClusterId?: string;
      subClusterName?: string;
    };
  };
  navigation: {
    goBack: () => void;
    navigate: (route: string, params?: object) => void;
    push: (route: string, params?: object) => void;
    getState: () => { index: number; routes: { name: string; params?: { clusterId?: string } }[] };
  };
};

export function UserClusterScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();

  const clusterId = route?.params?.clusterId ?? 'me-c-0';
  // m3278 t7：子合集 → SUB_CLUSTER { clusterId, followerId, subClusterName, parentClusterName }
  const openSubCluster = (sub: ProfileCollection) =>
    navigation.push('UserClusterRoot', {
      clusterId: sub.id,
      subClusterName: sub.name,
      parentClusterName: cluster?.name,
      parentClusterId: clusterId,
    });
  // m3278 t8：上一页就是父合集 → goBack，否则 push 父合集
  const openParentCluster = () => {
    const parentId = route?.params?.parentClusterId;
    if (parentId == null) return;
    const state = navigation.getState();
    const previous = state.routes[state.index - 1];
    if (previous?.name === 'UserClusterRoot' && previous.params?.clusterId === parentId) navigation.goBack();
    else navigation.push('UserClusterRoot', { clusterId: parentId });
  };
  // m3264 → m3256 useCluster（S4 迁 urql：详情 cache-first、元素经 m2614 分页、回到页面后台重拉）。
  // 待确认：m3264 传给 useCluster 的 refetchOnFocus；本版之前每次 focus 都重拉，这里传 true 保持
  const clusterQuery = useCluster({ clusterId, refetchOnFocus: true });
  const cluster = clusterQuery.cluster;
  // 整理态拖动排序 / 移除要先改本地顺序再提交，所以列表仍有一份本地副本，跟着查询结果同步
  const [elements, setElements] = useState<FeedElement[]>([]);
  // 拖动排序的提交还在路上（m3258 runPersistence 排队串行）：查询结果按 reconcileGridItems 合进本地顺序，不冲掉刚拖好的
  const reorderChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingReordersRef = useRef(0);
  useEffect(
    () => setElements((current) => (pendingReordersRef.current > 0 ? reconcileGridItems(current, clusterQuery.elements) : clusterQuery.elements)),
    [clusterQuery.elements],
  );
  const serverElementsRef = useRef(clusterQuery.elements);
  serverElementsRef.current = clusterQuery.elements;
  // 详情到了才挂页头 / 网格 / 空态（见下面 FlashList 的 data）
  const gridReady = clusterQuery.cluster != null;
  const shareableElements = elements;
  // m3264：合集网格前 6 张落盘预取（F11）
  // 【本版 2026-11-21】取格子显示的缩略图 + `id:thumb` 键（原来取原图 URL，MasonryTile 用不上，见 home/tileImage）
  useImagePrefetch(elements, {
    enabled: gridReady && elements.length > 0,
    startIndex: GRID_PREFETCH_START_INDEX,
    getUri: (e: FeedElement) => tilePrefetchSource(e),
    prefetch: prefetchDisk,
  });

  const loadError = clusterQuery.error != null && cluster == null;
  // 写操作之后重拉：详情 network-only + 元素后台重拉第一页（写操作还没全改走 urql 缓存更新前的过渡）
  // revalidate 只在还停在第一页时才重拉（m2614 revalidate 的 cursorValue === null 条件），翻过页就空转：
  // 元素数够一页（可能已翻页）时改用 refresh 从第一页重来
  const { reexecuteQuery: reexecuteDetails, revalidateElements, refreshElements } = clusterQuery;
  const loadedElementCount = clusterQuery.elements.length;
  const reload = useCallback(async () => {
    reexecuteDetails({ requestPolicy: 'network-only' });
    if (loadedElementCount >= CLUSTER_ELEMENT_PAGE_SIZE) refreshElements();
    else revalidateElements();
  }, [loadedElementCount, reexecuteDetails, refreshElements, revalidateElements]);
  // m3264 → m2325 下拉刷新：refreshing = isPullingToRefresh、onRefresh = refreshElements，整理态不可拉（整理态是另一个网格）
  const onPullRefresh = refreshElements;

  // ---- 「更多」菜单（m3028 ClusterMenuSheet）----
  const [menuOpen, setMenuOpen] = useState(false);
  // 动态栏 Add → 新建元素面板（m2197 openCreateSheet → m3052 CreateSheet）
  const [createOpen, setCreateOpen] = useState(false);
  // 页头搜索 → 合集内搜索浮层（m3281）
  const [searchOpen, setSearchOpen] = useState(false);
  const [clusterSearchTerm, setClusterSearchTerm] = useState('');
  const clusterSearch = useClusterSearchElements({ clusterId, searchTerm: clusterSearchTerm, skip: !searchOpen });
  // S6 / F12：m3264 网格、m3281 合集内搜索都经 useOpenElementViewer 打开元素页，
  // source { kind: 'collection', collectionId }（元素页菜单「Remove」从这个合集断开，m2111）
  const elementViewerSource = useMemo<ElementViewerSource>(() => ({ kind: 'collection', collectionId: clusterId }), [clusterId]);
  // 推荐 V2 埋点（本版 2026-11-25）：COLLECTION_OWN / COLLECTION_OTHER（参考版 UserInteractionSource），上下文 = 合集 id
  const canEditCluster = clusterQuery.cluster?.canEdit ?? false;
  const clusterInteraction = useMemo<InteractionContext>(
    () => ({ source: canEditCluster ? INTERACTION_SOURCE.CollectionOwn : INTERACTION_SOURCE.CollectionOther, contextId: clusterId }),
    [canEditCluster, clusterId],
  );
  const navigateToElementViewer = useCallback(
    (params: ElementViewerNavigateParams) => navigation.navigate(elementViewerRouteName(params), elementViewerRouteParams(params)),
    [navigation],
  );
  const gridElementViewer = useOpenElementViewer({
    elements,
    userInteractionSource: clusterInteraction.source,
    interactionContextId: clusterInteraction.contextId,
    source: elementViewerSource,
    onNavigate: navigateToElementViewer,
  });
  const searchElementViewer = useOpenElementViewer({
    elements: clusterSearch.elements,
    userInteractionSource: clusterInteraction.source,
    interactionContextId: clusterInteraction.contextId,
    source: elementViewerSource,
    onNavigate: navigateToElementViewer,
  });
  const openMenu = () => {
    if (cluster) setMenuOpen(true);
  };
  const { clusterLink, shareOpen, setShareOpen, shareCluster, copyClusterLink, togglePinned, deleteCluster, removeFromParent, parentClusterName } =
    useClusterMenuActions({
      cluster,
      clusterId,
      setMenuOpen,
      reload,
      goBack: navigation.goBack,
      parentClusterNameParam: route?.params?.parentClusterName,
    });

  const {
    organizing,
    setOrganizing,
    gridScrollY,
    gridListRef,
    selectedIds,
    moveSheetOpen,
    setMoveSheetOpen,
    otherCollections,
    moveLongPress,
    onGridLongPress,
    toggleSelected,
    finishOrganizing,
    removeSelected,
    moveSelected,
  } = useClusterOrganize({ cluster, clusterId, clusterInteraction, reload });

  // ---- 相似页（m3262 activePage 'similar' + m3263 ClusterBodyPager）----
  const isFocusedForBack = useIsFocused();
  const [similarOpened, setSimilarOpened] = useState(false);
  const [similarActive, setSimilarActive] = useState(false);
  // 点顶栏回顶（state/scrollToTop）：合集网格；看相似 / 整理时不算
  useScrollToTopTarget(gridListRef, !similarActive && !organizing);
  const similarProgress = useSharedValue(0);
  const [pageDistance, setPageDistance] = useState(windowHeight);
  const openSimilar = () => {
    setSimilarOpened(true);
    setSimilarActive(true);
    similarProgress.value = withTiming(1, { duration: SIMILAR_PAGE_TRANSITION_MS });
  };
  const returnToCollection = useCallback(() => {
    similarProgress.value = withTiming(0, { duration: SIMILAR_PAGE_TRANSITION_MS });
    setSimilarActive(false);
  }, [similarProgress]);
  useEffect(() => {
    if (!similarActive || !isFocusedForBack) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToCollection();
      return true;
    });
    return () => sub.remove();
  }, [similarActive, isFocusedForBack, returnToCollection]);
  const collectionPageStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -similarProgress.value * pageDistance }],
    opacity: interpolate(similarProgress.value, [0, 1], [1, 0], Extrapolation.CLAMP),
  }));
  const similarPageStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - similarProgress.value) * pageDistance }],
  }));
  const setScrollToTopBar = useTabBarStore((s) => s.setScrollToTopBar);

  // 底部动态栏切到合集操作态（m2197）。只在本页聚焦时占用；推到别的页面 / 离开时按 owner 还原，
  // 从元素页、主页返回时重新设上
  const setClusterActions = useTabBarStore((s) => s.setClusterActions);
  const releaseBar = useTabBarStore((s) => s.releaseBar);
  const barOwner = useRoute().key;
  const isFocused = useIsFocused();
  const impressionPairs = useImpressionTracking({
    enabled: isFocused && gridReady && !searchOpen,
    userInteractionSource: clusterInteraction.source,
    contextId: clusterInteraction.contextId,
  });
  useEffect(() => {
    if (!isFocused) {
      releaseBar(barOwner);
      return;
    }
    if (!cluster) return;
    // 相似页：底栏换成黑色回顶钮（m2195），点了回合集
    if (similarActive) {
      setScrollToTopBar({ onPress: returnToCollection }, barOwner);
      return;
    }
    const iconColor = theme.colors.textPrimary;
    if (organizing) {
      // m2190 OrganizeClusterActionTabBarContent（inline 变体）。栏宽按设计参考量是 210
      // （= TAB_BAR_PROFILE_ELEMENTS_WIDTH），三个按钮各 67dp 正好对上 (210 - 2×4) / 3
      const nothingSelected = selectedIds.size === 0;
      setClusterActions(
        [
          {
            key: 'move',
            label: t('common.move'),
            icon: <MoveIcon size={24} color={iconColor} />,
            // 6j-1a：Move 面板自带「Create collection」，没有其它合集也能新建后移入，不再因此禁用
            disabled: nothingSelected,
            onPress: () => setMoveSheetOpen(true),
          },
          {
            key: 'remove',
            label: t('common.remove'),
            icon: <TrashIcon size={24} color={iconColor} />,
            disabled: nothingSelected,
            onPress: removeSelected,
          },
          {
            key: 'done',
            label: t('common.done'),
            icon: <CheckIcon size={24} color={iconColor} />,
            onPress: finishOrganizing,
          },
        ],
        { width: TAB_BAR_PROFILE_ELEMENTS_WIDTH, variant: 'organize' },
        barOwner,
      );
      return;
    }
    // m3283 useClusterActionBarState（KI-46 重新取证）：t6 里 isEnabled && canUseClusterActions（= canContribute）为假时
    // 直接 pop 掉本页的栏条目，底部回到普通标签栏；m2061「See similar ⌄」栏只在可投稿时作为 replace 条目出现。
    // 参考版 @spaces「The Living Room Bench」实测别人的合集底部是普通标签栏。本版没有 canContribute，用 canEdit 近似。
    // （6h 曾按「不能投稿 → 看相似栏」实现，与实测不符，已改）
    if (!cluster.canEdit) {
      releaseBar(barOwner);
      return;
    }
    setClusterActions(
      [
        {
          key: 'organize',
          label: t('cluster.organize'),
          icon: <OrganizeIcon size={24} color={iconColor} />,
          disabled: !cluster.canEdit,
          onPress: () => setOrganizing(true),
        },
        {
          key: 'add',
          label: t('cluster.add'),
          icon: <PlusIcon size={24} color={iconColor} />,
          disabled: !cluster.canEdit,
          onPress: () => setCreateOpen(true),
        },
        {
          key: 'similar',
          label: t('cluster.similar'),
          icon: <MagicSearchIcon size={24} color={iconColor} />,
          onPress: openSimilar,
        },
        {
          key: 'share',
          label: t('cluster.share'),
          icon: <ShareIcon size={24} color={iconColor} />,
          onPress: shareCluster,
        },
      ],
      undefined,
      barOwner,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cluster, setClusterActions, t, theme.colors.textPrimary, organizing, selectedIds, otherCollections, isFocused, similarActive]);

  useEffect(() => () => releaseBar(barOwner), [releaseBar, barOwner]);

  const columnWidth = (width - DEFAULT_GRID_GAP * (ELEMENT_COLUMNS + 1)) / ELEMENT_COLUMNS;
  /** 悬浮页头占的高度：安全区 + headerBar（(48 + 40) / 2 = 44） */
  const headerOverlayHeight = insets.top + (HEADER_CONTENT_HEIGHT + HEADER_CONTROL_SIZE) / 2;
  // 上传状态占位格（m3264 createUploadPlaceholderElement / getClusterGridElements）：自己能传的合集网格第一格
  const uploadViewerId = useSessionStore((s) => s.user?.id ?? null);
  const uploadScope = useMemo(
    () => (canEditCluster && uploadViewerId ? { userId: uploadViewerId, clusterId } : null),
    [canEditCluster, uploadViewerId, clusterId],
  );
  const { items: gridItems, tileProps: uploadTileProps } = useUploadGrid(uploadScope, elements);
  // 传完了刷新列表（m1738 useLatestCompletedUpload → revalidate）
  const latestCompletedUpload = useLatestCompletedUpload(uploadScope ?? { userId: null, clusterId: null });
  const latestCompletedJobId = latestCompletedUpload?.jobId ?? null;
  // 本版 2026-12-03：后台发的链接帖子（upload/linkPublishQueue.ts）建好了也刷新
  const linkPublishes = useLinkPublishes(uploadScope ?? { userId: null, clusterId: null });
  const latestLinkCompletedAt = linkPublishes.reduce((max, r) => Math.max(max, r.completedAt ?? 0), 0);
  useEffect(() => {
    if (latestCompletedJobId != null || latestLinkCompletedAt > 0) reload().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在新完成一条时刷新
  }, [latestCompletedJobId, latestLinkCompletedAt]);

  // 本版：合集不存在 / 看不了（含被拉黑），不显示缓存里的旧网格，也不留整页空白
  if (clusterQuery.notFound) {
    return (
      <View style={styles.container}>
        <ScreenHeader onBack={navigation.goBack} backLabel={t('common.back')} />
        <EmptyState title={t('cluster.notFound')} />
      </View>
    );
  }

  if (loadError && !cluster) {
    return (
      <View style={styles.container}>
        <ScreenHeader onBack={navigation.goBack} backLabel={t('common.back')} />
        <LoadErrorState onRetry={() => void reload()} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top }]} pointerEvents="box-none">
        <View style={styles.headerBar} pointerEvents="box-none">
          {/* 按钮以外的地方点了回顶（2026-12-19，state/scrollToTop），垫在最下层 */}
          <ScrollToTopLayer />
          <HeaderBackButton onPress={navigation.goBack} />
          <View style={styles.headerRightActions}>
            <HeaderIconButton
              Icon={<SearchIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />}
              onPress={() => setSearchOpen(true)}
              accessibilityLabel={t('common.search')}
            />
            <HeaderIconButton
              Icon={<MoreIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />}
              onPress={openMenu}
              accessibilityLabel={t('a11y.more')}
            />
          </View>
        </View>
      </View>

      <View style={styles.pages}>
        <View
          style={[styles.pages, organizing && styles.pagesHidden]}
          pointerEvents={organizing ? 'none' : 'auto'}
          onLayout={(e) => setPageDistance(e.nativeEvent.layout.height)}
        >
          <Animated.View style={[styles.pages, collectionPageStyle]} pointerEvents={similarActive ? 'none' : 'auto'}>
            <CustomRefreshControl
              isRefreshing={clusterQuery.isPullingToRefresh}
              onRefresh={onPullRefresh}
              scrollY={gridScrollY}
              indicatorTopInset={headerOverlayHeight}
            >
              {({ onScroll, scrollEventThrottle }) => (
                <ReanimatedFlashList
                  ref={gridListRef as never}
                  onScroll={onScroll}
                  scrollEventThrottle={scrollEventThrottle}
                  // m3264 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
                  {...masonryListProps}
                  // m3262 一直挂 UserClusterHeader（cluster 未到也挂）；本版页头要等详情到才挂。
                  // 元素先到时 FlashList 2 缺省 maintainVisibleContentPosition 会锚住第一个元素，页头挂上后列表停在页头下面。
                  // 所以详情到之前不给元素，让页头和元素同一帧挂上
                  data={gridReady ? gridItems : EMPTY_ELEMENTS}
                  viewabilityConfigCallbackPairs={impressionPairs}
                  masonry
                  numColumns={ELEMENT_COLUMNS}
                  // m3264：到底翻下一页（S4 起合集元素分页，每页 40）
                  onEndReached={clusterQuery.loadMore}
                  onEndReachedThreshold={1}
                  keyExtractor={(item: FeedElement) => item.id}
                  contentContainerStyle={{
                    paddingHorizontal: DEFAULT_GRID_GAP / 2,
                    paddingTop: headerOverlayHeight,
                    paddingBottom: getBarReservedSpace(insets.bottom),
                  }}
                  ListHeaderComponent={
                    gridReady && cluster ? (
                      <UserClusterHeader
                        cluster={cluster}
                        onOwnerPress={() => navigation.navigate('Profile', { userId: cluster.ownerId })}
                        parentClusterName={parentClusterName}
                        onParentPress={openParentCluster}
                        onSubClusterPress={openSubCluster}
                        subClusters={clusterQuery.subClusters}
                      />
                    ) : null
                  }
                  ListEmptyComponent={
                    !gridReady || !cluster || clusterQuery.isLoadingInitial ? null : cluster.canEdit ? (
                      // m3262：能投稿的空合集挂 m3273 推荐元素空态，View 打开相似页（本版没有 canContribute，用 canEdit 近似，同 KI-46）
                      // m3262 t16：「查看」→ SELECT_CLUSTER_ELEMENTS { clusterId, searchTerm: 合集名, completionLabel 'done' }（选完 Done 返回本页），
                      // 不是相似页（2026-11-25 用户对照参考版更正）
                      <ClusterSuggestedElementsEmptyState
                        clusterName={cluster.name}
                        onPress={() =>
                          (navigation.navigate as (route: string, params: object) => void)('SelectClusterElements', {
                            clusterId,
                            searchTerm: cluster.name ?? '',
                            completionLabel: 'done',
                          })
                        }
                      />
                    ) : (
                      <EmptyState inline title={t('cluster.noElementsYet')} description={t('cluster.noElementsYetHint')} />
                    )
                  }
                  renderItem={({ item }: { item: FeedElement }) => (
                    <View style={styles.itemWrap}>
                      {isUploadPlaceholderItem(item) ? (
                        <UploadFeedStateTile itemWidth={columnWidth} {...uploadTileProps} />
                      ) : (
                        <MasonryTile
                          element={item}
                          width={columnWidth}
                          // m3264 useOpenElementViewer（source collection，S6 / F12）；锁定的格子自己开购买弹窗
                          onPress={gridElementViewer.openTile}
                          onLongPress={onGridLongPress}
                        />
                      )}
                    </View>
                  )}
                />
              )}
            </CustomRefreshControl>
          </Animated.View>
          {similarOpened ? (
            <Animated.View style={[StyleSheet.absoluteFill, similarPageStyle]} pointerEvents={similarActive ? 'auto' : 'none'}>
              <ClusterSimilarPage
                clusterId={clusterId}
                contentTopInset={headerOverlayHeight}
                progress={similarProgress}
                pageDistance={pageDistance}
                onReturn={() => setSimilarActive(false)}
                active={isFocused && similarActive}
                // m3271：相似网格打开元素页（本版相似列表一次取完，没有 loadMore）；来源 CLUSTER_RECOMMENDATIONS、上下文 = 合集 id（推荐 V2 埋点）
                onElementPress={(el) =>
                  openElementViewer(el, navigateToElementViewer, {
                    userInteractionSource: INTERACTION_SOURCE.ClusterRecommendations,
                    interactionContextId: clusterId,
                  })
                }
              />
            </Animated.View>
          ) : null}
        </View>
        {organizing ? (
          // 整理态盖在普通网格上面；普通网格不卸载（卸了再挂图片全重载、回来停在顶部，2026-11-26 用户反馈）
          <View style={styles.organizeLayer}>
            <OrganizeGrid
              elements={elements}
              columnWidth={columnWidth}
              gap={DEFAULT_GRID_GAP}
              selectedIds={selectedIds}
              contentPaddingTop={headerOverlayHeight}
              contentPaddingBottom={getBarReservedSpace(insets.bottom)}
              // 从普通网格当前位置开始（底部长按进整理不再跳到顶部，2026-11-26），滚动写回 gridScrollY，退出时普通网格对齐过去
              initialScrollY={gridScrollY.get()}
              scrollY={gridScrollY}
              onToggle={toggleSelected}
              onReorder={(ids, move) => {
                // 本地先按新顺序排（退出整理态后普通网格直接是新顺序），再提交
                setElements((current) => {
                  const byId = new Map(current.map((e) => [e.id, e]));
                  return ids.map((id) => byId.get(id)).filter((e): e is FeedElement => e != null);
                });
                // m3258 runPersistence：每次拖动只提交被拖的那个，按顺序排队发（连着拖几次不会乱序）；
                // 失败（m3255 onReorderError）退回服务端顺序（revertToStartingOrder）+ toast errors.pleaseTryAgain
                pendingReordersRef.current += 1;
                reorderChainRef.current = reorderChainRef.current
                  .then(() => repositories.cluster.reorderElements(clusterId, ids, move))
                  .catch(() => {
                    setElements(serverElementsRef.current);
                    useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
                  })
                  .finally(() => {
                    pendingReordersRef.current -= 1;
                  });
              }}
              header={
                cluster ? (
                  <UserClusterHeader
                    cluster={cluster}
                    onOwnerPress={() => navigation.navigate('Profile', { userId: cluster.ownerId })}
                    parentClusterName={parentClusterName}
                    onParentPress={openParentCluster}
                    onSubClusterPress={openSubCluster}
                    subClusters={clusterQuery.subClusters}
                  />
                ) : null
              }
            />
          </View>
        ) : null}
      </View>
      {cluster ? (
        <ClusterMenuSheet
          visible={menuOpen}
          cluster={cluster}
          onClose={() => setMenuOpen(false)}
          onCopyLink={copyClusterLink}
          onShare={shareCluster}
          onViewCanvas={() => {
            // m3084 t22：关菜单后 pushInfiniteCanvasOntoActiveStack({ source: 'cluster', clusterId, clusterName })（带 requestAt），
            // 画布里是这个合集的元素（m2763 loadClusterCanvasDataset）
            setMenuOpen(false);
            navigation.push('InfiniteCanvas', { source: 'cluster', clusterId, clusterName: cluster.name, requestAt: Date.now() });
          }}
          onOrganize={() => {
            setMenuOpen(false);
            setOrganizing(true);
          }}
          onTogglePinned={togglePinned}
          onEdit={() => {
            setMenuOpen(false);
            navigation.navigate('EditCluster', { clusterId });
          }}
          onDelete={() => void deleteCluster()}
          onRemoveFromParent={() => void removeFromParent()}
        />
      ) : null}
      {searchOpen && cluster ? (
        <ScopedSearchOverlay<FeedElement>
          name={cluster.name}
          badgeImage={cluster.cover}
          // m3281 → m3282 useClusterSearchElements（S4 迁 urql，分页 40）
          results={clusterSearch.loading && clusterSearch.elements.length === 0 ? null : clusterSearch.elements}
          onTermChange={setClusterSearchTerm}
          onEndReached={clusterSearch.loadMore}
          keyExtractor={(el) => el.id}
          renderItem={(el, w) => (
            <MasonryTile element={el} width={w} onPress={searchElementViewer.openTile} onLongPress={(tile) => moveLongPress.onLongPressElement(tile.id)} />
          )}
          onClose={() => setSearchOpen(false)}
          onBack={() => {
            setSearchOpen(false);
            navigation.goBack();
          }}
        />
      ) : null}
      <ShareClusterSheet
        visible={shareOpen}
        link={clusterLink}
        // 本版：分享卡片是公开的，只用不付费的元素（买过的、自己的付费元素也不行）；权限还没取到的不用
        elements={shareableElements}
        clusterName={cluster?.name ?? ''}
        ownerUsername={cluster?.ownerUsername ?? ''}
        ownerAvatar={cluster?.ownerAvatar ?? null}
        onClose={() => setShareOpen(false)}
      />
      <CreateFlow
        visible={createOpen}
        target={{ type: 'cluster', clusterId }}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          reload().catch(() => {});
        }}
        // 当前就在合集页，navigate 只会原地换参数、返回直接退出（RN7 语义），新建的子合集要 push 一层
        onCollectionCreated={(id) => navigation.push('UserClusterRoot', { clusterId: id })}
      />
      <MoveToClusterSheet visible={moveSheetOpen} collections={otherCollections} onSelect={moveSelected} onClose={() => setMoveSheetOpen(false)} />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  pages: { flex: 1, overflow: 'hidden' },
  // 整理态时普通网格还挂着（不重载图片、保留位置），只是看不见、不接触摸
  pagesHidden: { opacity: 0 },
  organizeLayer: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.surfacePage },
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  // 悬浮页头：透明底，网格从底下滚过（2026-11-29 用户要求，同主页 / 详情页）
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 110,
  },
  // 参考版列表从按钮底边开始（截图 43：按钮 168~273px，标题 315 = 273 + 16dp），
  // 所以页头栏只到按钮底：上留 (HEADER_CONTENT_HEIGHT - 40) / 2（48 时是 4），再加 40 的按钮，不留下半截
  headerBar: {
    height: (HEADER_CONTENT_HEIGHT + HEADER_CONTROL_SIZE) / 2,
    paddingTop: (HEADER_CONTENT_HEIGHT - HEADER_CONTROL_SIZE) / 2,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  itemWrap: {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingBottom: DEFAULT_GRID_GAP,
  },
}));
