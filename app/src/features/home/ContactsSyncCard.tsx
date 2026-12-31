/**
 * 首页 Following 顶部「寻找你的朋友」卡片（m3441 ContactsSyncCard）。
 *
 * props：{ state: 'notSynced' | 'synced', loading, onPrimaryPress, onHidePress }（参考版字段名原样）。
 * 文案按 state 取（原 _closure0_slot8）：
 * - notSynced：contactsSync.title / subtitle / primaryButton
 * - synced：contactsSync.syncedTitle / syncedSubtitle / syncedPrimaryButton
 * 布局（原 StyleSheet）：
 * - shadowWrapper：filter dropShadow shadows.raised
 * - card：minHeight 130、圆角 borderRadius.md、1px surfaceBorder 边、overflow hidden；
 *   底色深色主题 colors.surfaceCard，其余 colors.surfacePage
 * - content：paddingTop / Bottom / Left = spacing.lg，paddingRight 128（给右侧头像簇让位）
 * - textBlock gap 2；title typography.bodyBold + colors.textPrimary、subtitle typography.subtext1 + colors.textTertiary，都单行
 * - actions：row、居中、gap spacing.xs、marginTop spacing.md；
 *   主按钮 Button primary / small（loading、disabled = loading），隐藏按钮 Button outline / small「settings.hide」
 * - avatarCluster：absolute，right -15、bottom -37、113 × 125、scale 1.08，pointerEvents none
 * - avatarBubble：35 × 35、圆角 17.5；6 个头像（参考版资源 assets/contact-avatars/contact-avatar-1..6.png，m3442–m3447）
 *   按 { left, alignment top|bottom, offset } 摆位（原 _closure0_slot9）
 */
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button } from '../../components/Button';

export type ContactsSyncCardProps = {
  state: 'notSynced' | 'synced';
  loading: boolean;
  onPrimaryPress: () => void;
  onHidePress: () => void;
};

/** 原 _closure0_slot6 */
const AVATAR_SIZE = 35;
/** 原 _closure0_slot7（right / bottom 在字节码里是 4294967281 / 4294967259，即 -15 / -37） */
const AVATAR_CLUSTER = { right: -15, bottom: -37, width: 113, height: 125, scale: 1.08 };

/** 原 _closure0_slot8 */
const COPY = {
  notSynced: {
    titleKey: 'contactsSync.title',
    subtitleKey: 'contactsSync.subtitle',
    primaryButtonKey: 'contactsSync.primaryButton',
  },
  synced: {
    titleKey: 'contactsSync.syncedTitle',
    subtitleKey: 'contactsSync.syncedSubtitle',
    primaryButtonKey: 'contactsSync.syncedPrimaryButton',
  },
} as const;

/** 原 _closure0_slot9 */
/* eslint-disable @typescript-eslint/no-require-imports -- React Native 静态资源只能用 require 引入 */
const AVATARS = [
  { id: 'contact-avatar-1', alignment: 'top', offset: 0, left: 38, source: require('../../../assets/images/contact-avatars/contact-avatar-1.png') },
  { id: 'contact-avatar-2', alignment: 'top', offset: 22.5, left: 76, source: require('../../../assets/images/contact-avatars/contact-avatar-2.png') },
  { id: 'contact-avatar-3', alignment: 'bottom', offset: 22.5, left: 76, source: require('../../../assets/images/contact-avatars/contact-avatar-3.png') },
  { id: 'contact-avatar-4', alignment: 'bottom', offset: 0, left: 38, source: require('../../../assets/images/contact-avatars/contact-avatar-4.png') },
  { id: 'contact-avatar-5', alignment: 'bottom', offset: 22.5, left: 0, source: require('../../../assets/images/contact-avatars/contact-avatar-5.png') },
  { id: 'contact-avatar-6', alignment: 'top', offset: 22.5, left: 0, source: require('../../../assets/images/contact-avatars/contact-avatar-6.png') },
] as const;
/* eslint-enable @typescript-eslint/no-require-imports */

export function ContactsSyncCard({ state, loading, onPrimaryPress, onHidePress }: ContactsSyncCardProps) {
  const { t } = useTranslation();
  const copy = COPY[state];

  return (
    <View style={styles.card}>
      <View style={styles.content}>
        <View style={styles.textBlock}>
          <Text numberOfLines={1} style={styles.title}>
            {t(copy.titleKey)}
          </Text>
          <Text numberOfLines={1} style={styles.subtitle}>
            {t(copy.subtitleKey)}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button variant="primary" size="small" text={t(copy.primaryButtonKey)} loading={loading} disabled={loading} onPress={onPrimaryPress} />
          <Button variant="secondary" size="small" text={t('settings.hide')} disabled={loading} onPress={onHidePress} />
        </View>
      </View>
      <View pointerEvents="none" style={styles.avatarCluster}>
        {AVATARS.map((avatar) => (
          <Image
            key={avatar.id}
            source={avatar.source}
            style={[styles.avatarBubble, { left: avatar.left }, avatar.alignment === 'top' ? { top: avatar.offset } : { bottom: avatar.offset }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: {
    minHeight: 130,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
    overflow: 'hidden',
  },
  content: {
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
    paddingLeft: theme.spacing.lg,
    paddingRight: 128,
  },
  textBlock: { gap: theme.spacing.xxxs },
  title: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  subtitle: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    marginTop: theme.spacing.md,
  },
  avatarCluster: {
    position: 'absolute',
    right: AVATAR_CLUSTER.right,
    bottom: AVATAR_CLUSTER.bottom,
    width: AVATAR_CLUSTER.width,
    height: AVATAR_CLUSTER.height,
    transform: [{ scale: AVATAR_CLUSTER.scale }],
  },
  avatarBubble: {
    position: 'absolute',
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
}));
