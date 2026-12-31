/**
 * 消息（Chat）标签根页（路由 ChatRoot）。本版自有页面，参考版没有：2026-11-17 底栏原探索位改成消息。
 * 顶栏（2026-11-23 用户要求）：和首页 / 商城共用 TabTitleHeader——中间标题 CHAT（同 QUIRK 全大写，不翻译；商城 11-25 改成 Quirk Club）；
 * 没有分类栏。顶栏 2026-12-19 起随滚动收起（用户要求，同首页 / 探索 / 搜索）：标题行 + 搜索副栏 + 状态栏那段整块收走（collapseStatusBar），
 * 收起距离 = 量到的整块顶栏高；点顶栏空白处 / 收起后状态栏下面的感应带回顶（state/scrollToTop）。下拉刷新的圈从顶栏下沿长出来（indicatorTopInset）。
 * 2026-12-02 用户要求：左上角换成三道杠（开左边栏，四个底栏主页面一致），原来左上角的「新消息」加号挪到右侧（endAccessory），
 * 替掉原来的动态闪电按钮——动态当时改从左边栏进，12-22 搬回这一页（见下）。
 * 聊天 C7 第 1 项（docs/CHAT_PLAN.md）：会话列表（state/chatStore，下拉刷新、到底翻页）、空态。
 * 副栏（2026-11-23 用户要求）：标题行下面一条搜索框（SearchInput，高 SEARCH_BAR_HEIGHT 40——2026-11-29 用户要求和搜索页顶部输入框同高；
 *   11-23 试过压到和首页分类栏同高 30，用户要求撤回），按会话标题 / 成员名在已加载的会话里本地筛；
 * 标题行、副栏都没有分割线（2026-11-24 用户要求去掉所有标题栏 / 副标题栏的分割线（11-23 加的））；会话行之间有分割线（从文字起始处开始）。
 * 行样式见 ConversationRow。点行进聊天页 ChatThread。左滑出「已读」/「删除」（2026-12-07，ConversationSwipeRow）。
 * C9：有关键字时会话下面再接一组「消息」（ChatMessageSearchResults，服务端搜），点了进聊天页并跳到那条。
 * 2026-12-03：会话列表最底部固定一行「添加微信朋友」（WeChatInviteRow），搜索时不显示；没有会话时放在第一行（会话行的位置，2026-12-04），空态在下面。
 * 2026-12-06：「添加微信朋友」下面再一行「附近的人」（nearby/NearbyPeopleRow），显示规则同上。
 * 2026-12-09 用户要求加回「你可能感兴趣的人」横滑推荐卡片（ChatSuggestedUsers，12-02 删过），放在顶部：会话列表 ListHeaderComponent，
 *   有关键字时不显示；没有会话时放在空态最上面（「添加微信朋友」上面）；下拉刷新时一起重新拉。
 * 2026-12-17 用户要求（排版参考同类产品聊天页）：横滑卡片删掉，换成会话列表下面的「推荐」一列（ChatRecommendations）：
 *   标题「推荐」+ 右边「暂停」，置顶「添加微信朋友」「附近的人」，下面是推荐的人（会话行样式、右边「聊天」）；
 *   没有会话时这一列最上面是空收件箱提示（「你的收件箱为空 / 你的对话会显示在这里」），原来的整页空态和「新消息」按钮去掉。
 *   有没有会话都是同一个列表（列表尾部放这一列），空的时候也能下拉刷新；搜索时不显示。
 * 2026-12-19 用户要求游客点底栏消息格也直接进这一页（不再先弹登录），页面上不放登录按钮：游客不拉会话 / 动态未读（按空收件箱显示），
 *   推荐的人按游客 id 照常拉；右上角「新消息」、推荐里的「聊天」「附近的人」点了才弹登录（ChatRecommendations），登录后接着做。
 * 2026-12-22 用户定：动态从首页侧边栏搬到这一页，固定在会话列表最上面一行（ActivityRow），搜索时不显示；未读在主界面就开始拉（activityUnreadStore），
 *   底栏消息格上也有点（ChatTabBadgeIcon）。
 */
