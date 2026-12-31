/**
 * 评论区标题（2026-12-22 用户要求：「评论」两个字换成排序按钮，类似 X）：显示当前排序，右边一个小箭头，
 * 点开弹窗选 最近 / 相关 / 喜欢次数。帖子页和评论面板共用；默认「相关」，每次打开都从默认开始。
 * 帖子页多一项「相似内容」（2026-12-24 用户定）：选了下面换成相似内容，选回任一排序换回评论。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { COMMENT_SORTS, type CommentSort } from '@quirk/data/models/comments';
import { CustomPressable } from '../../../components/CustomPressable';
import { ChevronDownIcon } from '../../../components/icons';
import { SheetMenuModal } from '../../../components/SheetMenu';

const CHEVRON_SIZE = 14;
const LABELS: Record<CommentSort, string> = { recent: 'comments.sortRecent', relevant: 'comments.sortRelevant', likes: 'comments.sortLikes' };

type Props = {
  sort: CommentSort;
  onChange: (sort: CommentSort) => void;
  overlay?: boolean;
  similar?: { selected: boolean; onSelect: () => void };
};

export function CommentSortButton({ sort, onChange, overlay, similar }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [open, setOpen] = useState(false);
  const similarSelected = similar?.selected === true;
  const label = t(similarSelected ? 'comments.sortSimilar' : LABELS[sort]);
  return (
    <>
      <CustomPressable
        testID="comments.sort"
        accessibilityRole="button"
        accessibilityLabel={`${t('comments.sortTitle')}: ${label}`}
        hitSlop={8}
        haptics={false}
        style={styles.button}
        onPress={() => setOpen(true)}
      >
        <Text style={styles.label}>{label}</Text>
        <ChevronDownIcon size={CHEVRON_SIZE} color={theme.colors.textSecondary} />
      </CustomPressable>
      <SheetMenuModal
        visible={open}
        onClose={() => setOpen(false)}
        title={t('comments.sortTitle')}
        overlay={overlay}
        groups={[
          [
            ...COMMENT_SORTS.map((value) => ({
              key: value,
              label: t(LABELS[value]),
              selected: value === sort && !similarSelected,
              onPress: () => {
                setOpen(false);
                onChange(value);
              },
            })),
            ...(similar
              ? [
                  {
                    key: 'similar',
                    label: t('comments.sortSimilar'),
                    selected: similarSelected,
                    onPress: () => {
                      setOpen(false);
                      similar.onSelect();
                    },
                  },
                ]
              : []),
          ],
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  button: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
  },
  label: { ...theme.typography.subtext2Medium, color: theme.colors.textSecondary },
}));
