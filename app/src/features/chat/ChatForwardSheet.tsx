/**
 * 【本版新增】转发目标选择面板（docs/CHAT_PLAN.md C9）：最近会话列表（chatStore 里已加载的，按最近活动），顶上一个搜索框本地筛；
 * 点一行就转发（chatStore.forwardMessage），成功 toast「已转发」，失败按错误出文案。默认一次转一条到一个会话。
 * 拉黑的私信服务端已从列表过滤；当前会话也可以选（转发到本会话）。
 */
import { SHEET_HALF_DETENTS } from '../../theme/sheetHeights';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ListRow } from '../../components/ListRow';
import { EmptyState } from '../../components/EmptyState';
import { SearchInput } from '../../components/SearchInput';
import { SheetFrame } from '../../components/SheetMenu';
import { ChatError, type ChatMessage } from '@quirk/data/models/chat';
import { forwardMessage, useChatStore } from '@quirk/data/state/chatStore';
import { useToastStore } from '../../state/toastStore';
import { ChatAvatar } from './ChatAvatar';
import { conversationTitle } from './ConversationRow';

export function ChatForwardSheet({ message, myUserId, onClose }: { message: ChatMessage | null; myUserId: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const conversations = useChatStore((s) => s.conversations);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? conversations.filter((c) => conversationTitle(c, myUserId, t).toLowerCase().includes(q)) : conversations;
  }, [conversations, query, myUserId, t]);

  const close = () => {
    setQuery('');
    onClose();
  };

  const pick = (conversationId: string) => {
    if (!message || busy) return;
    setBusy(true);
    forwardMessage(message, conversationId)
      .then(() => {
        useToastStore.getState().showSuccess({ text: t('chat.forwardDone') });
        close();
      })
      .catch((e: unknown) => {
        const text = e instanceof ChatError && e.code === 'CHAT_BLOCKED' ? t('chat.errorBlocked') : t('chat.forwardFailed');
        useToastStore.getState().showError({ text });
      })
      .finally(() => setBusy(false));
  };

  return (
    <SheetFrame visible={message != null} onClose={close} title={t('chat.forwardTitle')} detents={SHEET_HALF_DETENTS} bottomInset={false}>
      <View style={styles.search}>
        <SearchInput value={query} onChangeText={setQuery} onSheet />
      </View>
      <ScrollView style={styles.list} nestedScrollEnabled contentContainerStyle={{ paddingBottom: insets.bottom }} keyboardShouldPersistTaps="handled">
        {list.map((c) => (
          <ListRow
            key={c.id}
            leading={<ChatAvatar conversation={c} myUserId={myUserId} />}
            title={conversationTitle(c, myUserId, t)}
            disabled={busy}
            onPress={() => pick(c.id)}
          />
        ))}
        {list.length === 0 ? <EmptyState inline description={t('chat.noSearchResults')} /> : null}
      </ScrollView>
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  search: { paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs },
  list: { flex: 1 },
}));
