/**
 * 【本版新增，2026-12-17 用户要求】聊天页底部的「推荐」一列，替掉原来横滑的「你可能感兴趣的人」卡片（ChatSuggestedUsers，已删）。
 * 排版参考同类产品聊天页的推荐区，行样式和会话行（ConversationRow）一致：
 * - 没有会话时，最上面一块空收件箱提示（聊天气泡图标 +「你的收件箱为空」+「你的对话会显示在这里」），下面一条居中短分割线
 * - 标题行：左「推荐」，右「暂停」——点了暂停推荐的人（只藏下面的人，置顶两行照旧），文字变「恢复」；状态存本机（MMKV 实例 chat），按账号分开存
 * - 置顶两行：「添加微信朋友」（WeChatInviteRow）、「附近的人」（nearby/NearbyPeopleRow）
 * - 推荐的人（repositories.activity.getFollowSuggestions，服务端已排除已关注 / 拉黑 / 点过不再推荐的人）：
 *   头像 40 + 名字（认证 / PRO 徽章）+ 推荐理由一行，右边「聊天」小按钮（secondary，同类产品是灰底）；点行、点按钮都是找或建私信进聊天页，点头像进对方主页（2026-12-24 用户要求）
 * 游客（2026-12-19 用户要求游客也能进聊天页）：和登录用户一样显示，推荐的人按游客 id 拉（服务端只推热门）；
 *   「聊天」「附近的人」点了先弹登录，登录后接着做（「添加微信朋友」只是发下载链接，不用登录）。
 * 显示规则在 ChatScreen：会话列表的 ListFooterComponent，搜索框有字时不显示；下拉刷新时 refreshKey +1 重新拉。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ListRow } from '../../components/ListRow';
import { EmptyState } from '../../components/EmptyState';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { ChatTabIcon } from '../../components/icons/AppIcons';
import { VerifiedBadgeIcon } from '../../components/icons/AppIcons';
import { Skeleton } from '../../components/Skeleton';
import { getStorage } from '@quirk/core/storage';
import { repositories } from '@quirk/data';
import type { ActivityItem } from '@quirk/data/models/activity';
import { ACTION_CONTAINER_WIDTH_RATIO } from '../shared/ConnectionListItem';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { CHAT_AVATAR_SIZE } from './ChatAvatar';
import { requireSignIn } from '../../navigation/requireSignIn';
import { useOpenDirectChat } from './useOpenDirectChat';
import { WeChatInviteRow } from './WeChatInviteRow';
import { NearbyPeopleRow } from './nearby/NearbyPeopleRow';

const SKELETON_COUNT = 3;
const EMPTY_ICON_SIZE = 40;

// 暂停状态记在本机
const storage = getStorage('chat');
const pausedKey = (userId: string | null) => `recommendationsPaused:${userId ?? ''}`;

type Props = {
  /** 变了就重新拉（聊天页下拉刷新时 +1） */
  refreshKey: number;
  /** 当前账号，游客是游客 id（暂停状态按它存；变了（领到游客身份、登录）重新拉） */
  myUserId: string | null;
  /** 没有会话：最上面加空收件箱提示 */
  emptyInbox: boolean;
  onOpenUser: (userId: string) => void;
};

export function ChatRecommendations({ refreshKey, myUserId, emptyInbox, onOpenUser }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [paused, setPaused] = useState(() => storage.getBoolean(pausedKey(myUserId)) === true);
  const openDirectChat = useOpenDirectChat();
  const openChat = (userId: string) => requireSignIn(() => void openDirectChat(userId));

  useEffect(() => {
    if (paused) return;
    let active = true;
    repositories.activity
      .getFollowSuggestions()
      .then((list) => {
        if (active) setItems(list);
      })
      // 推荐失败不影响会话列表：当作没有推荐
      .catch(() => {
        if (active) setItems((prev) => prev ?? []);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, paused, myUserId]);

  const togglePaused = () => {
    const next = !paused;
    setPaused(next);
    storage.set(pausedKey(myUserId), next);
  };

  return (
    <View style={[styles.section, emptyInbox ? null : styles.sectionAfterList]}>
      {emptyInbox ? (
        <EmptyState
          inline
          icon={<ChatTabIcon size={EMPTY_ICON_SIZE} color={theme.colors.textPrimary} />}
          title={t('chat.emptyTitle')}
          description={t('chat.emptyDescription')}
          style={styles.emptyInbox}
        />
      ) : null}
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('chat.recommended')}</Text>
        <CustomPressable accessibilityRole="button" onPress={togglePaused} hitSlop={8}>
          <Text style={styles.pause}>{paused ? t('chat.resumeRecommendations') : t('chat.pauseRecommendations')}</Text>
        </CustomPressable>
      </View>
      <WeChatInviteRow />
      <NearbyPeopleRow />
      {paused ? null : items ? (
        items.map((item) => <RecommendedUserRow key={item.userId} item={item} onOpen={onOpenUser} onChat={openChat} />)
      ) : (
        <SkeletonRows />
      )}
    </View>
  );
}

function RecommendedUserRow({ item, onOpen, onChat }: { item: ActivityItem; onOpen: (userId: string) => void; onChat: (userId: string) => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const name = item.fullName || item.username;
  const description = item.descriptionText ?? t(item.description.key, item.description.params ?? {});

  return (
    <ListRow
      leading={
        <CustomPressable accessibilityRole="button" accessibilityLabel={t('chat.viewProfile')} hitSlop={8} onPress={() => onOpen(item.userId)}>
          <Avatar source={item.avatar} size="small" seed={item.userId} />
        </CustomPressable>
      }
      title={name}
      afterTitle={
        <>
          {item.isVerified ? <VerifiedBadgeIcon size={16} color={theme.colors.textTertiary} /> : null}
          {item.isPro ? <ProUserBadge /> : null}
        </>
      }
      subtitle={description}
      trailing={
        <View style={{ width: width * ACTION_CONTAINER_WIDTH_RATIO }}>
          <Button fullWidth size="small" variant="secondary" text={t('chat.chatAction')} onPress={() => onChat(item.userId)} />
        </View>
      }
      accessibilityLabel={`${name}, ${description}`}
      onPress={() => onChat(item.userId)}
    />
  );
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: SKELETON_COUNT }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton variant="circular" width={CHAT_AVATAR_SIZE} height={CHAT_AVATAR_SIZE} />
          <View style={[styles.text, styles.skeletonText]}>
            <Skeleton width={96} height={14} />
            <Skeleton width={148} height={12} />
          </View>
        </View>
      ))}
    </>
  );
}

// 行距 / 字号 / 颜色和 ConversationRow、WeChatInviteRow 一致；推荐区里行之间不画分割线（同类产品同样没有）
const styles = StyleSheet.create((theme) => ({
  section: { paddingBottom: theme.spacing.sm },
  emptyInbox: { paddingVertical: theme.spacing.xl },
  // 有会话时和最后一条会话隔开
  sectionAfterList: { paddingTop: theme.spacing.lg },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  pause: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  skeletonText: { gap: theme.spacing.xs },
}));
