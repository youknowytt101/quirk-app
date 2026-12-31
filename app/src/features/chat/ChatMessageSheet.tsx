/**
 * 【本版新增】聊天消息长按面板（docs/CHAT_PLAN.md C9）：SheetFrame 里最上面一张卡片是一排表情（CHAT_REACTIONS，点了回应 / 再点撤回，
 * 自己点过的底色加深），下面是 SheetMenu 分组（回复 / 复制 / 转发 / 编辑 / 撤回，由页面给）。
 * 按下任何一项：先关面板，等面板关完再执行（同 SheetMenuModal awaitDismiss，免得在面板动画中途再开别的面板）。
 */
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { SheetMenuModal, useAfterDismiss, type SheetMenuItem } from '../../components/SheetMenu';
import { CHAT_REACTIONS } from '@quirk/data/models/chat';

export function ChatMessageSheet({
  visible,
  onClose,
  showReactions,
  reactedEmojis,
  onReact,
  groups,
}: {
  visible: boolean;
  onClose: () => void;
  /** 发出去的、没撤回的消息才有表情行 */
  showReactions: boolean;
  /** 自己已经点过的表情 */
  reactedEmojis: string[];
  onReact: (emoji: string) => void;
  groups: SheetMenuItem[][];
}) {
  const later = useAfterDismiss(visible, onClose);

  return (
    <SheetMenuModal
      visible={visible}
      onClose={onClose}
      awaitDismiss
      groups={groups}
      top={
        showReactions ? (
          <View style={styles.reactions}>
            {CHAT_REACTIONS.map((emoji) => {
              const on = reactedEmojis.includes(emoji);
              return (
                <Pressable
                  key={emoji}
                  accessibilityRole="button"
                  accessibilityLabel={emoji}
                  accessibilityState={{ selected: on }}
                  onPress={later(() => onReact(emoji))}
                  style={[styles.emoji, on ? styles.emojiOn : null]}
                >
                  <Text style={styles.emojiText}>{emoji}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  // 一排均分，左右和菜单行的图标、文字对齐
  reactions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
  },
  emoji: { width: 44, height: 44, borderRadius: theme.borderRadius.full, alignItems: 'center', justifyContent: 'center' },
  emojiOn: { backgroundColor: theme.colors.border },
  emojiText: { ...theme.typography.bodyXLarge },
}));
