/**
 * 主页两个标签页的列表：
 * - Collections（m3296 ProfileClusterGrid + m3227 ProfileClusterCard + m3228 CollectionCard + m3299 ProfileCreateCollectionCard）：
 *   两列，格子间距 DEFAULT_GRID_GAP（参考版 12，现 2）；卡片图片区正方形、radius borderRadius.element（和元素格一致，2026-11-24 用户要求；参考版 24）、底色 elevated；文字区 paddingTop 8，
 *   标题 regularPlus primary，副标题 12/14 tertiary（置顶合集前面有 PinIcon 16）；
 *   自己的主页最后一格是 "New collection"（PlusIcon 28 tertiary，hairline 描边）
 * - Profile（m3305 ProfileElementGrid / m3306 ProfileElementGridList）：三列瀑布流，间距 DEFAULT_GRID_GAP（参考版 12，现 2）；
 *   没有元素时显示m3112 EmptyStateCopy（在头部以下、底部栏以上的区域里垂直居中）；
 *   自己主页的空状态是 m3307 ProfileElementEmptyState（骨架网格 + 渐变 + Explore 参考版按钮，6a 补上）。
 *   2026-11-23：自己主页「作品」栏空的时候也用同一套版式（本版的作品栏参考版没有），按钮「上传作品」打开和头部「添加」同一个创建流程
 * 两个列表顶部都让出浮在上面的主页头部（headerHeight），滚动交给父组件同步头部收起。
 */
import { useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { CustomPressable } from '../../components/CustomPressable';
import { PinIcon, PlusIcon } from '../../components/icons/SvgIcons';
import { useScrollRoom, type ProfileListProps } from './profileList';
import { MVCP_DISABLED, ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import type { FeedElement, ProfileCollection } from '@quirk/data';
import type { ReorderMove } from '@quirk/data/repositories/ClusterRepository';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { OrganizeGrid } from '../cluster/OrganizeGrid';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { ProfileCollectionAnimatedMosaic } from './ProfileCollectionAnimatedMosaic';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { DEFAULT_GRID_GAP, getBarReservedSpace } from '../../theme/barConstants';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { useImagePrefetch } from '../shared/useImagePrefetch';
import { prefetchDisk, uriOfImageSource } from '../../utils/imagePrefetch';
import { useClusterStore } from '@quirk/data/state/clusterStore';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { INTERACTION_SOURCE, type InteractionContext } from '@quirk/data/models/interactions';
import { useViewerId } from '@quirk/data/state/session';
import { UploadFeedStateTile } from '../upload/UploadFeedStateCard';
import { isUploadPlaceholderItem, useUploadGrid } from '../upload/uploadFeed';

const HALF_GAP = DEFAULT_GRID_GAP / 2;
const COLLECTION_COLUMNS = 2;
/** 收藏页三列；帖子页按样式两列或三列（columns，2026-12-22） */
const DEFAULT_ELEMENT_COLUMNS = 3;

type CollectionRow = { type: 'collection'; collection: ProfileCollection } | { type: 'create' };

export function ProfileCollectionGrid({
  listRef,
  headerHeight,
  bottomInset,
  scrollHandler,
  onEndReached,
  minScrollDistance = 0,
  collections,
  isMyProfile,
  onCollectionPress,
  onCollectionLongPress,
  onCreatePress,
  loaded = false,
}: ProfileListProps & {
  collections: ProfileCollection[];
  isMyProfile: boolean;
  /** 第一页回来了（m3296：此后列表为空才出空态） */
  loaded?: boolean;
  onCollectionPress: (collection: ProfileCollection) => void;
  /** m3227 handleLongPress：只有自己的主页传（setSelectedCluster 后开 CLUSTER_MENU，ProfileClusterMenuSheet） */
  onCollectionLongPress?: (collection: ProfileCollection) => void;
  onCreatePress: () => void;
}) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const cardWidth = (width - DEFAULT_GRID_GAP * (COLLECTION_COLUMNS + 1)) / COLLECTION_COLUMNS;
  // m3296：加载完且没有合集 → m3300 ProfileEmptyStateOverlay 里放空态（自己的 m3297，别人的 EmptyState emptyClusters*），不再有 New collection 格
  const showEmptyState = loaded && collections.length === 0;
  const emptyHeight = height - headerHeight - getBarReservedSpace(bottomInset) - HALF_GAP;
  const scrollRoom = useScrollRoom(height, minScrollDistance, getBarReservedSpace(bottomInset) + HALF_GAP);
  // m3296：合集封面前 6 张落盘预取（F11）
  useImagePrefetch(collections, {
    enabled: collections.length > 0,
    getUri: (c: ProfileCollection) => uriOfImageSource(gridThumbnailSource(c.cover)),
    prefetch: prefetchDisk,
  });
  const rows: CollectionRow[] = [
    ...collections.map((collection) => ({ type: 'collection' as const, collection })),
    ...(isMyProfile && !showEmptyState ? [{ type: 'create' as const }] : []),
  ];

  return (
    <ReanimatedFlashList
      onEndReached={onEndReached}
      // FlashList v2 默认开 maintainVisibleContentPosition：头部从骨架换成真实资料变高时，顶部留白变大，它会把滚动量加上差值，
      // 主页头部（translateY = -滚动量）跟着上移、被顶栏盖住（2026-11-24 用户反馈进别人主页时被遮挡），所以关掉
      maintainVisibleContentPosition={MVCP_DISABLED}
      ref={listRef as never}
      // 安卓滑到顶时列表自带的回弹会只把这一块拉长、头部不动：关掉，往下拉只由整页下拉刷新接（2026-12-23 用户要求）
      overScrollMode="never"
      data={rows}
      numColumns={COLLECTION_COLUMNS}
      keyExtractor={(row) => (row.type === 'create' ? 'create' : row.collection.id)}
      renderItem={({ item }) => (
        <View style={styles.itemWrap}>
          {item.type === 'create' ? (
            <CreateCollectionCard width={cardWidth} onPress={onCreatePress} />
          ) : (
            <CollectionCard
              width={cardWidth}
              collection={item.collection}
              onPress={() => {
                // m3296 → m3256：点进合集前把列表条目存成 selectedCluster（本版只存置顶状态，见 state/clusterStore）
                useClusterStore.getState().setSelectedCluster({ id: item.collection.id, isPinnedToUserProfile: item.collection.isPinned });
                onCollectionPress(item.collection);
              }}
              onLongPress={
                onCollectionLongPress
                  ? () => {
                      useClusterStore.getState().setSelectedCluster({ id: item.collection.id, isPinnedToUserProfile: item.collection.isPinned });
                      onCollectionLongPress(item.collection);
                    }
                  : undefined
              }
            />
          )}
        </View>
      )}
      ListEmptyComponent={
        !showEmptyState ? null : isMyProfile ? (
          <View style={{ minHeight: emptyHeight }}>
            <ProfileCollectionEmptyState onPress={onCreatePress} />
          </View>
        ) : (
          <EmptyState inline style={{ minHeight: emptyHeight }} title={t('profile.emptyClustersTitle')} description={t('profile.emptyClustersHint')} />
        )
      }
      onScroll={scrollHandler}
      onContentSizeChange={scrollRoom.onContentSizeChange}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: HALF_GAP,
        paddingTop: headerHeight + HALF_GAP,
        paddingBottom: scrollRoom.paddingBottom,
      }}
    />
  );
}

