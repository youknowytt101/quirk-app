/**
 * 【本版新增】聊天页（路由 ChatThread { conversationId }；docs/CHAT_PLAN.md C7 第 2 项，设计语言见 CHAT_CHATPACK_ANALYSIS 6.5）。
 * - 页头 ScreenHeader：返回 + 会话标题；私信右上「更多」：查看主页 / 拉黑（复用主页的 ActionConfirmationSheet 确认，成功后退回列表）。
 *   群聊右上「更多」直接进群设置（ChatGroupSettings）。
 * - 消息列表：FlatList inverted（新的在下），到顶翻旧消息（loadOlderMessages）；时间分隔：跨天或和上一条隔 1 小时以上，居中 caption；
 *   连续同一人 5 分钟内算一串（MessageBubble 收角、串尾画头像：对方在左、自己在右，私信群聊都画，2026-11-23 用户要求）。
 * - 我最新一条消息下面的状态：发送中 / 发送失败 / 私信「已读」「已送达」/ 群聊「N 人已读」。
 * - 长按：复制（有文字时）、撤回（自己的、已发出的，不限时）；发送失败点按：重新发送 / 删除。
 * - 输入栏：ChatInputBar（2026-12-24 用户要求照微信的布局）：语音 / 键盘、输入框、表情、+；照片（一条一张，选完直接发）和转 Coin 在 + 面板里。
 *   私信对方被我拉黑时输入栏换成提示。
 * - 进页 setActiveConversation（实时消息到了直接标已读）+ markConversationRead；动态栏收起（useHideDynamicBar）。
 * - 转积分（2026-12-24 用户定，只在私信里）：从 + 面板进，弹层选数量，成了是一张转账卡片；不能撤回、转发。
 * - 点图片看大图：ImageViewer（全屏黑底，双指缩放 / 拖动 / 双击）。
 * - C9（docs/CHAT_PLAN.md）：长按面板（ChatMessageSheet）顶上一排表情回应，菜单：回复 / 复制 / 转发 / 编辑（自己的文字消息）/ 撤回；
 *   回复 / 编辑时输入栏上方一条提示（✕ 取消），编辑时发送键变 ✓；转发选会话（ChatForwardSheet）；
 *   群里输入 @ 弹成员列表，选中插入「@昵称 」并记 id（发送时正文里还有「@昵称」的才算）；
 *   点引用块 / 从搜索结果进来（route messageId）跳到原消息：没加载的往前翻页找（ensureMessageLoaded），滚到中间高亮 1.5 秒，找不到 toast。
 */
import { useFocusEffect, useNavigation, type NavigationProp, type RouteProp, useRoute } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HeaderIconButton } from '../../components/HeaderIconButton';
import { LogoSpinner } from '../../components/LogoSpinner';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { IconButton } from '../../components/IconButton';
import { CloseIcon } from '../../components/icons/AppIcons';
import { BlockedUserIcon, CameraRollIcon, ChevronUpIcon, MoreIcon, PencilIcon, TrashIcon, UserIcon } from '../../components/icons/SvgIcons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SheetMenuModal, type SheetMenuItem } from '../../components/SheetMenu';
import { repositories, useCurrentUser } from '@quirk/data';
import { ChatError, chatPeer, type ChatMessage, type ChatParticipant } from '@quirk/data/models/chat';
import type { ChatStackParamList } from '../../navigation/types';
import {
  discardFailedMessage,
  editMessage,
  ensureMessageLoaded,
  loadOlderMessages,
  loadThread,
  markConversationRead,
  notifyTyping,
  refreshConversations,
  retractMessage,
  retryMessage,
  sendMessage,
  sendTransfer,
  setActiveConversation,
  toggleReaction,
  typingUserIds,
  useChatStore,
} from '@quirk/data/state/chatStore';
import { CreditsIcon } from '../../components/icons';
import { navigationRef } from '../../navigation/deepLinking';
import { useToastStore } from '../../state/toastStore';
import { SendCreditsDialog } from '../credits/SendCreditsDialog';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { CopyIcon, ForwardIcon, ReplyIcon } from './ChatIcons';
import { ChatForwardSheet } from './ChatForwardSheet';
import { ChatInputBar, type ChatInputAction, type ChatInputBarHandle } from './ChatInputBar';
import { ImageViewer } from '../../components/ImageViewer';
import { ChatMessageSheet } from './ChatMessageSheet';
import { conversationTitle } from './ConversationRow';
import { BUBBLE_AVATAR_SIZE, MessageBubble } from './MessageBubble';

