/**
 * 【本版新增】群设置（路由 ChatGroupSettings { conversationId }；docs/CHAT_PLAN.md C7 第 5 项，设计语言见 CHAT_CHATPACK_ANALYSIS 6.5）。
 * 权限照服务端（chatpack 默认）：管理员才能改名、加人、踢人、设 / 取消管理员；谁都能退群；最后一个管理员不能退（CHAT_LAST_ADMIN）。
 * - 页头 ScreenHeader「群设置」+ 分割线
 * - 群信息：群头像（ChatAvatar）+ 群名；管理员点群名弹 Dialog 改名（留空 = 不设名，列表显示成员名）
 * - 成员：小标题「N 位成员」；管理员第一行「添加成员」→ 新消息页加人模式（ChatNew { addToConversationId }）
 *   每行头像 + 名字（自己后面加「你」）+ @用户名，右侧「管理员」标签；点别人 → 菜单：查看主页 / 设为（取消）管理员 / 移出群聊（确认面板）
 * - 底部「退出群聊」（确认面板），成功后回到会话列表
 * 行之间分割线同会话列表（从文字起始处开始）。
 */
import { StackActions, useNavigation, type NavigationProp, type RouteProp, useRoute } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { appAlert } from '../../components/AppAlert';
import { Divider } from '../../components/Divider';
import { LIST_ROW_TEXT_START, ListRow, ListRowIcon } from '../../components/ListRow';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from '../../components/Dialog';
import { ChevronRightIcon } from '../../components/icons/AppIcons';
import { AddUserIcon, PlusIcon, SignOutIcon, TrashIcon, UserIcon } from '../../components/icons/SvgIcons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SheetMenuModal, type SheetMenuItem } from '../../components/SheetMenu';
import { useCurrentUser } from '@quirk/data';
import { ChatError, type ChatParticipant } from '@quirk/data/models/chat';
import type { ChatStackParamList } from '../../navigation/types';
import { leaveGroupChat, removeGroupChatMember, renameGroupChat, setGroupChatMemberRole, useChatStore } from '@quirk/data/state/chatStore';
import { useToastStore } from '../../state/toastStore';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { ChatAvatar } from './ChatAvatar';
import { conversationTitle } from './ConversationRow';
import { AppTextInput } from '../../components/AppTextInput';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

const GROUP_NAME_MAX = 60;