/** m3228 CollectionCard + m3227 ProfileClusterCard */
export function CollectionCard({
  width,
  collection,
  onPress,
  onLongPress,
}: {
  width: number;
  collection: ProfileCollection;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <CustomPressable haptics={false} accessibilityRole="button" accessibilityLabel={collection.name} onPress={onPress} onLongPress={onLongPress}>
      <View style={[styles.imageWrap, { width, height: width }]}>
        {collection.cover ? <Image source={gridThumbnailSource(collection.cover)} style={styles.image} contentFit="cover" transition={0} /> : null}
      </View>
      <View style={styles.textWrap}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {collection.name}
          </Text>
        </View>
        <View style={styles.metaWrap}>
          {collection.isPinned ? <PinIcon size={16} color={theme.colors.textTertiary} /> : null}
          <Text style={styles.meta} numberOfLines={1}>
            {t('cluster.elementCount', { count: collection.elementCount })}
          </Text>
        </View>
      </View>
    </CustomPressable>
  );
}

/** m3299 ProfileCreateCollectionCard */
function CreateCollectionCard({ width, onPress }: { width: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <CustomPressable haptics={false} accessibilityRole="button" accessibilityLabel={t('cluster.newCluster')} onPress={onPress}>
      <View style={[styles.imageWrap, styles.createImage, { width, height: width }]}>
        <PlusIcon size={28} color={theme.colors.textTertiary} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title} numberOfLines={1}>
          {t('cluster.newCluster')}
        </Text>
        <View style={styles.metaWrap}>
          <Text style={styles.meta} numberOfLines={1}>
            {t('cluster.newCollectionSubtitle')}
          </Text>
        </View>
      </View>
    </CustomPressable>
  );
}

