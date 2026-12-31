/**
 * 【本版新增】会话列表搜索时下面的「消息」分组（docs/CHAT_PLAN.md C9）：关键字防抖 300ms 后调 repositories.chat.searchMessages（服务端子串匹配，
 * 只搜自己的会话、不含撤回的和拉黑的私信），显示第一页（CHAT_SEARCH_PAGE_SIZE 条）。
 * 每行：会话头像 + 会话名 + 时间，下面一行命中片段（关键字前最多留 12 个字，关键字加粗）；点了进聊天页并跳到那条（ChatThread messageId）。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../components/LogoSpinner';
import { ListRow } from '../../components/ListRow';
import { repositories } from '@quirk/data';
import type { ChatSearchHit } from '@quirk/data/models/chat';
import { formatTimeAgoShort } from '@quirk/core/timeAgo';
import { ChatAvatar } from './ChatAvatar';
import { conversationTitle } from './ConversationRow';

const DEBOUNCE_MS = 300;
/** 片段里关键字前面最多留几个字 */
const LEAD_CHARS = 12;

function snippet(body: string, query: string): { before: string; hit: string; after: string } {
  const i = body.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return { before: body, hit: '', after: '' };
  const start = Math.max(0, i - LEAD_CHARS);
  return { before: `${start > 0 ? '…' : ''}${body.slice(start, i)}`, hit: body.slice(i, i + query.length), after: body.slice(i + query.length) };
}

export function ChatMessageSearchResults({
  query,
  myUserId,
  onOpen,
}: {
  query: string;
  myUserId: string | null;
  onOpen: (conversationId: string, messageId: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const q = query.trim();
  const [hits, setHits] = useState<ChatSearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q) {
      setHits([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      repositories.chat
        .searchMessages(q, null)
        .then((page) => {
          if (alive) setHits(page.items);
        })
        .catch(() => {
          if (alive) setHits([]);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);

  if (!q) return null;
  return (
    <View>
      <Text style={styles.header}>{t('chat.searchMessages')}</Text>
      {loading && hits.length === 0 ? <LogoSpinner size={24} style={styles.loader} tintColor={theme.colors.textTertiary} /> : null}
      {!loading && hits.length === 0 ? <Text style={styles.empty}>{t('chat.noMessageResults')}</Text> : null}
      {hits.map(({ message, conversation }) => {
        const s = snippet(message.body, q);
        return (
          <ListRow
            key={message.id}
            leading={<ChatAvatar conversation={conversation} myUserId={myUserId} />}
            title={conversationTitle(conversation, myUserId, t)}
            titleEnd={<Text style={styles.time}>{formatTimeAgoShort(message.createdAt)}</Text>}
            subtitle={
              <Text style={styles.snippet} numberOfLines={1}>
                {s.before}
                <Text style={styles.hit}>{s.hit}</Text>
                {s.after}
              </Text>
            }
            onPress={() => onOpen(conversation.id, message.id)}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  loader: { marginVertical: theme.spacing.md },
  empty: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  time: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  snippet: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  hit: { color: theme.colors.textPrimary, ...theme.typography.medium },
}));
