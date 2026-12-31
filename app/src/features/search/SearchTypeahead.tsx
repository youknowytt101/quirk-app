/**
 * 输入时的联想列表（m3508 SearchTypeahead + m3512 useSearchTypeahead）。
 * 2026-12-22 用户要求照同类产品的搜索页改：
 * - 去掉标题；第一行固定是「搜索“输入的词”」，点了就搜（同键盘搜索键）
 * - 关键词行右边多一个箭头：把这个词填进搜索框接着改，不直接搜
 * 三种行：关键词（SuggestionRow，搜索图标 16）、用户（UserRow，头像 + 名字 / @用户名）、
 *   合集（ClusterRow，封面 + 名字 / @作者 · N elements）
 * - 加载中显示骨架行（SkeletonRow：40 圆头像 + 一条 14 高、最长 160 的条）
 * - 列表 keyboardShouldPersistTaps='handled'、keyboardDismissMode='on-drag'
 * 行的间距 / 字号沿用已实现的列表行规格；参考版 ListRow 细节没有截图，待确认。
 */
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ListRow, ListRowIcon } from '../../components/ListRow';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { ArrowUpLeftIcon } from '../../components/icons';
import { SearchIcon } from '../../components/icons/AppIcons';
import type { SearchTypeaheadItem } from '@quirk/data/models/search';
import { gridThumbnailSource } from '@quirk/core/imageUrl';

type Props = {
  /** 输入框里的词（去过首尾空白） */
  query: string;
  items: SearchTypeaheadItem[];
  loading: boolean;
  bottomInset: number;
  onTermPress: (term: string) => void;
  /** 填进搜索框 */
  onTermFill: (term: string) => void;
  onUserPress: (userId: string) => void;
  onClusterPress: (clusterId: string) => void;
};

const SKELETON_ROWS = 4;

export function SearchTypeahead({ query, items, loading, bottomInset, onTermPress, onTermFill, onUserPress, onClusterPress }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      <Row title={t('search.searchFor', { term: query })} onPress={() => onTermPress(query)}>
        <TermIcon />
      </Row>
      {loading && items.length === 0
        ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <View key={i} style={styles.skeletonRow}>
              <View style={styles.skeletonAvatar} />
              <View style={styles.skeletonBar} />
            </View>
          ))
        : items.map((item) => {
            if (item.kind === 'term') {
              return (
                <Row
                  key={item.id}
                  title={item.searchTerm}
                  onPress={() => onTermPress(item.searchTerm)}
                  trailing={
                    <CustomPressable
                      haptics={false}
                      accessibilityRole="button"
                      accessibilityLabel={t('search.fillTerm', { term: item.searchTerm })}
                      hitSlop={10}
                      onPress={() => onTermFill(item.searchTerm)}
                      style={styles.fill}
                    >
                      <ArrowUpLeftIcon size={20} color={theme.colors.textTertiary} />
                    </CustomPressable>
                  }
                >
                  <TermIcon />
                </Row>
              );
            }
            if (item.kind === 'user') {
              return (
                <Row key={item.id} title={item.name} meta={`@${item.username}`} onPress={() => onUserPress(item.id)}>
                  <Avatar source={item.avatar ?? null} size="small" seed={item.id} />
                </Row>
              );
            }
            return (
              <Row
                key={item.id}
                title={item.name}
                meta={`@${item.ownerUsername} · ${t('cluster.elementCount', { count: item.elementCount })}`}
                onPress={() => onClusterPress(item.id)}
              >
                {item.cover ? (
                  <Image source={gridThumbnailSource(item.cover)} style={styles.clusterCover} contentFit="cover" />
                ) : (
                  <View style={[styles.clusterCover, styles.clusterCoverPlaceholder]} />
                )}
              </Row>
            );
          })}
    </ScrollView>
  );
}

function TermIcon() {
  const { theme } = useUnistyles();
  return (
    <ListRowIcon>
      <SearchIcon size={16} color={theme.colors.textPrimary} />
    </ListRowIcon>
  );
}

type RowProps = { title: string; meta?: string; onPress: () => void; children: React.ReactNode; trailing?: React.ReactNode };

function Row({ title, meta, onPress, children, trailing }: RowProps) {
  return <ListRow flush leading={children} title={title} subtitle={meta} trailing={trailing} haptics={false} onPress={onPress} />;
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1 },
  // m3508 listContent：左右 spacing.md、行间 gap
  listContent: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  fill: { padding: theme.spacing.xxs },
  clusterCover: { width: 40, height: 40, borderRadius: theme.borderRadius.element },
  clusterCoverPlaceholder: { backgroundColor: theme.colors.surfaceCard },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  skeletonAvatar: { width: 40, height: 40, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceCard },
  skeletonBar: { flex: 1, height: 14, maxWidth: 160, borderRadius: theme.borderRadius.element, backgroundColor: theme.colors.surfaceCard },
}));
