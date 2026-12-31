/**
 * 分享面板底部那排操作按钮（m3137 ShareActionButton；从 ShareClusterSheet 抽出来，合集分享和画布分享共用）。
 *
 * - 按钮（m3137）：48 圆、文字 captionPlus tertiary、gap xs；Copy link（elevated 底）、Message（#2CD45E，发短信）、
 *   Share（elevated 底，调系统分享）。参考版还有 Instagram Stories（#E1306C），设计参考里没出现，这里不放
 * - 【本版专有，用户要求 2026-11-17】按钮顺序 Copy link / 下载 / 微信 / Message / Share：
 *   微信（#07C160 底）：没有微信 SDK，先复制链接（提示去微信粘贴）再用 weixin:// 打开微信，打不开提示未安装；
 *   下载（elevated 底）：调用方传 onDownload（截当前这张卡片存相册）
 * - 分享（2026-11-23 用户要求）：调用方传 onShare 时发卡片图片（expo-sharing 调系统分享面板，参考版也是导出卡片再分享），
 *   没传就发链接。复制链接 / 微信 / 短信发的是链接
 */
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Share, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import { DownloadIcon } from '../../components/icons';
import { LinkIcon, MessageFilledIcon, ShareIcon, WeChatIcon } from '../../components/icons/SvgIcons';
import { useToastStore } from '../../state/toastStore';
import { copyLink } from '../../utils/copyLink';

/** 短信正文的写法：iOS 只认 `sms:&body=` */
const SMS_BODY = Platform.OS === 'ios' ? 'sms:&body=' : 'sms:?body=';

export function ShareActionBar({ link, onDownload, onShare }: { link: string; onDownload: () => void; onShare?: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  const shareToWeChat = async () => {
    try {
      await copyLink(link, 'toast.wechatLinkCopied');
    } catch {
      useToastStore.getState().showError({ text: t('toast.copyLinkFailed') });
      return;
    }
    Linking.openURL('weixin://').catch(() => useToastStore.getState().showError({ text: t('toast.wechatUnavailable') }));
  };

  const actions = [
    {
      key: 'copy',
      label: t('common.copyLink'),
      variant: 'default' as const,
      icon: <LinkIcon size={24} color={theme.colors.textPrimary} />,
      onPress: () => copyLink(link).catch(() => useToastStore.getState().showError({ text: t('toast.copyLinkFailed') })),
    },
    {
      key: 'download',
      label: t('common.download'),
      variant: 'default' as const,
      icon: <DownloadIcon size={24} color={theme.colors.textPrimary} />,
      onPress: onDownload,
    },
    {
      key: 'wechat',
      label: t('common.wechat'),
      variant: 'wechat' as const,
      icon: <WeChatIcon size={24} color={theme.colors.onMedia} eyeColor={theme.colors.brandWechat} />,
      onPress: () => void shareToWeChat(),
    },
    {
      key: 'message',
      label: t('common.message'),
      variant: 'message' as const,
      icon: <MessageFilledIcon size={24} color={theme.colors.onMedia} />,
      onPress: () =>
        Linking.openURL(`${SMS_BODY}${encodeURIComponent(link)}`).catch(() => useToastStore.getState().showError({ text: t('toast.shareUnavailable') })),
    },
    {
      key: 'share',
      label: t('cluster.share'),
      variant: 'default' as const,
      icon: <ShareIcon size={24} color={theme.colors.textPrimary} />,
      onPress: onShare ?? (() => Share.share({ message: link }).catch(() => useToastStore.getState().showError({ text: t('toast.shareFailed') }))),
    },
  ];

  return (
    <View style={styles.actions}>
      {actions.map((a) => (
        <CustomPressable key={a.key} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} style={styles.action}>
          <View
            style={[styles.actionButton, a.variant === 'message' ? styles.actionMessage : a.variant === 'wechat' ? styles.actionWeChat : styles.actionDefault]}
          >
            {a.icon}
          </View>
          <Text style={styles.actionLabel}>{a.label}</Text>
        </CustomPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  actions: { flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.xl, paddingTop: theme.spacing.xs },
  action: { alignItems: 'center', gap: theme.spacing.xs },
  actionButton: { width: 48, height: 48, borderRadius: theme.borderRadius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  actionDefault: { backgroundColor: theme.colors.surfaceCard },
  actionMessage: { backgroundColor: '#2CD45E' },
  actionWeChat: { backgroundColor: theme.colors.brandWechat },
  actionLabel: { ...theme.typography.subtext2Medium, color: theme.colors.textTertiary },
}));
