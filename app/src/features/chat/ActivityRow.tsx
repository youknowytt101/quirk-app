/**
 * 【本版新增，2026-12-22 用户定】消息页最上面固定一行「动态」：关注、收藏、评论、提到你的通知。
 * 以前藏在首页侧边栏里，有新动态也没人看得到。样式同会话行（ConversationRow）；有未读时右边一个点，进动态页后清掉。
 * 游客也显示，点了先弹登录。
 */
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useActivityUnreadStore } from '@quirk/data/state/activityUnreadStore';
import { ListRow, ListRowIcon } from '../../components/ListRow';
import { BellIcon } from '../../components/icons/SvgIcons';
import { requireSignIn } from '../../navigation/requireSignIn';
import type { ChatStackParamList } from '../../navigation/types';

export function ActivityRow() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const hasUnread = useActivityUnreadStore((s) => s.hasUnread);

  return (
    <ListRow
      testID="chat.activity"
      leading={
        <ListRowIcon>
          <BellIcon size={20} color={theme.colors.textPrimary} />
        </ListRowIcon>
      }
      title={t('activity.title')}
      subtitle={t('activity.rowHint')}
      trailing={hasUnread ? <View style={styles.unreadDot} /> : null}
      onPress={() => requireSignIn(() => navigation.navigate('Activity'))}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  unreadDot: { width: 8, height: 8, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.unread },
}));
