/**
 * 主页的关注信息行（m3316 ProfileInfo 的 followInfo，2026-11-18 从 ProfileInfo 拆出来，认证主页大图里也用）。
 * - 头像叠放：components/AvatarStack（23 圆框里 miniPlus 20 头像、后一个左移 8，最多 3 个；2026-11-30 抽出来共用）
 * - 文字区左 8、上移 3、gap 4：「粉丝数 粉丝 · 关注数 正在关注」，计数 regular primary，标签 / 圆点 regular tertiary
 * - inverted（本版新增，认证主页大图上用）：计数白色、标签和圆点白色 70%
 * 整行点按 → onPress（进关注 / 粉丝列表）
 */
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { AvatarStack } from '../../components/AvatarStack';
import type { AvatarPreview } from '@quirk/data/models/profile';

type Props = {
  followerCount: number;
  followingCount: number;
  followerAvatars: AvatarPreview[];
  onPress: () => void;
  inverted?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function ProfileFollowStats({ followerCount, followingCount, followerAvatars, onPress, inverted = false, style }: Props) {
  const { t } = useTranslation();
  const countStyle = [styles.count, inverted && styles.countInverted];
  const labelStyle = [styles.label, inverted && styles.labelInverted];
  return (
    <Pressable accessibilityRole="button" style={[styles.row, style]} onPress={onPress}>
      <AvatarStack avatars={followerAvatars} />
      <View style={styles.textContainer}>
        <Text style={countStyle}>{followerCount}</Text>
        <Text style={labelStyle}>{t('profile.followersLabel', { count: followerCount })}</Text>
        <Text style={labelStyle}>·</Text>
        <Text style={countStyle}>{followingCount}</Text>
        <Text style={labelStyle}>{t('profile.followingLabel')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', alignItems: 'center' },
  textContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.xxs,
    marginLeft: theme.spacing.xs,
    marginTop: -3,
  },
  count: { ...theme.typography.subtext1, color: theme.colors.textPrimary },
  countInverted: { color: theme.colors.onMedia },
  label: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  labelInverted: { color: `${theme.colors.onMedia}B3` },
}));
