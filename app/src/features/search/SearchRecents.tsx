/**
 * 搜索页的「最近搜索」（点搜索框进搜索态、还没输入时；参考版是 m3498 最近搜索抽屉）。
 * 2026-12-16 起单独一页；2026-12-22 用户要求照同类产品的搜索页重排：
 * - 标题 + 右边「清除」（确认后全清）
 * - 去过的人：一排横滑的头像（从联想 / 用户结果点进过主页的），长按去掉
 * - 搜过的词：时钟图标 + 词 + 右边 × 删除；服务端最多存 20 条（人和词合着算）
 * 没有记录时显示一行提示。
 */
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { SearchHistoryEntryItem } from '@quirk/data/queries/useSearchHistory';
import { appAlert } from '../../components/AppAlert';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { ClockIcon, CloseIcon } from '../../components/icons/AppIcons';

const ROW_HEIGHT = 48;
const PERSON_WIDTH = 72;

type Props = {
  items: SearchHistoryEntryItem[];
  onTermPress: (term: string) => void;
  onUserPress: (userId: string) => void;
  onForget: (item: SearchHistoryEntryItem) => void;
  onClear: () => void;
  topInset: number;
  bottomInset: number;
};

export function SearchRecents({ items, onTermPress, onUserPress, onForget, onClear, topInset, bottomInset }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const people = items.flatMap((i) => (i.type === 'user' ? [i] : []));
  const terms = items.flatMap((i) => (i.type === 'search' ? [i] : []));
  const isEmpty = people.length === 0 && terms.length === 0;
  const confirmClear = () =>
    appAlert(t('search.clearTitle'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('search.clear'), style: 'destructive', onPress: onClear },
    ]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topInset, paddingBottom: bottomInset }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {t('search.recents')}
        </Text>
        {isEmpty ? null : (
          <CustomPressable testID="search.clearRecents" haptics={false} accessibilityRole="button" hitSlop={10} onPress={confirmClear}>
            <Text style={styles.clear}>{t('search.clear')}</Text>
          </CustomPressable>
        )}
      </View>
      {isEmpty ? <Text style={styles.emptyText}>{t('search.noRecents')}</Text> : null}
      {people.length > 0 ? (
        <GestureScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.people}>
          {people.map((item) => (
            <CustomPressable
              key={item.id}
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => onUserPress(item.userId)}
              onLongPress={() => onForget(item)}
              style={styles.person}
            >
              <Avatar source={item.avatar} size="medium" seed={item.userId} />
              <Text style={styles.personName} numberOfLines={1}>
                {item.label}
              </Text>
            </CustomPressable>
          ))}
        </GestureScrollView>
      ) : null}
      {terms.map((item) => (
        <CustomPressable
          key={item.id}
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel={item.searchTerm}
          onPress={() => onTermPress(item.searchTerm)}
          style={styles.row}
        >
          <ClockIcon size={20} color={theme.colors.textTertiary} />
          <Text style={styles.rowText} numberOfLines={1}>
            {item.searchTerm}
          </Text>
          <CustomPressable accessibilityRole="button" accessibilityLabel={t('common.remove')} onPress={() => onForget(item)} hitSlop={10} style={styles.remove}>
            <CloseIcon size={16} color={theme.colors.textTertiary} />
          </CustomPressable>
        </CustomPressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
  },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  clear: { ...theme.typography.subtext1, color: theme.colors.textLink },
  people: { paddingHorizontal: theme.spacing.xs, paddingVertical: theme.spacing.xs },
  person: { width: PERSON_WIDTH, alignItems: 'center', gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.xxs },
  personName: { ...theme.typography.subtext2, color: theme.colors.textPrimary },
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md },
  rowText: { ...theme.typography.body, color: theme.colors.textPrimary, flex: 1 },
  remove: { padding: theme.spacing.xxs },
  emptyText: { ...theme.typography.subtext1, color: theme.colors.textTertiary, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm },
}));
