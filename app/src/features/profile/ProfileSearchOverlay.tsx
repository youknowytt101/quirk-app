/**
 * 主页内搜索（m3319 ProfileSearchHeader 的搜索态 + m2256 SearchBar + m3323 ProfileSearchOverlay）。
 *
 * 页头（盖在主页顶栏上）：左右 16、高 HEADER_CONTENT_HEIGHT（参考版 64）；搜索框（m2256 SearchBar + m2179 SearchInput）参考版高 52，本版按用户要求改 40、
 * colors.surfaceCard、全圆角，左边是用户胶囊（SearchPill，badgeContainer paddingLeft 7），
 * 后面是输入框（regularPlus，enterKeyHint search）；右边「Cancel」（regularPlus primary）关闭搜索。
 *
 * 浮层（m2642 SearchOverlay，paddingTop xs）：
 * - 没输入时：居中两行 "Explore @x's taste" / "Search across their collections and elements"
 *   （contextualEmptyContainer：左右 xl、gap xs；标题 headingMedium primary，提示 large tertiary）
 * - 回车提交后（KI-45；之前误做成 300ms 防抖即搜）：列表头里先是 Collections 段（resultSection 上下 xl；sectionTitle regular
 *   secondary、marginLeft xs；行 minHeight 40、gap sm；40 的封面圆角 12、标题 regularPlus、
 *   副标题 caption tertiary），再是 Elements 标题（paddingTop 有合集时 md 否则 xl、paddingBottom xs），
 *   下面 3 列瀑布流（gap DEFAULT_GRID_GAP（参考版 12，现 2））；什么都没搜到显示「No results found」
 * - 点合集进合集页，点元素进 ElementsViewer
 *
 * KI-45（参考版 @spaces 实测 + m3315 / m3319 / m3323 / m3292）：输入时不搜（m3323 isDebouncing false，
 * 只有 hasActiveSearchQuery 才出结果），按回车提交后才进结果态；提交后输入框失焦，m3319 searchFocus 'blurred'：
 * 页头仍是同一个 SearchBar（m3319 把 m2256 的 isActive 绑到 searchFocus === 'focused'）：左边出透明返回钮、右边出筛选钮，
 * 关键词留在输入框里（主色），Cancel 槽 150ms ease-in-out 收起；点输入框回编辑态（onFocus），返回直接关搜索回主页。
 * 参考版 m3321 useMorphingSearchAction 只用于主页顶栏 idle 态的搜索钮（滚动越过标签栏时展开），见 ProfileTopBar。
 * 筛选（m3292）：元素类型 / 排序，见 ProfileSearchFilterSheet；只作用于元素结果。
 */
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { HeaderBackButton } from '../../components/HeaderIconButton';
import { SearchInput } from '../../components/SearchInput';
import { CustomPressable } from '../../components/CustomPressable';
import { SearchBarCancelSlot } from '../../components/SearchBarCancelSlot';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import type { FeedElement, ImageSource, ProfileCollection } from '@quirk/data';
import type { ElementViewerSource } from '@quirk/data/models/element';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { useViewerId } from '@quirk/data/state/session';
import { useProfileSearchClusters, useProfileSearchElements } from '@quirk/data/queries/profileSearchQueries';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { MasonryBlurHashOverlay } from '../../components/MasonryBlurHashOverlay';
import { DEFAULT_GRID_GAP, HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, getBarReservedSpace } from '../../theme/barConstants';
import { SearchOverlay } from '../shared/SearchOverlay';
import { DEFAULT_PROFILE_SEARCH_FILTERS, type ProfileSearchFilters } from '@quirk/data/models/profile';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { ProfileSearchFilterButton, ProfileSearchFilterSheet, isDefaultProfileSearchFilters } from './ProfileSearchFilterSheet';
import { gridThumbnailSource } from '@quirk/core/imageUrl';

const COLUMNS = 3;

type Results = { collections: ProfileCollection[]; elements: FeedElement[] };

