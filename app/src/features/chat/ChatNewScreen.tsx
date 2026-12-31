/**
 * 【本版新增】新消息页（路由 ChatNew；docs/CHAT_PLAN.md C7 第 3、4 项，设计语言见 CHAT_CHATPACK_ANALYSIS 6.5）。
 * - 页头 ScreenHeader「新消息」（分割线 ScreenHeader 自带）；下面搜索框（SearchInput）：空着时列出我关注的人（profile.getFollowing），
 *   输入后搜用户（search.searchUsers，300ms 防抖）。
 * - 两种模式（2026-11-24 用户定，Instagram 做法）：
 *   - 默认（私信）：行右侧没有勾选框，点一个人直接 openDirectChat 进私信。没输入时列表最上面一行「发起群聊」（GroupIcon），点了切到群聊模式。
 *   - 群聊模式：标题「发起群聊」，行右侧圆形勾选框；选中的人在搜索框下面排成一行可横滑的胶囊（头像 + 名字 + ×），点 × 取消；
 *     底部先填群名（可不填）→「创建群聊（N 人）」→ createGroupChat，至少选 2 人才能点。返回（页头 / 系统返回键）先退出群聊模式、清空已选。
 *   成功后用 replace 进聊天页（返回直接回会话列表）。人数上限 CHAT_MAX_GROUP_MEMBERS（含自己）。
 * - 加人模式（群设置「添加成员」进来，params.addToConversationId）：标题「添加成员」、已在群里的人不列出、
 *   人数按群现有人数算上限、一进来就是勾选模式、底部只有「添加（N）」，成功后返回群设置。
 * - 错误：私信有拉黑关系 CHAT_BLOCKED、拉群有人和我有拉黑关系 CHAT_MEMBER_BLOCKED、群满 CHAT_GROUP_FULL，其余通用失败。
 */
