/**
 * 对应m3316 ProfileInfo + m3317 ProfileInfoActionButtons（样式取自 ProfileInfoSkeleton 同名样式表）。
 * - 容器左右 16；头像 80（radius 40、0.5 描边 surfaceBorder）+ 名字区，间距 16、上边距 8；没头像时是默认头像（Avatar seed = 用户 id）
 * - 2026-12-22 用户要求加背景图（类似 X）：头像压在背景图下沿上、外圈 4 的页面底色，名字区挪到头像下面
 * - 名字 26/26 primary；名字区 gap 1
 * - 用户名行 = m2623 PremiumText（text "@username"、isPremium、containerStyle usernameRow、style username）：
 *   16/20 tertiary，单行 tail 截断；isPremium 时后面跟徽章（包一层 marginTop 1.5；gap 被 usernameRow 覆盖成 2）。
 *   参考版徽章是 VerifiedBadgeIcon；本版 isPremium = Pro 有效，2026-11-23 换成 PRO 实心胶囊，2026-11-25 用户定 Pro 即认证，
 *   统一成金色认证图标（features/pro ProUserBadge）。
 *   参考版这里不传 hasVerifiedProfile，所以认证主页不在这一行加认证标
 * - 关注信息：上边距 16；见 ProfileFollowStats（2026-11-18 拆出来，认证主页也用）
 * - 简介 + 网站（原 bioAndWebsite，marginTop 16；bio 或 websiteUrl 有一个才画）：
 *   bio large primary；网站 regular tertiary，显示原值，点了走 handleOpenUrl（normalizeUrl → 应用内浏览器）
 * - 操作按钮（原 actionButtonsContainer 上下左右 16）：row，gap 8
 *   自己：分享个人资料（primary，flex 1）+ 编辑个人资料（outline，flex 1）——2026-12-03 用户要求；
 *   发布入口只留底栏「+」（这一格 2026-12-02 曾是「添加」+「转发主页」）
 *   别人：一个整行按钮，m3317 按 state 取文案 / 样式：notFollowing「Follow」primary、following「Following」outline、
 *   blocked「Unblock」destructive（m3332 isBlockedByCurrentUser）；loading 时同时 disabled
 *   关注左边加一个「私信」按钮（outline，flex 1，和关注平分宽度；拉黑态不显示）——参考版没有，按用户要求新增，
 *   点击走 onMessagePress（聊天 C7 起：找或建私信，进聊天页）
 *   私信和关注中间是打赏（2026-12-24 用户定）：图标 + 文字的胶囊，三个平分宽度；这时社交图标换到下一行，免得把字挤没。
 *   收不了积分的（导入的作者）、拉黑的不出，社交图标照旧在同一行
 *   后面跟社交图标按钮（自己和别人都有）：m3315 getSocialLinks(profile, { exclude: ['website'] })，
 *   m3317 只取前 2 个（socialActions.slice(0, 2)），IconButton outline regular，图标 m3318 getSocialIcon 19、surfaceInverted
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { InstagramIcon, SpotifyIcon, TikTokIcon, XIcon } from '../../components/icons/SvgIcons';
import { FacebookIcon, QQIcon, TelegramIcon, YuniIcon } from '../../components/icons/SocialBrandIcons';
import { CreditsIcon } from '../../components/icons';
import { WeChatIcon } from '../../components/icons/WeChatIcon';
import type { ProfileDetails } from '@quirk/data';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { ProfileFollowStats } from './ProfileFollowStats';
import { getSocialLinks, type SocialLinkKey } from './socialLinks';

/** m3318 getSocialIcon（website → GlobeIcon 在主页头部被排除，不会用到） */
export const SOCIAL_ICONS = {
  instagram: InstagramIcon,
  twitter: XIcon,
  tiktok: TikTokIcon,
  spotify: SpotifyIcon,
  wechat: WeChatIcon,
  facebook: FacebookIcon,
  telegram: TelegramIcon,
  qq: QQIcon,
  yuni: YuniIcon,
} as const;
export const SOCIAL_LABELS = {
  instagram: 'Instagram',
  twitter: 'X',
  tiktok: 'TikTok',
  spotify: 'Spotify',
  wechat: 'WeChat',
  facebook: 'Facebook',
  telegram: 'Telegram',
  qq: 'QQ',
  yuni: 'Yuni',
} as const;

/** 头像外圈的宽 */
const AVATAR_RING = 4;

type Props = {
  profile: ProfileDetails;
  isMyProfile: boolean;
  followPending: boolean;
  /** 拉黑态（m3317 state 'blocked'） */
  isBlocked: boolean;
  onFollowsPress: () => void;
  onSharePress: () => void;
  onEditPress: () => void;
  onSocialPress: (key: SocialLinkKey) => void;
  onWebsitePress: () => void;
  onFollowPress: () => void;
  /** 别人主页的私信按钮（参考版没有，新增） */
  onMessagePress: () => void;
  onTipPress: () => void;
};

