/**
 * 选国家的底部面板（m2781 CountryCodeSheet）。
 * 参考版是可滚动 sheet：SheetContent scrollable、detents [0.8, 1]、full（m2781 L521）；这里同参数走 AppSheet（TrueSheet）。
 * - Header 里是搜索框（m2179 SearchInput：高 52、底 colors.surfaceCard、圆角 full、
 *   左 12 / 右 16、左侧 24 的放大镜），按国家名 / 国家码 / 区号模糊匹配（小写包含）
 * - container：flex 1、左右 spacing.lg
 * - 行（row）：row、space-between；左边名字 typography.bodyMedium primary +
 *   区号 typography.subtext2Medium tertiary 上下排；选中的行右边 18 的 CheckIcon（colors.textPrimary）
 * - 行间距：separator 高 spacing.lg
 * 国家名按界面语言显示（data/countryNames.ts，本版加）；搜索同时匹配本地名和英文名。
 * 搜索框到列表的间距参考版取不到（m2160 SheetChild.Header 的样式没还原），按 spacing.md 估。
 */
import { SHEET_HALF_DETENTS } from '../../theme/sheetHeights';
import { SheetTitle } from '../../components/GlassSheetPage';
import { SearchInput } from '../../components/SearchInput';
import { AppFlashList } from '../../components/ReanimatedFlashList';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppSheet } from '../../components/AppSheet';
import { CustomPressable } from '../../components/CustomPressable';
import { CheckIcon } from '../../components/icons/SvgIcons';
import { COUNTRIES, type Country } from '@quirk/data/countries';
import { localizedCountryName } from '@quirk/data/countryNames';

/** 原 detents 的第一档 */

export function CountryCodeSheet({
  visible,
  selectedCountryCode,
  onSelectCountryCode,
  onDismiss,
}: {
  visible: boolean;
  selectedCountryCode: string;
  onSelectCountryCode: (code: string) => void;
  onDismiss: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const data = useMemo(() => {
    const all = COUNTRIES.map((c) => ({ ...c, label: localizedCountryName(c, i18n.language) }));
    const q = query.trim().toLowerCase();
    if (q.length === 0) return all;
    return all.filter(
      (c) => c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.phoneCode.toLowerCase().includes(q),
    );
  }, [query, i18n.language]);

  const close = () => {
    setQuery('');
    onDismiss();
  };

  const renderItem = ({ item }: { item: Country & { label: string } }) => {
    const selected = item.code === selectedCountryCode;
    return (
      <CustomPressable
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={selected ? { selected: true } : {}}
        style={styles.row}
        onPress={() => {
          onSelectCountryCode(item.code);
          close();
        }}
      >
        <View style={styles.rowContent}>
          <Text style={styles.countryName}>{item.label}</Text>
          <Text style={styles.countryCode}>{item.phoneCode}</Text>
        </View>
        {selected ? <CheckIcon size={20} color={theme.colors.textPrimary} /> : null}
      </CustomPressable>
    );
  };

  return (
    <AppSheet visible={visible} onClose={close} detents={SHEET_HALF_DETENTS} scrollable bottomInset={false}>
      <SheetTitle title={t('settings.country')} />
      <View style={styles.sheetContent}>
        <View style={styles.container}>
          <View style={styles.header}>
            <SearchInput value={query} onChangeText={setQuery} onSheet />
          </View>
          <AppFlashList
            data={data}
            keyExtractor={(item) => item.code}
            renderItem={renderItem}
            ItemSeparatorComponent={Separator}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.lg }}
          />
        </View>
      </View>
    </AppSheet>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create((theme) => ({
  // 底色、圆角、顶部 spacing.sm 由 AppSheet（m2160 content）给
  sheetContent: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: theme.spacing.md,
  },
  header: {
    marginBottom: theme.spacing.md,
  },
  separator: {
    height: theme.spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowContent: {
    flexDirection: 'column',
  },
  countryName: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  countryCode: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
  },
}));
