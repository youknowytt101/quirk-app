/**
 * 【本版新增，2026-12-03 用户要求】会话列表最底部固定一行「添加微信朋友」：样式和会话行（ConversationRow）一样——
 * 左边 40 的圆形头像位（微信绿底 + 白色微信标志），标题 + 一行说明，右边一个「添加」小按钮（同关注列表的行内按钮：small / primary）。
 * 点行或按钮：把左边栏「邀请好友」的下载文案（drawer.inviteMessage + DOWNLOAD_URL）直接发进微信的「发送给朋友」选人页，
 * 用户在微信里选好友或群聊。没有微信 SDK，用显式 Intent（ACTION_SEND text/plain → com.tencent.mm 的 ShareImgUI），
 * 不经过系统分享面板；没装微信（找不到这个 Activity）提示 toast.wechatUnavailable。
 * iOS 不能直接打开微信的选人页，用系统分享面板（装了微信，面板里就有它）。
 * 显示规则在 ChatScreen（12-17 以前）：有会话时在列表最后、没有会话时在空态下面，搜索框有字时不显示。
 * 2026-12-17 起挪进聊天页的「推荐」一列（ChatRecommendations），置顶第一行。
 */
import { startActivityAsync } from 'expo-intent-launcher';
import { useTranslation } from 'react-i18next';
import { Platform, Share, View, useWindowDimensions } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ListRow } from '../../components/ListRow';
import { Button } from '../../components/Button';
import { WeChatIcon } from '../../components/icons/SvgIcons';
import { DOWNLOAD_URL } from '@quirk/core/links';
import { fixedColors } from '@quirk/tokens/tokens';
import { useToastStore } from '../../state/toastStore';
import { ACTION_CONTAINER_WIDTH_RATIO } from '../shared/ConnectionListItem';
import { CHAT_AVATAR_SIZE } from './ChatAvatar';

const WECHAT_PACKAGE = 'com.tencent.mm';
/** 微信接收系统分享的「发送给朋友」页：进去就是选好友 / 群聊 */
const WECHAT_SHARE_ACTIVITY = 'com.tencent.mm.ui.tools.ShareImgUI';

async function sendToWeChat(text: string, unavailable: string) {
  if (Platform.OS !== 'android') {
    await Share.share({ message: text }).catch(() => {});
    return;
  }
  try {
    await startActivityAsync('android.intent.action.SEND', {
      packageName: WECHAT_PACKAGE,
      className: WECHAT_SHARE_ACTIVITY,
      type: 'text/plain',
      extra: { 'android.intent.extra.TEXT': text },
    });
  } catch {
    useToastStore.getState().showError({ text: unavailable });
  }
}

export function WeChatInviteRow() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const onPress = () => void sendToWeChat(t('drawer.inviteMessage', { url: DOWNLOAD_URL }), t('toast.wechatUnavailable'));

  return (
    <ListRow
      leading={
        <View style={styles.avatar}>
          <WeChatIcon size={24} color={fixedColors.onMedia} eyeColor={fixedColors.brandWechat} />
        </View>
      }
      title={t('chat.addWeChatFriends')}
      subtitle={t('chat.addWeChatFriendsHint')}
      trailing={
        <View style={{ width: width * ACTION_CONTAINER_WIDTH_RATIO }}>
          <Button fullWidth size="small" variant="primary" text={t('chat.addWeChatFriendsAction')} onPress={onPress} />
        </View>
      }
      onPress={onPress}
    />
  );
}

// 行距 / 字号 / 颜色和 ConversationRow 一致
const styles = StyleSheet.create((theme) => ({
  avatar: {
    width: CHAT_AVATAR_SIZE,
    height: CHAT_AVATAR_SIZE,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.brandWechat,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
