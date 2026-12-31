/** 聊天输入栏的表情面板（本版自有，2026-12-24）：八列竖着滚，点一个插到光标处；右下角浮一个删除键 */
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ComposerIconButton } from '../../components/Composer';
import { DeleteBackIcon } from '../../components/icons';
import { CHAT_EMOJIS } from './emojis';

const COLUMNS = 8;
const CELL = 44;

type Props = { height: number; bottomInset: number; canDelete: boolean; onPick: (emoji: string) => void; onDelete: () => void };

export function ChatEmojiPanel({ height, bottomInset, canDelete, onPick, onDelete }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <View style={{ height }} testID="chat.emojiPanel">
      <FlatList
        data={CHAT_EMOJIS}
        keyExtractor={(e) => e}
        numColumns={COLUMNS}
        initialNumToRender={7}
        windowSize={3}
        getItemLayout={(_, index) => ({ length: CELL, offset: CELL * index, index })}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: theme.spacing.xs, paddingBottom: bottomInset + CELL + theme.spacing.md }}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={item} onPress={() => onPick(item)} style={CELL_STYLE}>
            <Text style={styles.emoji}>{item}</Text>
          </Pressable>
        )}
      />
      {canDelete ? (
        <View style={[styles.delete, { bottom: bottomInset + theme.spacing.xs }]}>
          <ComposerIconButton
            testID="chat.emojiDelete"
            accessibilityLabel={t('common.delete')}
            onPress={onDelete}
            Icon={<DeleteBackIcon size={24} color={theme.colors.textPrimary} />}
          />
        </View>
      ) : null}
    </View>
  );
}

/** 用 RN 自带的 Pressable：手势库的每个都要建手势，一屏几十个打开面板会卡 */
const CELL_STYLE = { width: `${100 / COLUMNS}%`, height: CELL, alignItems: 'center', justifyContent: 'center' } as const;

const styles = StyleSheet.create((theme) => ({
  emoji: { ...theme.typography.title3 },
  delete: {
    position: 'absolute',
    right: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSheetCard,
    boxShadow: theme.shadows.raised,
  },
}));