export function ProfileSearchOverlay({
  userId,
  username,
  avatar,
  onClose,
  onCollectionPress,
  elementViewerSource,
  onOpenViewer,
}: {
  userId: string | null;
  username: string;
  avatar: ImageSource | null;
  onClose: () => void;
  onCollectionPress: (collection: ProfileCollection) => void;
  /** m3323 useOpenElementViewer 的 source 与 onNavigate */
  elementViewerSource: ElementViewerSource;
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  // 长按保存（m3323 onItemLongPress → m2643 useElementMoveLongPress，6j-2）
  const moveLongPress = useElementMoveLongPress();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (COLUMNS + 1)) / COLUMNS;

  const [query, setQuery] = useState('');
  /** 已提交的搜索词（回车才设，KI-45）；空 = 没有进行中的搜索 */
  const [term, setTerm] = useState('');
  /** m3319 searchFocus：编辑中 / 提交后失焦 */
  const [editing, setEditing] = useState(true);
  const [filters, setFilters] = useState<ProfileSearchFilters>(DEFAULT_PROFILE_SEARCH_FILTERS);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  // S4：结果经 urql——合集 m3324 useProfileSearchClusters（3 个）、元素 m2648 useProfileSearchElements（分页 40，带筛选）。userId 为 null 是自己的主页
  const viewerId = useViewerId();
  const ownerId = userId ?? viewerId ?? null;
  const clustersSearch = useProfileSearchClusters({ userId: ownerId, searchTerm: term });
  const elementsSearch = useProfileSearchElements({ userId: ownerId, searchTerm: term, elementType: filters.elementType, sortBy: filters.sortBy });
  // 两份第一页都回来（或出错）前不出结果（同之前：搜索中只有空白浮层）
  const clustersSettled = clustersSearch.hasResolvedFirstPage || clustersSearch.error != null;
  const elementsSettled = elementsSearch.hasResolvedFirstPage || elementsSearch.error != null;
  // m3323：已有元素又在重新加载（换筛选 / 排序）时网格照旧，上面盖 m2641 blurhash 遮罩（3 列、background 'opaque'；条件写法待确认，同 m2640）
  const showBlurHashOverlay = term.length > 0 && elementsSearch.loading && !elementsSearch.isFetchingMore && elementsSearch.elements.length > 0;
  const results: Results | null =
    term.length > 0 && clustersSettled && elementsSettled && ((!clustersSearch.isLoadingInitial && !elementsSearch.isLoadingInitial) || showBlurHashOverlay)
      ? { collections: clustersSearch.collections, elements: elementsSearch.elements }
      : null;
  // m3323 → m2645 useOpenElementViewer（S6 / F12）
  const { openTile } = useOpenElementViewer({
    elements: elementsSearch.elements,
    source: elementViewerSource,
    onNavigate: onOpenViewer,
  });

  const changeQuery = (text: string) => {
    setQuery(text);
    // 清空输入框 = 结束这次搜索，回到上下文空态
    if (text.trim().length === 0) setTerm('');
  };
  const submit = () => {
    const next = query.trim();
    if (next.length === 0) return;
    setTerm(next);
    setEditing(false);
    inputRef.current?.blur();
    Keyboard.dismiss();
  };

  const hasQuery = term.length > 0;
  /** m3319 searchFocus 'blurred'：提交后失焦 */
  const blurred = !editing && hasQuery;

  // m2256 cancelSlot / cancelButtonContent / cancelMeasureContainer：见 components/SearchBarCancelSlot（isActive = !blurred）
  const nothingFound = results != null && results.collections.length === 0 && results.elements.length === 0;

  const listHeader =
    results != null ? (
      <View>
        {results.collections.length > 0 ? (
          <View style={styles.resultSection}>
            <Text style={styles.sectionTitle}>{t('common.clusters')}</Text>
            <View style={styles.collectionRows}>
              {results.collections.map((collection) => (
                <CustomPressable
                  key={collection.id}
                  accessibilityRole="button"
                  accessibilityLabel={collection.name}
                  style={styles.collectionRow}
                  onPress={() => onCollectionPress(collection)}
                >
                  <View style={styles.collectionImageWrap}>
                    {collection.cover != null ? (
                      <Image source={gridThumbnailSource(collection.cover)} style={styles.collectionImage} contentFit="cover" />
                    ) : null}
                  </View>
                  <View style={styles.collectionTextWrap}>
                    <Text numberOfLines={1} style={styles.collectionTitle}>
                      {collection.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.collectionMeta}>
                      {t('cluster.elementCount', { count: collection.elementCount })}
                    </Text>
                  </View>
                </CustomPressable>
              ))}
            </View>
          </View>
        ) : null}
        {results.elements.length > 0 ? (
          <View
            style={{
              paddingTop: results.collections.length > 0 ? theme.spacing.md : theme.spacing.xl,
              paddingBottom: theme.spacing.xs,
            }}
          >
            <Text style={styles.sectionTitle}>{t('common.elements')}</Text>
          </View>
        ) : null}
      </View>
    ) : null;

  const gridContentStyle = {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingBottom: theme.spacing.xl + getBarReservedSpace(insets.bottom),
  };
  return (
    <>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        {/*
          m3319：focused / blurred 用的是同一个 m2256 SearchBar（isActive = searchFocus === 'focused'），
          blurred 时左边 showBack、右边 showFilters（两者都是透明 IconButton，原 variant 'transparent'），
          Cancel 槽按 isActive 做 150ms ease-in-out 过渡（m2256 cancelSlot / cancelButtonContent）
        */}
        <View style={[styles.headerRow, blurred ? styles.navRow : null]}>
          {blurred ? <HeaderBackButton onPress={onClose} /> : null}
          <SearchInput
            inputRef={inputRef}
            value={query}
            onChangeText={changeQuery}
            scope={{ avatar, name: username }}
            autoFocus
            onFocus={() => setEditing(true)}
            onSubmitEditing={submit}
            style={styles.searchBar}
          />
          <SearchBarCancelSlot active={!blurred} label={t('common.cancel')} onPress={onClose} />
          {blurred ? <ProfileSearchFilterButton active={!isDefaultProfileSearchFilters(filters)} onPress={() => setFilterSheetOpen(true)} /> : null}
        </View>
      </View>

      <SearchOverlay visible containerStyle={styles.searchOverlay}>
        {!hasQuery ? (
          <EmptyState title={t('profile.searchContextualEmptyTitle', { profile: `@${username}` })} description={t('profile.searchContextualEmptyHint')} />
        ) : nothingFound ? (
          <EmptyState title={t('profile.searchElementsEmptyTitle')} description={t('profile.searchElementsEmptyHint')} />
        ) : results == null ? null : (
          <ReanimatedFlashList
            onEndReached={elementsSearch.loadMore}
            // m3323 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
            {...masonryListProps}
            data={results.elements}
            masonry
            numColumns={COLUMNS}
            keyExtractor={(item: FeedElement) => item.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={<View style={styles.listHeaderInset}>{listHeader}</View>}
            renderItem={({ item }: { item: FeedElement }) => (
              <View style={styles.itemWrap}>
                <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={(el) => moveLongPress.onLongPressElement(el.id)} />
              </View>
            )}
            contentContainerStyle={gridContentStyle}
          />
        )}
        {results != null && showBlurHashOverlay ? (
          <MasonryBlurHashOverlay
            elements={results.elements}
            numColumns={COLUMNS}
            columnWidth={columnWidth}
            contentContainerStyle={gridContentStyle}
            itemWrapStyle={styles.itemWrap}
            ListHeaderComponent={<View style={styles.listHeaderInset}>{listHeader}</View>}
            background="opaque"
          />
        ) : null}
      </SearchOverlay>
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
      <ProfileSearchFilterSheet visible={filterSheetOpen} filters={filters} onApply={setFilters} onClose={() => setFilterSheetOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 120,
    backgroundColor: theme.colors.surfacePage,
  },
  headerRow: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // blurred：返回 / 搜索框 / 筛选之间 xxs（量自设计参考：返回右缘 56 → 搜索框 61，搜索框右缘 351 → 筛选 355）
  navRow: {
    gap: theme.spacing.xxs,
  },
  searchBar: { flex: 1 },
  searchOverlay: {
    paddingTop: theme.spacing.xs,
  },
  listHeaderInset: {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
  },
  resultSection: {
    paddingVertical: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
  sectionTitle: {
    ...theme.typography.subtext1,
    color: theme.colors.textSecondary,
    marginLeft: theme.spacing.xs,
  },
  collectionRows: {
    gap: theme.spacing.sm,
  },
  collectionRow: {
    minHeight: theme.size.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  collectionImageWrap: {
    width: theme.size.lg,
    height: theme.size.lg,
    borderRadius: theme.borderRadius.sm,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionImage: {
    width: '100%',
    height: '100%',
  },
  collectionTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacing.xxxs,
  },
  collectionTitle: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
  },
  collectionMeta: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
  },
  itemWrap: {
    paddingHorizontal: DEFAULT_GRID_GAP / 2,
    paddingVertical: DEFAULT_GRID_GAP / 2,
  },
}));