import { StackActions, useNavigation, useRoute, type NavigationProp, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, FlatList, ScrollView, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { LogoSpinner } from '../../components/LogoSpinner';
import { Divider } from '../../components/Divider';
import { LIST_ROW_TEXT_START, ListRow, ListRowIcon } from '../../components/ListRow';
import { EmptyState } from '../../components/EmptyState';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { CheckIcon, GroupIcon } from '../../components/icons/SvgIcons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SearchInput } from '../../components/SearchInput';
import { repositories, useCurrentUser } from '@quirk/data';
import { CHAT_MAX_GROUP_MEMBERS, ChatError } from '@quirk/data/models/chat';
import type { ImageSource } from '@quirk/data/models/content';
import type { ChatStackParamList } from '../../navigation/types';
import { addGroupChatMembers, createGroupChat, openDirectChat, useChatStore } from '@quirk/data/state/chatStore';
import { useToastStore } from '../../state/toastStore';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { AppTextInput } from '../../components/AppTextInput';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

type Person = { id: string; name: string; username: string; avatar: ImageSource | null; isPro: boolean };

const SEARCH_DEBOUNCE_MS = 300;
/** 已选的人头像（Avatar size small = 40）和上下留边 */
const SELECTED_AVATAR_SIZE = 40;
const SELECTED_AVATAR_INSET = 4;

export function ChatNewScreen() {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  useHideDynamicBar();
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const me = useCurrentUser();
  const addTo = useRoute<RouteProp<ChatStackParamList, 'ChatNew'>>().params?.addToConversationId ?? null;
  const addToConv = useChatStore((s) => (addTo ? (s.conversations.find((c) => c.id === addTo) ?? null) : null));
  // 加人模式：已在群里的人（不列出）和现有人数（算上限）
  const existingIds = addToConv ? addToConv.participants.map((p) => p.userId) : [];
  const existingKey = existingIds.join(',');
  const baseCount = addToConv ? addToConv.participants.length : 1;

  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Person[]>([]);
  const [groupName, setGroupName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // 勾选模式：加人模式一进来就是；新消息页点「发起群聊」才进
  const [groupMode, setGroupMode] = useState(!!addTo);
  const pickMode = !!addTo || groupMode;

  // 群聊模式下返回先退回私信模式（加人模式没有私信模式，照常离开）
  const exitGroupMode = useCallback(() => {
    setGroupMode(false);
    setSelected([]);
    setGroupName('');
  }, []);
  const onBack = useCallback(() => {
    if (!addTo && groupMode) exitGroupMode();
    else navigation.goBack();
  }, [addTo, groupMode, exitGroupMode, navigation]);
  useEffect(() => {
    if (addTo || !groupMode) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      exitGroupMode();
      return true;
    });
    return () => sub.remove();
  }, [addTo, groupMode, exitGroupMode]);

  // 空查询：我关注的人；有查询：搜用户（防抖，后到的旧请求丢弃）
  useEffect(() => {
    let cancelled = false;
    const term = query.trim();
    setLoading(true);
    const timer = setTimeout(
      () => {
        const load: Promise<Person[]> = term
          ? repositories.search
              .searchUsers(term, null)
              .then((page) => page.items.map((u) => ({ id: u.id, name: u.name, username: u.username, avatar: u.avatar ?? null, isPro: !!u.isPro })))
          : repositories.profile
              .getFollowing(null, '')
              .then((list) => list.map((u) => ({ id: u.id, name: u.name, username: u.username, avatar: u.avatar, isPro: !!u.isPro })));
        load
          .then((list) => {
            if (!cancelled) setPeople(list.filter((p) => p.id !== me?.id && !existingKey.split(',').includes(p.id)));
          })
          .catch(() => {
            if (!cancelled) setPeople([]);
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      term ? SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, me?.id, existingKey]);

  const isSelected = (id: string) => selected.some((p) => p.id === id);
  const toggle = useCallback(
    (person: Person) => {
      setSelected((list) => {
        if (list.some((p) => p.id === person.id)) return list.filter((p) => p.id !== person.id);
        if (baseCount + list.length >= CHAT_MAX_GROUP_MEMBERS) {
          useToastStore.getState().showError({ text: t('chat.groupFull', { count: CHAT_MAX_GROUP_MEMBERS }) });
          return list;
        }
        return [...list, person];
      });
    },
    [t, baseCount],
  );

  const showError = (e: unknown) => {
    const code = e instanceof ChatError ? e.code : null;
    const text =
      code === 'CHAT_BLOCKED'
        ? t('chat.errorBlocked')
        : code === 'CHAT_MEMBER_BLOCKED'
          ? t('chat.errorMemberBlocked')
          : code === 'CHAT_GROUP_FULL'
            ? t('chat.groupFull', { count: CHAT_MAX_GROUP_MEMBERS })
            : addTo
              ? t('chat.actionFailed')
              : t('chat.createFailed');
    useToastStore.getState().showError({ text });
  };

  // 私信模式：点人直接进私信
  const startDirect = async (person: Person) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const conv = await openDirectChat(person.id);
      navigation.dispatch(StackActions.replace('ChatThread', { conversationId: conv.id }));
    } catch (e) {
      showError(e);
      setSubmitting(false);
    }
  };

  const onSubmit = async () => {
    if (selected.length === 0 || submitting) return;
    if (!addTo && selected.length < 2) return;
    setSubmitting(true);
    try {
      if (addTo) {
        await addGroupChatMembers(
          addTo,
          selected.map((p) => p.id),
        );
        navigation.goBack();
        return;
      }
      const conv = await createGroupChat(
        groupName.trim() || null,
        selected.map((p) => p.id),
      );
      navigation.dispatch(StackActions.replace('ChatThread', { conversationId: conv.id }));
    } catch (e) {
      showError(e);
      setSubmitting(false);
    }
  };

  const renderItem = ({ item }: { item: Person }) => {
    const checked = isSelected(item.id);
    return (
      <ListRow
        leading={<Avatar source={item.avatar} size="small" seed={item.id} />}
        title={item.name || item.username}
        subtitle={
          <View style={styles.metaRow}>
            <Text style={styles.username} numberOfLines={1}>
              @{item.username}
            </Text>
            {item.isPro ? <ProUserBadge /> : null}
          </View>
        }
        trailing={
          pickMode ? (
            <View style={[styles.check, checked ? styles.checkOn : null]}>{checked ? <CheckIcon size={16} color={theme.colors.onAction} /> : null}</View>
          ) : null
        }
        accessibilityRole={pickMode ? 'checkbox' : 'button'}
        accessibilityState={pickMode ? { checked } : undefined}
        onPress={() => (pickMode ? toggle(item) : startDirect(item))}
      />
    );
  };

  // 私信模式、没输入时：列表最上面「发起群聊」，下面是「你关注的人」
  const listHeader = query.trim() ? undefined : (
    <View>
      {pickMode ? null : (
        <>
          <ListRow
            leading={
              <ListRowIcon>
                <GroupIcon size={24} color={theme.colors.textPrimary} />
              </ListRowIcon>
            }
            title={t('chat.newGroup')}
            onPress={() => setGroupMode(true)}
          />
          <Divider start={theme.spacing.md} end={theme.spacing.md} />
        </>
      )}
      {people.length > 0 ? <Text style={styles.sectionTitle}>{t('chat.suggested')}</Text> : null}
    </View>
  );

  const title = addTo ? t('chat.addMembers') : groupMode ? t('chat.newGroup') : t('chat.newMessage');

  return (
    <View style={styles.container}>
      <ScreenHeader title={title} onBack={onBack} backLabel={t('common.back')} />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={styles.searchBar}>
          <SearchInput value={query} onChangeText={setQuery} placeholder={t('chat.searchPeople')} />
        </View>
        {selected.length > 0 ? (
          <View style={styles.chipsWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
              contentContainerStyle={styles.chips}
              keyboardShouldPersistTaps="handled"
            >
              {selected.map((p) => (
                <CustomPressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('chat.removeSelected', { name: p.name || p.username })}
                  onPress={() => toggle(p)}
                  hitSlop={4}
                  style={styles.chip}
                >
                  <Avatar source={p.avatar} size="small" seed={p.id} />
                </CustomPressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
        {loading && people.length === 0 ? (
          <View style={styles.center}>
            <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
          </View>
        ) : (
          <FlatList
            ref={scrollToTopRef as never}
            data={people}
            keyExtractor={(p) => p.id}
            renderItem={renderItem}
            extraData={selected}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ItemSeparatorComponent={RowSeparator}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={<EmptyState inline description={t('chat.noPeople')} />}
            contentContainerStyle={styles.listContent}
          />
        )}
        {pickMode && selected.length > 0 ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, theme.spacing.sm) }]}>
            {addTo ? null : (
              <AppTextInput
                style={styles.groupName}
                value={groupName}
                onChangeText={setGroupName}
                placeholder={t('chat.groupNamePlaceholder')}
                placeholderTextColor={theme.colors.textTertiary}
                cursorColor={theme.colors.textPrimary}
                selectionColor={theme.colors.border}
                maxLength={60}
              />
            )}
            <Button
              fullWidth
              text={addTo ? t('chat.addCount', { count: selected.length }) : t('chat.createGroup', { count: selected.length + 1 })}
              loading={submitting}
              // 建群至少选 2 人（加上自己 3 人）；只选 1 人请回私信模式直接点
              disabled={!addTo && selected.length < 2}
              onPress={onSubmit}
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

function RowSeparator() {
  return <Divider start={LIST_ROW_TEXT_START} end={spacing.md} />;
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  flex: { flex: 1 },
  searchBar: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  // 横排不占剩余高度（不然父级 flex 列会把它撑高）。
  // 已选的人只显示头像（用户要求，2026-11-24）。容器高度按头像定（40 + 上下各 4），
  // 2026-11-24 真机曾被下面的列表盖住一截：ScrollView 默认 flexShrink 1，列内空间紧时会被压扁、横向 ScrollView 再把超出的裁掉
  // → 关掉收缩、给定高度，下边距放外层 View
  chipsWrap: { paddingBottom: theme.spacing.xs },
  chipsScroll: { flexGrow: 0, flexShrink: 0, height: SELECTED_AVATAR_SIZE + 2 * SELECTED_AVATAR_INSET },
  chips: { gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, alignItems: 'center' },
  chip: { width: SELECTED_AVATAR_SIZE, height: SELECTED_AVATAR_SIZE, borderRadius: SELECTED_AVATAR_SIZE / 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingBottom: theme.spacing.md },
  sectionTitle: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  username: { ...theme.typography.subtext1, color: theme.colors.textTertiary, flexShrink: 1 },
  check: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: theme.colors.actionPrimary, borderColor: theme.colors.actionPrimary },
  footer: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
  },
  groupName: {
    ...theme.typography.bodyMedium,
    height: 56,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
    color: theme.colors.textPrimary,
  },
}));