export function ProfileElementGrid({
  listRef,
  headerHeight,
  bottomInset,
  scrollHandler,
  onEndReached,
  minScrollDistance = 0,
  elements,
  loaded,
  isMyProfile,
  onElementPress,
  selection,
  kind,
  onAddWork,
  interaction,
  listHeader,
  columns = DEFAULT_ELEMENT_COLUMNS,
}: ProfileListProps & {
  columns?: number;
  /** 网格上方的内容（2026-12-20 起：帖子栏顶部作者上架的游戏和工具 ProfileGamesRow）；多选网格不带它 */
  listHeader?: ReactElement | null;
  /** 推荐 V2 埋点（本版 2026-11-25）：页面来源 / 上下文（主页用户 id），enabled = 这一栏正在显示；不传不记曝光 */
  interaction?: InteractionContext & { enabled: boolean };
  elements: FeedElement[];
  loaded: boolean;
  isMyProfile: boolean;
  /** 主页三栏（2026-11-22）：works = 作品、saved = 收藏，只影响空状态；不传 = 参考版主页元素 */
  kind?: 'works' | 'saved';
  /** 自己主页作品栏空状态的「上传作品」按钮（和头部「添加」同一个创建流程）；不传就不显示按钮 */
  onAddWork?: () => void;
  /** list：元素页轮播用的来源列表（KI-55） */
  onElementPress: (element: FeedElement, list?: FeedElement[]) => void;
  /**
   * 主页元素多选（m3314 useProfileElementSelectionController，isSelectionModeEnabled = isMyProfile）。
   * 不传 = 别人的主页（没有多选，长按存入合集）
   */
  selection?: {
    active: boolean;
    selectedIds: Set<string>;
    /** 原 handleSelectionLongPress（t2）：选中集设成只有它并打开多选 */
    onStart: (element: FeedElement) => void;
    /** 原 handleSelectionPress（t1）：多选中点按切换 */
    onToggle: (id: string) => void;
    /** m3258 onReorder：拖动排序后的完整新顺序 + 被拖的那个挪到谁后面（只提交这一个） */
    onReorder: (orderedIds: string[], move: ReorderMove) => void;
    /** 主页头部折叠跟的滚动量（元素页 scrollY0）；多选网格滚动时同步它 */
    scrollY: SharedValue<number>;
  };
}) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (columns + 1)) / columns;
  const emptyHeight = height - headerHeight - getBarReservedSpace(bottomInset) - HALF_GAP;
  const scrollRoom = useScrollRoom(height, minScrollDistance, getBarReservedSpace(bottomInset) + HALF_GAP);
  // 上传状态占位格（m3306 / m3308）：自己主页的作品网格第一格
  const viewerId = useViewerId();
  const uploadScope = useMemo(
    () => (isMyProfile && kind !== 'saved' && viewerId ? { userId: viewerId, clusterId: null } : null),
    [isMyProfile, kind, viewerId],
  );
  const { items: gridItems, tileProps: uploadTileProps } = useUploadGrid(uploadScope, elements);

  // 长按（m3305 t34）：先问 m3314 handleSelectionLongPress——自己的主页（isSelectionModeEnabled）进多选，
  // 别人的主页才走 m2643 useElementMoveLongPress 存入合集（6j-2 起；profile-elements 批更正：自己主页不是存入）
  const moveLongPress = useElementMoveLongPress({ attribution: interaction });
  const impressionPairs = useImpressionTracking({
    enabled: interaction?.enabled ?? false,
    userInteractionSource: interaction?.source ?? INTERACTION_SOURCE.Unspecified,
    contextId: interaction?.contextId,
  });
  const onTileLongPress = (el: FeedElement) => {
    if (selection) selection.onStart(el);
    // 折叠成一格的组（mediaCount > 1）整组收
    else moveLongPress.onLongPressElement(el.id, el.mediaCount > 1 ? { includeGroup: true } : undefined);
  };

  // 多选态（m3305 isReorderModeActive）：可拖动排序的网格（复用合集整理态 OrganizeGrid，3 列；
  // 参考版多选格子是 m3267，这里用 m2635 样式近似：选中 ✓ + 描边、未选中白色把手，KI-40）。
  // 点按切换选中，长按拖动排序（m3258），拖到边缘自动滚。
  // 2026-11-26 用户反馈「长按后重新加载、底部长按跳到顶部」：普通网格不再卸载（卸了再挂图片全重载、回来停在顶部），
  // 多选网格盖在上面、从当前滚动位置开始；退出多选时普通网格滚到多选网格停的位置
  const selecting = selection?.active === true;
  const selectionScrollY = selection?.scrollY;
  const wasSelectingRef = useRef(false);
  useEffect(() => {
    if (wasSelectingRef.current && !selecting && selectionScrollY) {
      (listRef as { current?: { scrollToOffset: (p: { offset: number; animated?: boolean }) => void } | null } | undefined)?.current?.scrollToOffset({
        offset: selectionScrollY.get(),
        animated: false,
      });
    }
    wasSelectingRef.current = selecting;
  }, [listRef, selecting, selectionScrollY]);

  return (
    <>
      <View style={[styles.listLayer, selecting && styles.listLayerHidden]} pointerEvents={selecting ? 'none' : 'auto'}>
        <ReanimatedFlashList
          onEndReached={onEndReached}
          // m3306 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
          {...masonryListProps}
          // FlashList v2 默认开 maintainVisibleContentPosition：头部从骨架换成真实资料变高时，顶部留白变大，它会把滚动量加上差值，
          // 主页头部（translateY = -滚动量）跟着上移、被顶栏盖住（2026-11-24 用户反馈进别人主页时被遮挡），所以关掉
          maintainVisibleContentPosition={MVCP_DISABLED}
          ref={listRef as never}
          overScrollMode="never"
          data={gridItems}
          viewabilityConfigCallbackPairs={impressionPairs}
          masonry
          numColumns={columns}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => (
            <View style={styles.itemWrap}>
              {isUploadPlaceholderItem(item) ? (
                <UploadFeedStateTile itemWidth={columnWidth} {...uploadTileProps} />
              ) : (
                <MasonryTile element={item} width={columnWidth} onPress={(el) => onElementPress(el, elements)} onLongPress={onTileLongPress} />
              )}
            </View>
          )}
          ListEmptyComponent={
            loaded && kind === 'works' ? (
              <ProfilePostsEmpty isMyProfile={isMyProfile} minHeight={emptyHeight} onAddWork={onAddWork} />
            ) : loaded && kind === 'saved' && !isMyProfile ? (
              <EmptyState inline style={{ minHeight: emptyHeight }} title={t('profile.emptySavedTitle')} description={t('profile.emptySavedHint')} />
            ) : loaded && isMyProfile ? (
              // m3306：自己的主页用 m3307 ProfileElementEmptyState，别人的用 EmptyState（文案 + 提示）
              <View style={{ minHeight: emptyHeight }}>
                <ProfileElementEmptyState />
              </View>
            ) : loaded ? (
              <EmptyState
                inline
                style={{ minHeight: emptyHeight }}
                title={isMyProfile ? t('profile.emptyOwnElementsTitle') : t('profile.emptyElementsTitle')}
                description={isMyProfile ? t('profile.emptyOwnElementsHint') : t('profile.emptyElementsHint')}
              />
            ) : null
          }
          onScroll={scrollHandler}
          onContentSizeChange={scrollRoom.onContentSizeChange}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: HALF_GAP,
            paddingTop: headerHeight + HALF_GAP,
            paddingBottom: scrollRoom.paddingBottom,
          }}
        />
      </View>
      {selecting && selection ? (
        <View style={styles.selectionLayer}>
          <OrganizeGrid
            elements={elements}
            columns={columns}
            columnWidth={columnWidth}
            gap={DEFAULT_GRID_GAP}
            selectedIds={selection.selectedIds}
            header={<View style={{ height: headerHeight + DEFAULT_GRID_GAP }} />}
            contentPaddingBottom={scrollRoom.paddingBottom}
            onToggle={selection.onToggle}
            onReorder={selection.onReorder}
            scrollY={selection.scrollY}
            initialScrollY={selection.scrollY.get()}
          />
        </View>
      ) : null}
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </>
  );
}

