/**
 * 合集详情页的标题区（m3278 UserClusterHeader）。
 * - headerContainer：居中、paddingTop 16
 * - 标题 headerTitleRoot：typography.title3、marginBottom 4
 * - 副标题行 headerSubtitleRow：row、居中、gap 4；"@owner" 可点，后面是 "· N elements"，
 *   都是 typography.subtext1 tertiary
 * - 头像行 avatarRow：row、marginVertical 20；头像 32×32、1.5 白边、圆。
 *   参考版是作者 + 协作者叠放（第二个起 marginLeft -12）再加邀请按钮；本版去掉协作者（2026-11-18 用户要求），只剩作者头像
 * - KI-46（参考版 @spaces「The Living Room Bench」实测 + m3278 取证）：
 *   · "@owner" 是 m2623 PremiumText，hasVerifiedProfile ← owner.verifiedProfile，作者是认证主页时后面带认证标
 *   · 非作者：头像行下方 followButtonContainer { marginBottom spacing.xxxl } 里一个 Button，
 *     未关注 primary「Follow」/ 已关注 outline「Following」，useOptimisticToggle 乐观切换，
 *     成功 / 失败 toast：toast.clusterFollowed / clusterUnfollowed / clusterFollowFailed / clusterUnfollowFailed
 * - Follow 按钮 loading / disabled 都取 useFollowClusterMutation 的 pending（m3278 Button props）。
 *   m3278 样式表里的 skeletonHeader / skeletonTitle / skeletonAvatarRow / skeletonDescription / skeletonButton 全模块无引用（死样式），不做
 * - 子合集（KI-38，m3278 subClusters.items → 横向 FlatList，contentContainerStyle gap xs / marginBottom md /
 *   paddingHorizontal md；只有 1 个时 loneSubClusterContainer flexGrow 1 居中）；卡片见 SubClusterCard（m3280）
 * - 子合集页（原 Routes.SUB_CLUSTER，params 带 parentClusterName / subClusterName）标题换成面包屑 breadcrumbRow：
 *   「父合集」（link，headingMedium tertiary）+「 / 」+「子合集」（headingMedium primary、flexShrink 1，单行）
 *
 * 2026-11-18 本版加的标价行、购买按钮随 2026-11-21 去掉付费删除。
 */
import { ensureSignedIn } from '../../navigation/requireSignIn';
import { ClusterDescription } from './ClusterDescription';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { VerifiedBadgeIcon } from '../../components/icons/AppIcons';
import { repositories } from '@quirk/data';
import type { ClusterDetails } from '@quirk/data/models/cluster';
import type { ProfileCollection } from '@quirk/data/models/profile';
import { useToastStore } from '../../state/toastStore';
import { SubClusterCard } from './SubClusterCard';

/** m3278 avatarColumn */
const AVATAR_SIZE = 32;

