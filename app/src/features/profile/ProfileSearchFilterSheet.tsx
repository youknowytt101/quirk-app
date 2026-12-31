/**
 * 主页内搜索的筛选（KI-45，m3292 ProfileSearchFilterSheet）。
 *
 * 筛选按钮（m3292 filterButton）：IconButton（transparent）+ FilterIcon，图标容器 24×24 居中；
 * 有非默认筛选时右上角绿点 filterIndicator { absolute、top −2、right −2、8×8、圆角 4、colorPalette.green }。
 *
 * 面板一个 Sheet 里切三个视图（view: main / elementType / sortBy）：
 * - main（m3203 MainFilterSheet）：container { padding lg、paddingTop 0 }；
 *   每行 filterRow { row、space-between、paddingVertical sm }：左 filterLabel（large primary：profile.elementType /
 *   profile.sortBy），右 filterValueContainer { row、gap xs }：当前值（large tertiary）+ ChevronRight 16 tertiary；
 *   底部 sheetContent { gap xs、paddingBottom md } 两个 flex 1 按钮：Reset（outline，profile.reset）/ Apply（primary，
 *   profile.apply），都包在 Sheet.Close 里（点完关面板）
 * - elementType（m3202）/ sortBy（m3204）：container { padding lg、paddingTop 0 }；optionList 圆角 lg；
 *   optionRow { row、space-between、paddingVertical lg }，文字 largePlus tertiary，选中 primary + CheckIcon 18；
 *   行间 hairline surfaceBorder 分隔。选中后回 main
 * 类型选项文案：all → profile.allElements，其余 searchFilters.elementType.*（m3206）；排序 searchFilters.profileSort.*。
 */
import { GlassMenuRow } from '../../components/GlassMenu';
import { GlassSheetPage, SheetTitle } from '../../components/GlassSheetPage';
import { SheetFrame } from '../../components/SheetMenu';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderIconButton } from '../../components/HeaderIconButton';
import { Button } from '../../components/Button';
import { ChevronRightIcon } from '../../components/icons/AppIcons';
import { CheckIcon, FilterIcon } from '../../components/icons/SvgIcons';
import { DEFAULT_PROFILE_SEARCH_FILTERS, type ProfileElementTypeFilter, type ProfileSearchFilters, type ProfileSortBy } from '@quirk/data/models/profile';

/** 参考版还有 products（商品元素）；本版 2026-11-18 随原商城去掉商品元素 */
const ELEMENT_TYPES: ProfileElementTypeFilter[] = ['all', 'images', 'videos', 'urls', 'notes'];
const SORTS: ProfileSortBy[] = ['relevance', 'newest', 'oldest', 'mostPopular'];

export function isDefaultProfileSearchFilters(filters: ProfileSearchFilters) {
  return filters.elementType === DEFAULT_PROFILE_SEARCH_FILTERS.elementType && filters.sortBy === DEFAULT_PROFILE_SEARCH_FILTERS.sortBy;
}

/** 页头右侧筛选按钮（m3292 filterButton + filterIndicator） */
export function ProfileSearchFilterButton({ active, onPress }: { active: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <HeaderIconButton
      accessibilityLabel={t('profile.sortBy')}
      onPress={onPress}
      Icon={
        <View style={styles.filterIconContainer}>
          <FilterIcon size={24} color={theme.colors.textPrimary} />
          {active ? <View style={styles.filterIndicator} /> : null}
        </View>
      }
    />
  );
}

type View_ = 'main' | 'elementType' | 'sortBy';

export function ProfileSearchFilterSheet({
  visible,
  filters,
  onApply,
  onClose,
}: {
  visible: boolean;
  filters: ProfileSearchFilters;
  onApply: (filters: ProfileSearchFilters) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [view, setView] = useState<View_>('main');
  const [draft, setDraft] = useState(filters);

  // 每次打开从当前生效的筛选开始（原 onWillPresent）
  useEffect(() => {
    if (visible) {
      setDraft(filters);
      setView('main');
    }
  }, [visible, filters]);

  const typeLabel = (key: ProfileElementTypeFilter) => (key === 'all' ? t('profile.allElements') : t(`searchFilters.elementType.${key}`));
  const sortLabel = (key: ProfileSortBy) => t(`searchFilters.profileSort.${key}`);

  const renderOptions = <K extends string>(title: string, keys: K[], selected: K, label: (k: K) => string, onSelect: (k: K) => void) => (
    <GlassSheetPage key={title} title={title} flush onBack={() => setView('main')}>
      {keys.map((key) => (
        <GlassMenuRow
          key={key}
          label={label(key)}
          selected={key === selected}
          trailing={key === selected ? <CheckIcon size={20} color={theme.colors.textPrimary} /> : null}
          onPress={() => onSelect(key)}
        />
      ))}
    </GlassSheetPage>
  );

  const renderRow = (label: string, value: string, target: View_) => (
    <GlassMenuRow
      label={label}
      onPress={() => setView(target)}
      trailing={
        <View style={styles.filterValueContainer}>
          <Text style={styles.filterValue}>{value}</Text>
          <ChevronRightIcon size={20} color={theme.colors.textTertiary} />
        </View>
      }
    />
  );

  return (
    <SheetFrame visible={visible} onClose={onClose}>
      {view === 'main' ? (
        <View>
          <SheetTitle title={t('profile.filterTitle')} />
          {renderRow(t('profile.elementType'), typeLabel(draft.elementType), 'elementType')}
          {renderRow(t('profile.sortBy'), sortLabel(draft.sortBy), 'sortBy')}
          <View style={styles.sheetContent}>
            <Button
              text={t('profile.reset')}
              variant="secondary"
              style={styles.sheetButton}
              onPress={() => {
                onApply(DEFAULT_PROFILE_SEARCH_FILTERS);
                onClose();
              }}
            />
            <Button
              text={t('profile.apply')}
              variant="primary"
              style={styles.sheetButton}
              onPress={() => {
                onApply(draft);
                onClose();
              }}
            />
          </View>
        </View>
      ) : view === 'elementType' ? (
        renderOptions(t('profile.elementType'), ELEMENT_TYPES, draft.elementType, typeLabel, (elementType) => {
          setDraft((d) => ({ ...d, elementType }));
          setView('main');
        })
      ) : (
        renderOptions(t('profile.sortBy'), SORTS, draft.sortBy, sortLabel, (sortBy) => {
          setDraft((d) => ({ ...d, sortBy }));
          setView('main');
        })
      )}
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  filterIconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterIndicator: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.success,
  },
  filterValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  filterValue: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
  },
  sheetContent: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    padding: theme.spacing.md,
  },
  sheetButton: {
    flex: 1,
  },
}));