export function ChatGroupSettingsScreen() {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  useHideDynamicBar();
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const { conversationId } = useRoute<RouteProp<ChatStackParamList, 'ChatGroupSettings'>>().params;
  const me = useCurrentUser();
  const myId = me?.id ?? null;
  const conversation = useChatStore((s) => s.conversations.find((c) => c.id === conversationId) ?? null);

  const [renameOpen, setRenameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [memberMenu, setMemberMenu] = useState<ChatParticipant | null>(null);

  // 被踢 / 群解散：会话从列表消失，退回列表
  useEffect(() => {
    // 只在本页聚焦时退（上面盖着加人页时不动）；退群成功也走这里，确认回调里不再重复跳
    if (conversation == null && navigation.isFocused()) navigation.dispatch(StackActions.popToTop());
  }, [conversation, navigation]);
  if (!conversation) return <View style={styles.container} />;

  const isAdmin = conversation.participants.some((p) => p.userId === myId && p.role === 'admin');
  // 管理员在前，再按入群时间
  const members = [...conversation.participants].sort((a, b) => (a.role === b.role ? a.joinedAt.localeCompare(b.joinedAt) : a.role === 'admin' ? -1 : 1));
  const displayName = (p: ChatParticipant) => p.user?.name || p.user?.username || t('chat.deletedUser');

  const showError = (e: unknown) => {
    const code = e instanceof ChatError ? e.code : null;
    const text =
      code === 'CHAT_NOT_ADMIN'
        ? t('chat.errorNotAdmin')
        : code === 'CHAT_LAST_ADMIN'
          ? t('chat.errorLastAdmin')
          : code === 'CHAT_MEMBER_BLOCKED'
            ? t('chat.errorMemberBlocked')
            : t('chat.actionFailed');
    useToastStore.getState().showError({ text });
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      return true;
    } catch (e) {
      showError(e);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openRename = () => {
    setNameDraft(conversation.name ?? '');
    setRenameOpen(true);
  };
  const onSaveName = async () => {
    if (await run(() => renameGroupChat(conversationId, nameDraft.trim() || null))) setRenameOpen(false);
  };

  const menuGroups: SheetMenuItem[][] = (() => {
    const p = memberMenu;
    if (!p) return [];
    const first: SheetMenuItem[] = [
      {
        key: 'profile',
        label: t('chat.viewProfile'),
        icon: <UserIcon size={24} color={theme.colors.textPrimary} />,
        onPress: () => navigation.navigate('Profile', { userId: p.userId }),
      },
    ];
    if (!isAdmin) return [first];
    first.push({
      key: 'role',
      label: p.role === 'admin' ? t('chat.removeAdmin') : t('chat.makeAdmin'),
      icon: <AddUserIcon size={24} color={theme.colors.textPrimary} />,
      onPress: () => {
        run(() => setGroupChatMemberRole(conversationId, p.userId, p.role === 'admin' ? 'member' : 'admin'));
      },
    });
    return [
      first,
      [
        {
          key: 'remove',
          label: t('chat.removeMember'),
          destructive: true,
          icon: <TrashIcon size={24} color={theme.colors.danger} />,
          confirm: {
            person: { id: p.userId, avatar: p.user?.avatar ?? null },
            title: t('chat.removeMemberTitle', { name: displayName(p) }),
            description: t('chat.removeMemberDescription'),
            actionLabel: t('chat.removeMember'),
          },
          onPress: () => void run(() => removeGroupChatMember(conversationId, p.userId)),
        },
      ],
    ];
  })();

  const header = (
    <View>
      <CustomPressable accessibilityRole="button" disabled={!isAdmin} onPress={openRename} style={styles.groupRow}>
        <ChatAvatar conversation={conversation} myUserId={myId} />
        <View style={styles.rowText}>
          <Text style={styles.label}>{t('chat.groupName')}</Text>
          <Text style={[styles.groupName, conversation.name ? null : styles.placeholder]} numberOfLines={1}>
            {conversation.name || conversationTitle(conversation, myId, t)}
          </Text>
        </View>
        {isAdmin ? <ChevronRightIcon size={20} color={theme.colors.textTertiary} /> : null}
      </CustomPressable>
      <View style={styles.sectionDivider} />
      <Text style={styles.sectionTitle}>{t('chat.memberCount', { count: conversation.participants.length })}</Text>
      {isAdmin ? (
        <>
          <ListRow
            leading={
              <ListRowIcon>
                <PlusIcon size={20} color={theme.colors.textPrimary} />
              </ListRowIcon>
            }
            title={t('chat.addMembers')}
            onPress={() => navigation.navigate('ChatNew', { addToConversationId: conversationId })}
          />
          <Divider start={LIST_ROW_TEXT_START} end={spacing.md} />
        </>
      ) : null}
    </View>
  );

  const renderMember = ({ item }: { item: ChatParticipant }) => {
    const isMe = item.userId === myId;
    return (
      <ListRow
        leading={<Avatar source={item.user?.avatar ?? null} size="small" seed={item.userId} />}
        title={displayName(item)}
        strong
        afterTitle={isMe ? <Text style={styles.you}>{t('chat.you')}</Text> : null}
        subtitle={item.user?.username ? `@${item.user.username}` : null}
        trailing={item.role === 'admin' ? <Text style={styles.adminTag}>{t('chat.admin')}</Text> : null}
        disabled={isMe}
        onPress={() => setMemberMenu(item)}
      />
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('chat.groupSettings')} onBack={() => navigation.goBack()} backLabel={t('common.back')} />
      <FlatList
        ref={scrollToTopRef as never}
        data={members}
        keyExtractor={(p) => p.userId}
        renderItem={renderMember}
        ListHeaderComponent={header}
        ItemSeparatorComponent={Separator}
        ListFooterComponent={
          <View style={styles.footer}>
            <Button
              fullWidth
              variant="destructive"
              text={t('chat.leaveGroup')}
              leftIcon={<SignOutIcon size={20} color={theme.colors.danger} />}
              onPress={() =>
                appAlert(t('chat.leaveGroupTitle', { name: conversationTitle(conversation, myId, t) }), t('chat.leaveGroupDescription'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  // 退群成功后会话从列表消失，上面的 useEffect 负责回到会话列表
                  { text: t('chat.leaveGroup'), style: 'destructive', onPress: () => void run(() => leaveGroupChat(conversationId)) },
                ])
              }
            />
          </View>
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.xl }}
      />

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogHeader>
          <DialogTitle>{t('chat.renameTitle')}</DialogTitle>
        </DialogHeader>
        <AppTextInput
          style={styles.nameInput}
          value={nameDraft}
          onChangeText={setNameDraft}
          placeholder={conversationTitle({ ...conversation, name: null }, myId, t)}
          placeholderTextColor={theme.colors.textTertiary}
          cursorColor={theme.colors.textPrimary}
          selectionColor={theme.colors.border}
          maxLength={GROUP_NAME_MAX}
          autoFocus
        />
        <DialogFooter>
          <Button text={t('common.cancel')} variant="secondary" style={styles.dialogButton} disabled={busy} onPress={() => setRenameOpen(false)} />
          <Button text={t('common.save')} style={styles.dialogButton} loading={busy} disabled={busy} onPress={onSaveName} />
        </DialogFooter>
      </Dialog>

      <SheetMenuModal visible={memberMenu != null} onClose={() => setMemberMenu(null)} groups={menuGroups} awaitDismiss />
    </View>
  );
}

function Separator() {
  return <Divider start={LIST_ROW_TEXT_START} end={spacing.md} />;
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  sectionDivider: { height: theme.spacing.xs, backgroundColor: theme.colors.surfaceCard },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
  },
  label: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  groupName: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  placeholder: { color: theme.colors.textSecondary },
  sectionTitle: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  rowText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  you: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  adminTag: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  footer: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xl },
  nameInput: {
    ...theme.typography.bodyMedium,
    height: 56,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceControl,
    color: theme.colors.textPrimary,
  },
  dialogButton: { flex: 1 },
}));