export function ProfileInfo({
  profile,
  isMyProfile,
  followPending,
  isBlocked,
  onFollowsPress,
  onSharePress,
  onEditPress,
  onSocialPress,
  onWebsitePress,
  onFollowPress,
  onMessagePress,
  onTipPress,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const socialActions = getSocialLinks(profile, { exclude: ['website'] }).slice(0, 2) as Exclude<SocialLinkKey, 'website'>[];

  const canTip = !isMyProfile && !isBlocked && profile.canReceiveCredits === true;
  const socialButtons = socialActions.map((key) => {
    const Icon = SOCIAL_ICONS[key];
    return (
      <IconButton
        key={key}
        variant="secondary"
        size="regular"
        accessibilityLabel={SOCIAL_LABELS[key]}
        onPress={() => onSocialPress(key)}
        Icon={<Icon size={20} color={theme.colors.textPrimary} />}
      />
    );
  });

  return (
    <View pointerEvents="box-none">
      <View style={styles.container} pointerEvents="box-none">
        <View style={styles.nameAndAvatar} pointerEvents="box-none">
          <View style={styles.avatar}>
            {/* 没头像时 Avatar 画默认头像（2026-11-26 前这里是浅底 + Logo） */}
            <Avatar size="large" source={profile.avatar} style={styles.avatarImage} seed={profile.id} />
          </View>
          <View style={styles.nameContainer} pointerEvents="box-none">
            <Text style={styles.name} numberOfLines={1}>
              {profile.name}
            </Text>
            <View style={styles.usernameRow} pointerEvents="box-none">
              <Text style={styles.username} numberOfLines={1} ellipsizeMode="tail">
                @{profile.username}
              </Text>
              {profile.isPremium ? (
                <View style={styles.badgeWrapper}>
                  <ProUserBadge />
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {profile.bio || profile.websiteUrl ? (
          <View style={styles.bioAndWebsite}>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            {profile.websiteUrl ? (
              <Text style={styles.website} onPress={onWebsitePress}>
                {profile.websiteUrl}
              </Text>
            ) : null}
          </View>
        ) : null}

        <ProfileFollowStats
          followerCount={profile.followerCount}
          followingCount={profile.followingCount}
          followerAvatars={profile.followerAvatars}
          onPress={onFollowsPress}
          style={styles.followInfo}
        />
      </View>

      <View style={styles.actionButtonsContainer} pointerEvents="box-none">
        <View style={styles.actionRow} pointerEvents="box-none">
          {isMyProfile ? (
            <>
              <Button text={t('profile.shareProfile')} variant="primary" size="regular" style={styles.followButton} onPress={onSharePress} />
              <Button text={t('profile.editProfile')} variant="secondary" size="regular" style={styles.followButton} onPress={onEditPress} />
            </>
          ) : (
            <>
              {isBlocked ? null : (
                <Button text={t('profile.message')} variant="secondary" size="regular" style={styles.followButton} onPress={onMessagePress} />
              )}
              {canTip ? (
                <Button
                  text={t('sendCredits.tip')}
                  leftIcon={<CreditsIcon size={20} color={theme.colors.textPrimary} />}
                  variant="secondary"
                  size="regular"
                  testID="profile.tip"
                  style={styles.followButton}
                  onPress={onTipPress}
                />
              ) : null}
              <Button
                text={isBlocked ? t('settings.unblock') : profile.isFollowed ? t('common.following') : t('common.follow')}
                variant={isBlocked ? 'destructive' : profile.isFollowed ? 'secondary' : 'primary'}
                size="regular"
                loading={followPending}
                disabled={followPending}
                style={styles.followButton}
                onPress={onFollowPress}
              />
            </>
          )}
          {canTip ? null : socialButtons}
        </View>
        {canTip && socialButtons.length > 0 ? (
          <View style={styles.actionRow} pointerEvents="box-none">
            {socialButtons}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { paddingHorizontal: theme.spacing.md, position: 'relative' },
  // 头像上半截压在背景图上（ProfileBanner 只占到头像顶边），外圈一道页面底色隔开；名字在头像下面（同 X）
  nameAndAvatar: { alignItems: 'flex-start', gap: theme.spacing.xs },
  avatar: {
    width: 80 + AVATAR_RING * 2,
    height: 80 + AVATAR_RING * 2,
    margin: -AVATAR_RING,
    borderRadius: 40 + AVATAR_RING,
    borderWidth: AVATAR_RING,
    borderColor: theme.colors.surfacePage,
    backgroundColor: theme.colors.surfacePage,
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 40 },
  nameContainer: { flexDirection: 'column', alignItems: 'flex-start', gap: theme.spacing.xxxs, alignSelf: 'stretch' },
  name: {
    ...theme.typography.title3,
    // 上下各收回 3，和头像、用户名的间距按 26 高排（2026-12-22）
    marginVertical: -3,
    color: theme.colors.textPrimary,
  },
  // m2623 PremiumText container { row, center, gap 3, minWidth 0, flexShrink 1 } 后叠 m3316 usernameRow { minHeight 20, gap 2 }
  usernameRow: { minHeight: 20, gap: theme.spacing.xxxs, flexDirection: 'row', alignItems: 'center', minWidth: 0, flexShrink: 1 },
  username: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    flexShrink: 1,
    minWidth: 0,
  },
  badgeWrapper: { marginTop: theme.spacing.xxxs },
  bioAndWebsite: { marginTop: theme.spacing.md },
  bio: { ...theme.typography.body, color: theme.colors.textPrimary },
  website: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  followInfo: { marginTop: theme.spacing.md },
  actionButtonsContainer: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  // 三个并排时长的语言（德语、越南语）也放得下
  followButton: { flex: 1, paddingHorizontal: theme.spacing.xs },
}));