/** 「帖子」标签页的空状态（三种样式共用）：自己的带「去发布」按钮，别人的只有文案 */
export function ProfilePostsEmpty({ isMyProfile, minHeight, onAddWork }: { isMyProfile: boolean; minHeight: number; onAddWork?: () => void }) {
  const { t } = useTranslation();
  return isMyProfile ? (
    <View style={{ minHeight }}>
      <ProfileElementEmptyState
        title={t('profile.emptyOwnWorksTitle')}
        hint={t('profile.emptyOwnWorksHint')}
        action={onAddWork ? { text: t('profile.emptyOwnWorksAction'), onPress: onAddWork } : undefined}
      />
    </View>
  ) : (
    <EmptyState inline style={{ minHeight }} title={t('profile.emptyWorksTitle')} description={t('profile.emptyWorksHint')} />
  );
}

/**
 * 自己主页没有合集时的空态（m3297 ProfileCollectionEmptyState）：
 * container { flex 1, 宽 100%, padding md } > card { flex 1, 居中, hairline surfaceBorder, radius md, lightElevation,
 * paddingHorizontal lg, paddingVertical xxxl } > m3298 ProfileEmptyStateContent（content 上移 xs）：
 * visual = m3057 动态马赛克（marginBottom lg）、标题 cluster.createFirstCluster、提示 profile.emptyOwnClustersHint、
 * 按钮 profile.emptyOwnClustersAction（打点 collectionCreateCtaPressed 后 onPress 新建合集，本版没有打点）
 */
function ProfileCollectionEmptyState({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.collectionEmptyContainer}>
      <View style={styles.collectionEmptyCard}>
        <EmptyState
          inline
          icon={<ProfileCollectionAnimatedMosaic />}
          title={t('cluster.createFirstCluster')}
          description={t('profile.emptyOwnClustersHint')}
          action={{ text: t('profile.emptyOwnClustersAction'), onPress, variant: 'secondary' }}
        />
      </View>
    </View>
  );
}

/**
 * m3307 骨架三列的格子高度（照抄参考版常量）。
 */
const EMPTY_SKELETON_COLUMNS: { id: string; tiles: number[] }[] = [
  { id: 'left', tiles: [128, 112, 140, 118, 132, 104, 124, 136, 110, 130] },
  { id: 'middle', tiles: [116, 138, 108, 126, 140, 120, 134, 106, 128, 114] },
  { id: 'right', tiles: [140, 122, 130, 102, 136, 112, 124, 140, 118, 132] },
];