import { useIsFocused, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { LIST_ROW_TEXT_START } from '../../components/ListRow';
import { Divider } from '../../components/Divider';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { HEADER_SCROLL_EVENT_THROTTLE, useCollapsibleHeader, useCollapsibleHeaderList } from '../../components/collapsibleHeader';
import { PlusIcon } from '../../components/icons/SvgIcons';
import { SafeAreaView } from '../../components/SafeAreaView';
import { SearchInput } from '../../components/SearchInput';
import { TabTitleHeader } from '../../components/TabTitleHeader';
import { useTabListReselect } from '../../state/tabReselect';
import { useCurrentUser } from '@quirk/data';
import { useIsSignedIn, useViewerId } from '@quirk/data/state/session';
import { requireSignIn } from '../../navigation/requireSignIn';
import type { ChatConversation } from '@quirk/data/models/chat';
import type { ChatStackParamList } from '../../navigation/types';
import { refreshActivityUnread } from '@quirk/data/state/activityUnreadStore';
import { loadMoreConversations, refreshConversations, typingUserIds, useChatStore } from '@quirk/data/state/chatStore';
import { getBarReservedSpace, HEADER_ICON_SIZE } from '../../theme/barConstants';
import { openHomeDrawer, useDrawerSwipeTarget } from '../home/HomeDrawerLayout';
import { ActivityRow } from './ActivityRow';
import { ChatMessageSearchResults } from './ChatMessageSearchResults';
import { ChatRecommendations } from './ChatRecommendations';
import { conversationTitle, ConversationRow } from './ConversationRow';
import { ConversationSwipeRow } from './ConversationSwipeRow';

// 必须是 Reanimated 的 FlatList：CustomRefreshControl 给的 onScroll 是 useAnimatedScrollHandler（对象，不是函数），
// 用 react-native 自带的 Animated.FlatList 一滚动就 "TypeError: Object is not a function"（2026-11-24 release 包上滑白屏闪退）
const AnimatedFlatList = Animated.FlatList<ChatConversation>;

export function ChatScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();
  const signedIn = useIsSignedIn();
  // 推荐的人按它拉：登录用户 id，游客是游客 id
  const viewerId = useViewerId();
  // 没有横滑分栏，这一页在前台时右滑就带出左边栏（2026-12-02 用户要求）
  useDrawerSwipeTarget('chat', useIsFocused());
  const [headerHeight, setHeaderHeight] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const conversations = useChatStore((s) => s.conversations);
  // 游客没有会话可拉，直接按空列表显示
  const loaded = useChatStore((s) => s.conversationsLoaded) || !signedIn;
  const typing = useChatStore((s) => s.typing);
  const [query, setQuery] = useState('');
  const [suggestionsKey, setSuggestionsKey] = useState(0);

  // 本地筛：会话标题或任一成员的名字 / 用户名包含关键字（不分大小写）
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        conversationTitle(c, me?.id ?? null, t)
          .toLowerCase()
          .includes(q) || c.participants.some((p) => p.userId !== me?.id && [p.user?.name, p.user?.username].some((x) => x?.toLowerCase().includes(q))),
    );
  }, [conversations, query, me?.id, t]);

  useEffect(() => {
    if (signedIn) refreshConversations();
  }, [signedIn]);

  // 下拉刷新：列表刷新完成（conversations 引用变了）就收起
  useEffect(() => {
    setRefreshing(false);
  }, [conversations]);
  const onRefresh = useCallback(() => {
    // 游客只重拉推荐（会话列表不会变，不转指示器：它等会话列表刷新完才收起）
    if (!signedIn) {
      setSuggestionsKey((k) => k + 1);
      return;
    }
    setRefreshing(true);
    refreshConversations();
    refreshActivityUnread();
    setSuggestionsKey((k) => k + 1);
  }, [signedIn]);

  // 底栏消息格重复点：不在顶部回顶，在顶部刷新（同首页 / 探索，2026-12-18 用户要求）
  const reselect = useTabListReselect({ pagerActive: true, refresh: onRefresh });
  // 顶栏随滚动收起（见文件头）：整块（含状态栏那段）收走
  const { headerChrome, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(headerHeight, CHAT_LIST_ID);
  const { scrollHandler, onContentSizeChange } = useCollapsibleHeaderList(headerChrome, CHAT_LIST_ID, reselect.listRef);

  const openConversation = useCallback((conversationId: string) => navigation.navigate('ChatThread', { conversationId }), [navigation]);
  const newMessage = useCallback(() => requireSignIn(() => navigation.navigate('ChatNew')), [navigation]);
  const openUser = useCallback((userId: string) => navigation.navigate('Profile', { userId }), [navigation]);

  const typingLabel = (c: ChatConversation): string | null => {
    const ids = typingUserIds({ typing }, c.id);
    if (ids.length === 0) return null;
    if (c.kind === 'direct') return '';
    const p = c.participants.find((x) => x.userId === ids[0]);
    return p?.user?.name || p?.user?.username || '';
  };

  const empty = loaded && conversations.length === 0;
  // 没有会话时搜索框不显示，留着的关键字要清掉，不然列表尾部一直是搜索结果
  useEffect(() => {
    if (empty) setQuery('');
  }, [empty]);
  const searching = query.trim().length > 0;

  return (
    // 状态栏高度由 TabTitleHeader 自己补（topInset），SafeAreaView 不加 top
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <CustomRefreshControl
        isRefreshing={refreshing}
        onRefresh={onRefresh}
        onScroll={scrollHandler}
        scrollY={reselect.scrollY}
        indicatorTopInset={headerHeight}
      >
        {({ onScroll }) => (
          <AnimatedFlatList
            ref={reselect.listRef as never}
            data={filtered}
            keyExtractor={(c) => c.id}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            onEndReached={loadMoreConversations}
            onEndReachedThreshold={0.5}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ItemSeparatorComponent={RowSeparator}
            // 动态固定在最上面（搜索时不显示）
            ListHeaderComponent={searching ? undefined : <ActivityRow />}
            ListEmptyComponent={searching ? <Text style={styles.noResults}>{t('chat.noSearchResults')}</Text> : undefined}
            ListFooterComponent={
              searching ? (
                <ChatMessageSearchResults
                  query={query}
                  myUserId={me?.id ?? null}
                  onOpen={(conversationId, messageId) => navigation.navigate('ChatThread', { conversationId, messageId })}
                />
              ) : loaded ? (
                // 列表第一页还没回来时不显示，免得先顶在最上面（2026-12-03 起「添加微信朋友」同样的规矩）
                <ChatRecommendations refreshKey={suggestionsKey} myUserId={viewerId} emptyInbox={empty} onOpenUser={openUser} />
              ) : undefined
            }
            contentContainerStyle={{
              paddingTop: headerHeight,
              paddingBottom: Math.max(insets.bottom + theme.spacing.xxxl, getBarReservedSpace(insets.bottom)),
            }}
            renderItem={({ item }) => (
              <ConversationSwipeRow conversation={item}>
                <ConversationRow
                  conversation={item}
                  myUserId={me?.id ?? null}
                  typingName={typingLabel(item)}
                  onPress={openConversation}
                  onOpenUser={openUser}
                />
              </ConversationSwipeRow>
            )}
          />
        )}
      </CustomRefreshControl>
      <TabTitleHeader
        title="CHAT"
        topInset={insets.top}
        collapseStatusBar
        rootStyle={rootStyle}
        contentStyle={contentStyle}
        collapsed={collapsed}
        onRevealHeader={revealHeader}
        // 左上角三道杠：开左边栏（同首页，2026-12-02 用户要求四个主页面一致）
        onMenuPress={openHomeDrawer}
        endAccessory={
          <HeaderIconButton
            accessibilityLabel={t('chat.newMessage')}
            onPress={newMessage}
            Icon={<PlusIcon color={theme.colors.textPrimary} size={HEADER_ICON_SIZE} />}
          />
        }
        onLayout={setHeaderHeight}
      >
        {/* 副栏：没有会话（空态）时不显示 */}
        {empty ? null : (
          <View style={styles.subBar}>
            <SearchInput value={query} onChangeText={setQuery} />
          </View>
        )}
      </TabTitleHeader>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  subBar: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  noResults: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    paddingTop: theme.spacing.xl,
  },
}));

/** 会话列表在顶栏收起逻辑里的 id（只有这一条） */
const CHAT_LIST_ID = 'list:chat';

function RowSeparator() {
  return <Divider start={LIST_ROW_TEXT_START} end={spacing.md} />;
}
