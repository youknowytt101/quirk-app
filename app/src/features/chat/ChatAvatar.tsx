/**
 * 【本版新增】聊天头像（参考版没有聊天；docs/CHAT_PLAN.md C7）：私信用对方头像（Avatar small 40）；
 * 群用前两个成员头像错开叠放（各 28，外框 40×40，后一个描背景色边），只有自己时用一个。
 */
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Avatar } from '../../components/Avatar';
import { chatPeer, type ChatConversation } from '@quirk/data/models/chat';

const BOX = 40;
/** 头像外框边长（会话列表分割线据此对齐文字起始处） */
export const CHAT_AVATAR_SIZE = BOX;
const SMALL = 28;

export function ChatAvatar({ conversation, myUserId }: { conversation: ChatConversation; myUserId: string | null }) {
  const { theme } = useUnistyles();
  if (conversation.kind === 'direct') {
    const peer = myUserId ? chatPeer(conversation, myUserId) : undefined;
    return <Avatar source={peer?.user?.avatar ?? null} size="small" seed={peer?.userId} />;
  }
  const others = conversation.participants.filter((p) => p.userId !== myUserId).slice(0, 2);
  if (others.length < 2) return <Avatar source={others[0]?.user?.avatar ?? null} size="small" seed={others[0]?.userId} />;
  return (
    <View style={styles.box}>
      <View style={[styles.small, styles.back]}>
        <Avatar source={others[1]!.user?.avatar ?? null} size="smallPlus" style={styles.fill} seed={others[1]!.userId} />
      </View>
      <View style={[styles.small, styles.front, { borderColor: theme.colors.surfacePage }]}>
        <Avatar source={others[0]!.user?.avatar ?? null} size="smallPlus" style={styles.fill} seed={others[0]!.userId} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  box: { width: BOX, height: BOX },
  small: { position: 'absolute', width: SMALL, height: SMALL, borderRadius: SMALL / 2, overflow: 'hidden' },
  back: { top: 0, right: 0 },
  front: { bottom: 0, left: 0, borderWidth: 2, width: SMALL + 4, height: SMALL + 4, borderRadius: (SMALL + 4) / 2, marginLeft: -2, marginBottom: -2 },
  fill: { width: SMALL, height: SMALL, borderRadius: SMALL / 2 },
}));