/** m3307 withOpacity(colors.surfacePage, 0.6)：0.6 × 255 = 153 = 0x99 */
const EMPTY_GRADIENT_TOP_ALPHA = '99';

/**
 * 自己主页没有元素时的空状态（m3307 ProfileElementEmptyState）：
 * 底层是不可点的三列骨架（elevated 色块，间距 spacing.xs），上面盖一层从 60% 透明背景色到实色的竖向渐变，
 * 最上层是 m3298 ProfileEmptyStateContent：标题 headingMedium、提示 regular tertiary（marginTop xs）、
 * 按钮 secondary / regular / fitContent、底色 sheetElevated（marginTop lg、paddingHorizontal lg），内容宽度上限 360。
 * 按钮：参考版先打点 elementsExploreCtaPressed，再 navigate(Routes.EXPLORE, { screen: Routes.EXPLORE_ROOT })；本版没有打点。
 * 不传参数 = 参考版收藏空状态；作品栏传自己的文案和按钮（action 不传就只有文案）。
 */
function ProfileElementEmptyState({
  title,
  hint,
  action,
}: {
  title?: string;
  hint?: string;
  action?: { text: string; onPress: () => void };
} = {}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const navigation = useNavigation<{ navigate: (route: string, params?: object) => void }>();
  const background = theme.colors.surfacePage;
  return (
    <View style={styles.ownEmptyContainer}>
      <View pointerEvents="none" style={styles.ownEmptySkeletonGrid}>
        {EMPTY_SKELETON_COLUMNS.map((column) => (
          <View key={column.id} style={styles.ownEmptySkeletonColumn}>
            {column.tiles.map((height, i) => (
              <View key={`${column.id}-${i + 1}`} style={[styles.ownEmptySkeletonTile, { height }]} />
            ))}
          </View>
        ))}
      </View>
      <LinearGradient pointerEvents="none" colors={[`${background}${EMPTY_GRADIENT_TOP_ALPHA}`, background]} style={StyleSheet.absoluteFill} />
      <EmptyState
        inline
        title={title ?? t('profile.emptyOwnElementsTitle')}
        description={hint ?? t('profile.emptyOwnElementsHint')}
        action={
          title == null || action
            ? {
                text: action?.text ?? t('profile.emptyOwnElementsAction'),
                // 参考版跳 Explore 根页；2026-11-17 探索内容已合并进首页（地球页是占位页），改跳首页
                onPress: action?.onPress ?? (() => navigation.navigate('Home', { screen: 'HomeRoot' })),
                variant: 'secondary',
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  itemWrap: { padding: HALF_GAP },
  listLayer: { flex: 1 },
  // 多选时普通网格还挂着（不重载图片、保留位置），只是看不见、不接触摸
  listLayerHidden: { opacity: 0 },
  selectionLayer: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.surfacePage },
  // ---- m3307 / m3298 ----
  // flexGrow 而不是 flex 1（basis 0）：外层只给 minHeight，内容比它高时要按内容撑开（Pro 大卡头部高，剩下的不够放空态）
  ownEmptyContainer: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surfacePage,
    overflow: 'hidden',
  },
  ownEmptySkeletonGrid: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    paddingTop: theme.spacing.xs,
  },
  ownEmptySkeletonColumn: { flex: 1, gap: theme.spacing.xs },
  ownEmptySkeletonTile: { backgroundColor: theme.colors.surfaceCard },
  // ---- m3297 ----
  collectionEmptyContainer: { flexGrow: 1, width: '100%', padding: theme.spacing.md },
  collectionEmptyCard: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xxxl,
  },
  imageWrap: {
    borderRadius: theme.borderRadius.element,
    backgroundColor: theme.colors.surfaceCard,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%', borderRadius: theme.borderRadius.element },
  createImage: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  textWrap: { paddingTop: theme.spacing.xs },
  title: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary, flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  metaWrap: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  meta: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
