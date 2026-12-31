/**
 * 页内搜索浮层：合集内搜索（m3281 UserClusterSearchOverlay，设计参考）
 * 和品牌页搜索（m3356 VerifiedProfileSearchHeader，徽标是品牌头像 + 名字 + 认证）共用。
 * 页头：ScreenHeader（showBack）左边返回，中间搜索框（m2256 SearchBar：合集封面 + 名字胶囊、placeholder Search），
 * 右边 Cancel；样式沿用主页内搜索（ProfileSearchOverlay，同为 m2256 / m2179）。
 * 浮层：没输入时空白（设计参考就是空白）；有输入（300ms 防抖）后 2 列结果（合集：m2325 MasonryGrid 元素瀑布流；
 * 品牌：商品卡）。参考版搜索结果为空时没有专门文案，这里也留空。品牌页参考版搜索框右侧还有 Filters 钮，没做。
 * 返回键关掉浮层（不离开当前页）；左上返回钮离开当前页。
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderBackButton } from '../../components/HeaderIconButton';
import { SearchInput } from '../../components/SearchInput';
import { SearchBarCancelSlot } from '../../components/SearchBarCancelSlot';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import type { ImageSource } from '@quirk/data';
import { DEFAULT_GRID_GAP, HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, getBarReservedSpace } from '../../theme/barConstants';
import { SearchOverlay } from '../shared/SearchOverlay';
import { useMasonryListProps } from '../../components/masonryDefaults';

const COLUMNS = 2;
const SEARCH_DEBOUNCE_MS = 300;

export function ScopedSearchOverlay<T>({
  name,
  badgeImage,
  search,
  keyExtractor,
  renderItem,
  masonry = true,
  onClose,
  onBack,
  results: externalResults,
  onTermChange,
  onEndReached,
}: {
  /** 搜索框里徽标的名字（合集名 / 品牌名） */
  name: string;
  badgeImage: ImageSource | null;
  /** 一次性取结果（品牌商品搜索仍用）；给了 results / onTermChange 时不用 */
  search?: (term: string) => Promise<T[]>;
  /** 外部结果模式：结果由父组件的查询钩子给（null = 还没搜），搜索词变化经 onTermChange 通知（合集内搜索 m3282） */
  results?: T[] | null;
  onTermChange?: (term: string) => void;
  onEndReached?: () => void;
  keyExtractor: (item: T) => string;
  renderItem: (item: T, columnWidth: number) => ReactNode;
  masonry?: boolean;
  onClose: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const masonryListProps = useMasonryListProps();
  const columnWidth = (width - DEFAULT_GRID_GAP * (COLUMNS + 1)) / COLUMNS;
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [ownResults, setResults] = useState<T[] | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  useEffect(() => {
    const handle = setTimeout(() => setTerm(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [query]);

  const externalMode = onTermChange != null;
  const results = externalMode ? (term.length === 0 ? null : (externalResults ?? null)) : ownResults;
  useEffect(() => {
    if (externalMode) {
      onTermChange?.(term);
      return;
    }
    if (term.length === 0 || !search) {
      setResults(null);
      return;
    }
    let active = true;
    search(term)
      .then((items) => {
        if (active) setResults(items);
      })
      // 搜索失败按无结果处理（参考版浮层没有单独的错误态）
      .catch(() => {
        if (active) setResults([]);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  return (
    <>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <HeaderBackButton onPress={onBack} />
          <SearchInput
            value={query}
            onChangeText={setQuery}
            scope={{ avatar: badgeImage, name }}
            autoFocus
            onSubmitEditing={() => setTerm(query.trim())}
            style={styles.searchBar}
          />
          {/* m2256 cancelSlot：150ms 展开过渡（components/SearchBarCancelSlot） */}
          <SearchBarCancelSlot active label={t('common.cancel')} onPress={onClose} />
        </View>
      </View>
      <SearchOverlay visible containerStyle={styles.searchOverlay}>
        {results != null && results.length > 0 ? (
          <ReanimatedFlashList
            // m3281 / m2640 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
            {...(masonry ? masonryListProps : null)}
            data={results}
            masonry={masonry}
            numColumns={COLUMNS}
            keyExtractor={keyExtractor}
            keyboardShouldPersistTaps="handled"
            onEndReached={onEndReached}
            onEndReachedThreshold={1}
            renderItem={({ item }: { item: T }) => <View style={styles.itemWrap}>{renderItem(item, columnWidth)}</View>}
            contentContainerStyle={{
              paddingHorizontal: DEFAULT_GRID_GAP / 2,
              paddingBottom: theme.spacing.xl + getBarReservedSpace(insets.bottom),
            }}
          />
        ) : null}
      </SearchOverlay>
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
    gap: theme.spacing.xs,
  },
  searchBar: { flex: 1 },
  searchOverlay: { paddingTop: theme.spacing.xs },
  itemWrap: { paddingHorizontal: DEFAULT_GRID_GAP / 2, paddingVertical: DEFAULT_GRID_GAP / 2 },
}));