/** 跳转后高亮多久 */
const HIGHLIGHT_MS = 1500;

/** 输入框末尾正在输入的 @提及（@ 之后到结尾没有空白）：返回关键字，没有就 null */
function mentionQuery(text: string): string | null {
  const at = text.lastIndexOf('@');
  if (at < 0) return null;
  if (at > 0 && !/\s/.test(text[at - 1]!)) return null;
  const q = text.slice(at + 1);
  return /\s/.test(q) ? null : q;
}

/** 同一串：同一人、5 分钟内 */
const RUN_GAP_MS = 5 * 60_000;
/** 时间分隔：和上一条隔 1 小时以上 */
const SEPARATOR_GAP_MS = 60 * 60_000;

const time = (iso: string) => new Date(iso).getTime();
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

type MenuState = { kind: 'message' | 'failed'; message: ChatMessage } | { kind: 'header' } | null;

export function ChatThreadScreen() {
  useHideDynamicBar();
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const { conversationId, messageId: jumpToId } = useRoute<RouteProp<ChatStackParamList, 'ChatThread'>>().params;
  const me = useCurrentUser();
  const myId = me?.id ?? null;

  const liveConversation = useChatStore((s) => s.conversations.find((c) => c.id === conversationId) ?? null);
  // 会话进不去了（被对方拉黑 / 被踢出群 / 退群，服务端说了才算，不在列表里不算）时，页面还开着：沿用最后一次的会话信息画标题，输入栏换成提示（11-23 双机回归发现标题和菜单会一起消失）
  const lastConversation = useRef(liveConversation);
  if (liveConversation) lastConversation.current = liveConversation;
  const conversation = liveConversation ?? lastConversation.current;
  const closed = useChatStore((s) => s.closedConversations[conversationId] === true);
  const gone = closed && conversation != null;
  const thread = useChatStore((s) => s.threads[conversationId]);
  const typing = useChatStore((s) => s.typing);
  const blockedPeers = useChatStore((s) => s.blockedPeers);
  const items = useMemo(() => thread?.items ?? [], [thread?.items]);

  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState<MenuState>(null);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [transferring, setTransferring] = useState(false);
  /** 输入框里选过的 @提及（发送时正文里还有「@昵称」的才带上） */
  const [mentions, setMentions] = useState<{ userId: string; name: string }[]>([]);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const barRef = useRef<ChatInputBarHandle>(null);

  const peer = conversation && myId ? chatPeer(conversation, myId) : undefined;
  const isGroup = conversation?.kind === 'group';
  const peerBlocked = !!peer && blockedPeers[peer.userId] === true;

  /** 用户 id → 显示名（引用块、@提及） */
  const nameOf = useCallback(
    (userId: string) => {
      if (userId === myId) return me?.fullName || me?.username || t('chat.you');
      const p = conversation?.participants.find((x) => x.userId === userId);
      return p?.user?.name || p?.user?.username || t('chat.deletedUser');
    },
    [conversation?.participants, me?.fullName, me?.username, myId, t],
  );

  // ---- 跳到某条消息（引用 / 搜索结果） ----
  const jumpTo = useCallback(
    async (messageId: string) => {
      const found = await ensureMessageLoaded(conversationId, messageId).catch(() => false);
      const list = useChatStore.getState().threads[conversationId]?.items ?? [];
      const index = list.findIndex((m) => m.id === messageId);
      if (!found || index < 0) {
        useToastStore.getState().showError({ text: t('chat.messageNotFound') });
        return;
      }
      // 等新翻的页渲染出来再滚
      setTimeout(() => {
        listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
        setHighlightId(messageId);
        setTimeout(() => setHighlightId((cur) => (cur === messageId ? null : cur)), HIGHLIGHT_MS);
      }, 100);
    },
    [conversationId, t],
  );
  // 从搜索结果进来：第一页加载完跳一次
  const jumpedRef = useRef(false);
  useEffect(() => {
    if (!jumpToId || jumpedRef.current || !thread?.loaded) return;
    jumpedRef.current = true;
    void jumpTo(jumpToId);
  }, [jumpToId, jumpTo, thread?.loaded]);

  useEffect(() => {
    loadThread(conversationId);
  }, [conversationId]);

  // 聚焦时登记为当前会话（实时消息到了直接标已读），离开时清掉
  useFocusEffect(
    useCallback(() => {
      setActiveConversation(conversationId);
      return () => setActiveConversation(null);
    }, [conversationId]),
  );

  // 有新的服务端消息就标已读（store 内部判断要不要发请求）
  const latestSentId = items.find((m) => m.status === 'sent')?.id;
  useEffect(() => {
    if (latestSentId) markConversationRead(conversationId);
  }, [conversationId, latestSentId]);

  const title = conversation ? conversationTitle(conversation, myId, t) : '';

  // ---- 时间分隔 ----
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric' }), [i18n.language]);
  const yearFormat = useMemo(() => new Intl.DateTimeFormat(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' }), [i18n.language]);
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }), [i18n.language]);
  const separatorLabel = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86_400_000);
    const hm = timeFormat.format(d);
    if (sameDay(d, now)) return hm;
    if (sameDay(d, yesterday)) return `${t('chat.yesterday')} ${hm}`;
    return `${d.getFullYear() === now.getFullYear() ? dateFormat.format(d) : yearFormat.format(d)} ${hm}`;
  };
  // items 新到旧：i 的上一条（更旧）是 i + 1
  const needsSeparator = (i: number) => {
    const m = items[i];
    const older = items[i + 1];
    if (!m) return false;
    if (!older) return thread?.nextCursor == null;
    const a = new Date(older.createdAt);
    const b = new Date(m.createdAt);
    return !sameDay(a, b) || b.getTime() - a.getTime() > SEPARATOR_GAP_MS;
  };
  const sameRun = (newer: ChatMessage | undefined, older: ChatMessage | undefined) =>
    !!newer &&
    !!older &&
    newer.senderId === older.senderId &&
    !newer.deletedAt &&
    !older.deletedAt &&
    Math.abs(time(newer.createdAt) - time(older.createdAt)) < RUN_GAP_MS;

  // ---- 我最新一条消息的状态 ----
  const myLatestIndex = items.findIndex((m) => m.senderId === myId && !m.deletedAt);
  const statusText = (m: ChatMessage): string | null => {
    if (m.status === 'sending') return t('chat.sending');
    if (m.status === 'failed') return t('chat.sendFailed');
    if (!conversation) return null;
    const readers = conversation.participants.filter((p) => p.userId !== myId && p.lastReadSeq >= m.seq).length;
    if (isGroup) return readers > 0 ? t('chat.readCount', { count: readers }) : null;
    return readers > 0 ? t('chat.read') : t('chat.delivered');
  };

  const retractedLabel = (m: ChatMessage) => {
    if (m.senderId === myId) return t('chat.youRetracted');
    if (isGroup) return t('chat.retractedNamed', { name: m.sender?.name || m.sender?.username || t('chat.deletedUser') });
    return t('chat.messageRetracted');
  };

  const openProfile = useCallback((userId: string) => navigation.navigate('Profile', { userId }), [navigation]);

  const renderItem = ({ item, index }: { item: ChatMessage; index: number }) => {
    const separator = needsSeparator(index);
    const mine = item.senderId === myId;
    const newer = items[index - 1];
    const older = items[index + 1];
    const firstInRun = separator || !sameRun(item, older);
    const lastInRun = (newer ? needsSeparator(index - 1) : true) || !sameRun(newer, item);
    const theirsInGroup = isGroup && !mine;
    const status = index === myLatestIndex ? statusText(item) : null;
    return (
      <View>
        {separator ? <Text style={styles.separator}>{separatorLabel(item.createdAt)}</Text> : null}
        <MessageBubble
          message={item}
          mine={mine}
          myUserId={myId}
          highlighted={highlightId === item.id}
          nameOf={nameOf}
          onReplyPress={(id) => void jumpTo(id)}
          onReactionPress={toggleReaction}
          showSenderName={theirsInGroup && firstInRun}
          showAvatar={lastInRun}
          avatar={mine ? (me?.avatar ?? item.sender?.avatar ?? null) : (item.sender?.avatar ?? null)}
          avatarSeed={item.senderId}
          firstInRun={firstInRun}
          lastInRun={lastInRun && !status}
          retractedLabel={retractedLabel(item)}
          onLongPress={(m) => setMenu({ kind: 'message', message: m })}
          onFailedPress={(m) => setMenu({ kind: 'failed', message: m })}
          onAvatarPress={openProfile}
          onImagePress={setViewerUri}
          onTransferPress={() => navigationRef.navigate('Main', { screen: 'Credits' })}
        />
        {status ? <Text style={[styles.status, item.status === 'failed' ? styles.statusFailed : null]}>{status}</Text> : null}
      </View>
    );
  };

  // ---- 发送 ----
  const onChangeDraft = (text: string) => {
    setDraft(text);
    if (text.trim() && !editing) notifyTyping(conversationId);
  };
  const canSend = draft.trim().length > 0;
  /** 正文里还在的 @提及 */
  const activeMentionIds = () => [...new Set(mentions.filter((m) => draft.includes(`@${m.name}`)).map((m) => m.userId))];
  const resetComposer = () => {
    setDraft('');
    setMentions([]);
    setReplyTo(null);
    setEditing(null);
  };
  const onSend = () => {
    if (!canSend) return;
    if (editing) {
      const target = editing;
      const body = draft;
      const ids = isGroup ? activeMentionIds() : undefined;
      resetComposer();
      editMessage(target, body, ids).catch((e: unknown) => {
        const text = e instanceof ChatError && e.code === 'CHAT_MESSAGE_DELETED' ? t('chat.messageNotFound') : t('chat.editFailed');
        useToastStore.getState().showError({ text });
      });
      return;
    }
    sendMessage(conversationId, draft, null, undefined, { replyTo, mentionUserIds: isGroup ? activeMentionIds() : [] });
    resetComposer();
  };

  // @提及：群里输入框末尾是「@关键字」时弹成员列表
  const mentionQ = isGroup ? mentionQuery(draft) : null;
  const mentionCandidates: ChatParticipant[] =
    mentionQ == null || !conversation
      ? []
      : conversation.participants
          .filter((p) => p.userId !== myId && p.user)
          .filter((p) => {
            const q = mentionQ.toLowerCase();
            return !q || [p.user?.name, p.user?.username].some((x) => x?.toLowerCase().includes(q));
          })
          .slice(0, 6);
  const pickMention = (p: ChatParticipant) => {
    const name = p.user?.name || p.user?.username || '';
    if (!name) return;
    const at = draft.lastIndexOf('@');
    setDraft(`${draft.slice(0, at)}@${name} `);
    setMentions((list) => [...list.filter((m) => m.userId !== p.userId), { userId: p.userId, name }]);
  };

  const startReply = (m: ChatMessage) => {
    setEditing(null);
    setReplyTo(m);
    barRef.current?.focus();
  };
  const startEdit = (m: ChatMessage) => {
    setReplyTo(null);
    setEditing(m);
    setDraft(m.body);
    setMentions(m.mentionUserIds.map((userId) => ({ userId, name: nameOf(userId) })));
    barRef.current?.focus();
  };
  const cancelBanner = () => {
    if (editing) setDraft('');
    setMentions([]);
    setReplyTo(null);
    setEditing(null);
  };
  const onPickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    const asset = result.canceled ? null : result.assets?.[0];
    if (asset) sendMessage(conversationId, '', asset.uri);
  };

  /** 输入栏 + 面板里的功能（2026-12-24）；以后加拍摄、位置、礼物、收藏、文件、音乐都在这里加一项 */
  const actions: ChatInputAction[] = [
    { key: 'photo', label: t('chat.photos'), Icon: CameraRollIcon, onPress: () => void onPickImage() },
    ...(peer?.user ? [{ key: 'transfer', label: t('sendCredits.transfer'), Icon: CreditsIcon, onPress: () => setTransferring(true) }] : []),
  ];

  // ---- 菜单 ----
  const closeMenu = () => setMenu(null);
  const menuGroups: SheetMenuItem[][] = (() => {
    if (!menu) return [];
    if (menu.kind === 'header') {
      if (!peer) return [];
      return [
        [
          {
            key: 'profile',
            label: t('chat.viewProfile'),
            icon: <UserIcon size={24} color={theme.colors.textPrimary} />,
            onPress: () => openProfile(peer.userId),
          },
        ],
        [
          {
            key: 'block',
            label: t('profile.block'),
            destructive: true,
            icon: <BlockedUserIcon size={24} color={theme.colors.danger} />,
            confirm: {
              person: { id: peer.userId, avatar: peer.user?.avatar ?? null },
              title: `${t('profile.block')} @${peer.user?.username ?? ''}`,
              description: t('profile.blockDescription'),
              actionLabel: t('profile.block'),
            },
            onPress: () => void onConfirmBlock(),
          },
        ],
      ];
    }
    const m = menu.message;
    if (menu.kind === 'failed') {
      return [
        [
          {
            key: 'resend',
            label: t('chat.resend'),
            icon: <ChevronUpIcon size={24} color={theme.colors.textPrimary} />,
            onPress: () => retryMessage(conversationId, m.clientId ?? ''),
          },
          {
            key: 'delete',
            label: t('chat.deleteMessage'),
            destructive: true,
            icon: <TrashIcon size={24} color={theme.colors.danger} />,
            onPress: () => discardFailedMessage(conversationId, m.clientId ?? ''),
          },
        ],
      ];
    }
    // 普通消息：回复 / 复制 / 转发 / 编辑一组，撤回单独一组（红）
    const sent = m.status === 'sent' && !m.deletedAt;
    const mine = m.senderId === myId;
    const icon = (I: typeof ReplyIcon) => <I size={24} color={theme.colors.textPrimary} />;
    const main: SheetMenuItem[] = [];
    if (sent && !gone && !peerBlocked) main.push({ key: 'reply', label: t('chat.reply'), icon: icon(ReplyIcon), onPress: () => startReply(m) });
    if (m.body) {
      main.push({
        key: 'copy',
        label: t('chat.copy'),
        icon: icon(CopyIcon),
        onPress: () => {
          Clipboard.setStringAsync(m.body)
            .then(() => useToastStore.getState().showSuccess({ text: t('chat.copied') }))
            .catch(() => {});
        },
      });
    }
    // 转积分的不能转发、撤回：积分已经转走
    if (sent && !m.transfer) main.push({ key: 'forward', label: t('chat.forward'), icon: icon(ForwardIcon), onPress: () => setForwarding(m) });
    if (sent && mine && m.body && !gone && !peerBlocked) main.push({ key: 'edit', label: t('chat.edit'), icon: icon(PencilIcon), onPress: () => startEdit(m) });
    const danger: SheetMenuItem[] = [];
    if (mine && m.status === 'sent' && !m.transfer) {
      danger.push({
        key: 'retract',
        label: t('chat.retract'),
        destructive: true,
        icon: <TrashIcon size={24} color={theme.colors.danger} />,
        onPress: () => {
          retractMessage(conversationId, m.id).catch(() => useToastStore.getState().showError({ text: t('chat.retractFailed') }));
        },
      });
    }
    return [main, danger];
  })();
  const menuMessage = menu?.kind === 'message' ? menu.message : null;

  const onConfirmBlock = async () => {
    if (!peer) return;
    try {
      await repositories.profile.setBlocked(peer.userId, true);
      useToastStore.getState().showSuccess({ text: t('toast.profileBlocked') });
      // 拉黑后私信从列表消失（服务端过滤），回到列表
      refreshConversations();
      navigation.goBack();
    } catch {
      useToastStore.getState().showError({ text: t('toast.blockProfileFailed') });
    }
  };

  const typingIds = typingUserIds({ typing }, conversationId);
  const typingText =
    typingIds.length === 0
      ? null
      : isGroup
        ? t('chat.typingNamed', {
            name: (() => {
              const p = conversation?.participants.find((x) => x.userId === typingIds[0]);
              return p?.user?.name || p?.user?.username || '';
            })(),
          })
        : t('chat.typing');

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={title}
        onBack={() => navigation.goBack()}
        backLabel={t('common.back')}
        actions={
          isGroup || peer ? (
            <HeaderIconButton
              accessibilityLabel={t('a11y.more')}
              onPress={() => (isGroup ? navigation.navigate('ChatGroupSettings', { conversationId }) : setMenu({ kind: 'header' }))}
              Icon={<MoreIcon size={24} color={theme.colors.textPrimary} />}
            />
          ) : undefined
        }
      />
      <View style={styles.flex}>
        {thread?.loaded || items.length > 0 ? (
          <FlatList
            ref={listRef}
            inverted
            onScrollToIndexFailed={(info) => {
              // 行高不定：先滚到估算位置，渲染出来再滚一次
              listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
              setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 120);
            }}
            data={items}
            keyExtractor={(m) => m.clientId ?? m.id}
            renderItem={renderItem}
            onEndReached={() => loadOlderMessages(conversationId)}
            onEndReachedThreshold={0.5}
            onTouchStart={() => barRef.current?.closePanel()}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={typingText ? <Text style={styles.typing}>{typingText}</Text> : undefined}
            ListFooterComponent={thread?.loadingOlder ? <ActivityIndicator style={styles.olderLoader} color={theme.colors.textTertiary} /> : undefined}
          />
        ) : (
          <View style={styles.loading}>
            <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
          </View>
        )}
        {mentionCandidates.length > 0 ? (
          <View style={styles.mentionList}>
            {mentionCandidates.map((p) => (
              <CustomPressable key={p.userId} accessibilityRole="button" onPress={() => pickMention(p)} style={styles.mentionRow}>
                <Avatar source={p.user?.avatar ?? null} size="small" seed={p.userId} />
                <Text style={styles.mentionName} numberOfLines={1}>
                  {p.user?.name || p.user?.username}
                </Text>
                {p.user?.username ? (
                  <Text style={styles.mentionHandle} numberOfLines={1}>
                    @{p.user.username}
                  </Text>
                ) : null}
              </CustomPressable>
            ))}
          </View>
        ) : null}
        {(replyTo || editing) && !gone && !peerBlocked ? (
          <View style={styles.banner}>
            <View style={styles.bannerText}>
              <Text style={styles.bannerTitle} numberOfLines={1}>
                {editing ? t('chat.editingMessage') : t('chat.replyingTo', { name: nameOf(replyTo!.senderId) })}
              </Text>
              {replyTo ? (
                <Text style={styles.bannerExcerpt} numberOfLines={1}>
                  {replyTo.body || (replyTo.transfer ? t('chat.transferPreview') : replyTo.image || replyTo.localImageUri ? t('chat.photo') : '')}
                </Text>
              ) : null}
            </View>
            <IconButton
              size="small"
              accessibilityLabel={t('common.cancel')}
              onPress={cancelBanner}
              Icon={<CloseIcon size={20} color={theme.colors.textTertiary} />}
            />
          </View>
        ) : null}
        {gone || peerBlocked ? (
          <View style={[styles.noticeBar, { paddingBottom: Math.max(insets.bottom, theme.spacing.xs) + theme.spacing.xs }]}>
            <Text style={styles.blockedNotice}>{gone ? (isGroup ? t('chat.notInGroup') : t('chat.errorBlocked')) : t('chat.blockedNotice')}</Text>
          </View>
        ) : (
          <ChatInputBar ref={barRef} value={draft} onChangeText={onChangeDraft} onSend={onSend} editing={editing != null} actions={actions} />
        )}
      </View>

      <ImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
      <SheetMenuModal visible={menu != null && menu.kind !== 'message'} onClose={closeMenu} groups={menuGroups} awaitDismiss />
      <ChatMessageSheet
        visible={menuMessage != null}
        onClose={closeMenu}
        showReactions={menuMessage != null && menuMessage.status === 'sent' && !menuMessage.deletedAt && !gone && !peerBlocked}
        reactedEmojis={menuMessage?.reactions.filter((r) => myId != null && r.userIds.includes(myId)).map((r) => r.emoji) ?? []}
        onReact={(emoji) => {
          // 面板关完时消息可能已被实时事件更新：按最新的切换
          const latest = useChatStore.getState().threads[conversationId]?.items.find((x) => x.id === menuMessage?.id) ?? menuMessage;
          if (latest) toggleReaction(latest, emoji);
        }}
        groups={menuGroups}
      />
      <SendCreditsDialog
        visible={transferring}
        onClose={() => setTransferring(false)}
        kind="transfer"
        name={title}
        onSend={(amount, requestId) => sendTransfer(conversationId, amount, requestId)}
      />
      <ChatForwardSheet message={forwarding} myUserId={myId} onClose={() => setForwarding(null)} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingVertical: theme.spacing.sm },
  olderLoader: { paddingVertical: theme.spacing.md },
  separator: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
  },
  status: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    textAlign: 'right',
    // 对齐到气泡右缘（右边是自己的头像槽）
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md + BUBBLE_AVATAR_SIZE + theme.spacing.xs,
    marginTop: theme.spacing.xxs,
    marginBottom: theme.spacing.xs,
  },
  statusFailed: { color: theme.colors.danger },
  typing: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
  },
  mentionList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
    paddingVertical: theme.spacing.xxs,
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  mentionName: { ...theme.typography.body, color: theme.colors.textPrimary, flexShrink: 1 },
  mentionHandle: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flexShrink: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
  },
  bannerText: { flex: 1, minWidth: 0, borderLeftWidth: 2, borderLeftColor: theme.colors.textPrimary, paddingLeft: theme.spacing.xs },
  bannerTitle: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  bannerExcerpt: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  noticeBar: {
    flexDirection: 'row',
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
  },
  blockedNotice: {
    ...theme.typography.subtext1,
    flex: 1,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    paddingVertical: theme.spacing.sm,
  },
}));
