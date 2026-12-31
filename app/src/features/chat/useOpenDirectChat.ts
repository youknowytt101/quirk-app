/**
 * 【本版新增】别人主页「发消息」（docs/CHAT_PLAN.md C7 第 6 项）：找或建私信（chatStore.openDirectChat），
 * 在当前栈推聊天页 ChatThread（公共详情页，各标签栈和主页栈都挂了），返回回到主页。
 * 有拉黑关系（CHAT_BLOCKED）或失败出 toast；请求中重复点不重复发。
 */
import { useNavigation } from '@react-navigation/native';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { ChatError } from '@quirk/data/models/chat';
import { openDirectChat } from '@quirk/data/state/chatStore';
import { useToastStore } from '../../state/toastStore';

export function useOpenDirectChat() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const pending = useRef(false);
  return useCallback(
    async (userId: string | null | undefined) => {
      if (!userId || pending.current) return;
      pending.current = true;
      try {
        const conv = await openDirectChat(userId);
        (navigation.navigate as (route: string, params: object) => void)('ChatThread', { conversationId: conv.id });
      } catch (e) {
        const blocked = e instanceof ChatError && e.code === 'CHAT_BLOCKED';
        useToastStore.getState().showError({ text: blocked ? t('chat.errorBlocked') : t('chat.createFailed') });
      } finally {
        pending.current = false;
      }
    },
    [navigation, t],
  );
}