export function UserClusterHeader({
  cluster,
  onOwnerPress,
  parentClusterName,
  onParentPress,
  onSubClusterPress,
  subClusters = [],
}: {
  cluster: ClusterDetails;
  /** 子合集（m3278 读 ClusterDetails 的 subClusters.items；S4 起由 useCluster 给，不再单独拉） */
  subClusters?: ProfileCollection[];
  onOwnerPress: () => void;
  /** 子合集页：父合集名（有它就画面包屑） */
  parentClusterName?: string;
  onParentPress?: () => void;
  onSubClusterPress?: (sub: ProfileCollection) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // 关注按钮只给非作者（参考版还排除协作者，本版已去掉协作者）
  const showFollow = !cluster.canEdit;
  const [followed, setFollowed] = useState(cluster.isFollowed ?? false);
  const [followPending, setFollowPending] = useState(false);
  useEffect(() => setFollowed(cluster.isFollowed ?? false), [cluster.id, cluster.isFollowed]);
  const toggleFollow = () => {
    // 关注要登录（2026-12-13 游客浏览）；登录后不自动重做：关注状态按账号视角重新取（自己、已关注、拉黑关系都可能变了），由用户再点
    if (!ensureSignedIn()) return;
    const next = !followed;
    setFollowed(next);
    setFollowPending(true);
    repositories.cluster
      .setFollowing(cluster.id, next)
      .then(() => useToastStore.getState().showSuccess({ text: t(next ? 'toast.clusterFollowed' : 'toast.clusterUnfollowed') }))
      .catch(() => {
        setFollowed(!next);
        useToastStore.getState().showError({ text: t(next ? 'toast.clusterFollowFailed' : 'toast.clusterUnfollowFailed') });
      })
      .finally(() => setFollowPending(false));
  };

  return (
    <View style={styles.headerContainer}>
      {parentClusterName != null ? (
        <View style={styles.breadcrumbRow}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={parentClusterName}
            disabled={onParentPress == null}
            onPress={onParentPress}
            style={styles.breadcrumbSegment}
          >
            <Text style={[styles.headerTitleNested, styles.parentClusterText]} numberOfLines={1}>
              {parentClusterName}
            </Text>
          </Pressable>
          <Text style={[styles.headerTitleNested, styles.parentClusterText]}>{' / '}</Text>
          <Text style={[styles.headerTitleNested, styles.breadcrumbSegment]} numberOfLines={1}>
            {cluster.name}
          </Text>
        </View>
      ) : (
        <Text style={styles.headerTitleRoot}>{cluster.name}</Text>
      )}

      <View style={styles.headerSubtitleRow}>
        <CustomPressable accessibilityRole="button" accessibilityLabel={`@${cluster.ownerUsername}`} onPress={onOwnerPress}>
          <View style={styles.premiumContainer}>
            <Text style={styles.headerSubtitle}>@{cluster.ownerUsername}</Text>
            {cluster.ownerVerified ? (
              <View style={styles.badgeWrapper}>
                <VerifiedBadgeIcon color={theme.colors.textTertiary} />
              </View>
            ) : null}
          </View>
        </CustomPressable>
        <Text style={styles.headerSubtitle}>· {t('cluster.elementCount', { count: cluster.elementCount })}</Text>
      </View>

      {/* 本版（2026-11-18 用户要求去掉协作者）：参考版头像行是作者 + 协作者 + 邀请按钮，现只剩作者头像，点了进作者主页 */}
      <View style={styles.avatarRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`@${cluster.ownerUsername}`} onPress={onOwnerPress} style={styles.avatarColumn}>
          {cluster.ownerAvatar ? <Image source={cluster.ownerAvatar} style={styles.avatarImage} /> : null}
        </Pressable>
      </View>
      {/* m3278：header 里 [ClusterDescription（描述非空才挂）, followButtonContainer] */}
      {cluster.description.trim() ? <ClusterDescription text={cluster.description.trim()} /> : null}
      {showFollow ? (
        <View style={styles.followButtonContainer}>
          <Button
            text={followed ? t('common.following') : t('common.follow')}
            variant={followed ? 'secondary' : 'primary'}
            onPress={toggleFollow}
            loading={followPending}
            disabled={followPending}
          />
        </View>
      ) : null}
      {subClusters.length > 0 ? (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.subClusterList}
          contentContainerStyle={[styles.contentContainerStyle, subClusters.length === 1 ? styles.loneSubClusterContainer : null]}
          data={subClusters}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <SubClusterCard cluster={item} onPress={() => onSubClusterPress?.(item)} />}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  headerContainer: {
    alignItems: 'center',
    paddingTop: theme.spacing.md,
    // 参考版网格第一行上方还有 gap / 2 = 6（BaseFlashList 的格子四周各 6），对过截图 43：头像行底 612 → 首图 682
    paddingBottom: theme.spacing.iconGap,
  },
  headerTitleRoot: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xxs,
  },
  // m3278 breadcrumbRow / breadcrumbSegment / headerTitleNested / parentClusterText
  breadcrumbRow: { flexDirection: 'row', alignItems: 'center' },
  breadcrumbSegment: { flexShrink: 1 },
  headerTitleNested: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.xxs,
  },
  parentClusterText: { color: theme.colors.textTertiary },
  // m3278 contentContainerStyle / loneSubClusterContainer
  subClusterList: { alignSelf: 'stretch' },
  contentContainerStyle: { gap: theme.spacing.xs, marginBottom: theme.spacing.md, paddingHorizontal: theme.spacing.md },
  loneSubClusterContainer: { flexGrow: 1, justifyContent: 'center' },
  // m2623 PremiumText：文字 + 认证标（gap 3，标往下 1.5）
  premiumContainer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  badgeWrapper: { marginTop: theme.spacing.xxxs },
  // m3278 followButtonContainer
  followButtonContainer: { marginBottom: theme.spacing.xxxl, flexDirection: 'row', gap: theme.spacing.sm },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  headerSubtitle: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
  },
  avatarRow: {
    flexDirection: 'row',
    marginVertical: theme.spacing.lg,
  },
  avatarColumn: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: theme.colors.surfacePage,
    borderRadius: theme.borderRadius.full,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
}));
