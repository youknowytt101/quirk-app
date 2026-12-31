/**
 * 合集页头里的子合集卡片（m3280 SubCluster）。
 * - clusterCategory：row、居中、gap xs、borderRadius md、padding xs、宽 = 屏宽 × 0.5；灰底、没有描边和阴影（DESIGN.md，参考版是白底加描边投影）
 * - 封面容器 size.lg(40) 方、radius sm、底色 elevated，图片铺满 radius xs（参考版带 blurhash 占位、transition 150）
 * - 名字 regularPlus primary；元素数 caption tertiary
 */
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import type { ProfileCollection } from '@quirk/data/models/profile';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { MOTION_DURATION } from '../../theme/motion';
import { concentricRadius } from '../../theme/radius';

export function SubClusterCard({ cluster, onPress }: { cluster: ProfileCollection; onPress: () => void }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={cluster.name} onPress={onPress} style={[styles.clusterCategory, { width: width * 0.5 }]}>
      <View style={styles.clusterCategoryImageContainer}>
        {cluster.cover ? (
          <Image source={gridThumbnailSource(cluster.cover)} style={styles.clusterCategoryImage} contentFit="cover" transition={MOTION_DURATION.base} />
        ) : null}
      </View>
      <View style={styles.texts}>
        <View style={styles.nameRow}>
          <Text style={styles.clusterCategoryName} numberOfLines={1}>
            {cluster.name}
          </Text>
        </View>
        <Text style={styles.clusterCategoryElementCount} numberOfLines={1}>
          {t('cluster.elementCount', { count: cluster.elementCount })}
        </Text>
      </View>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => {
  // 同心：缩略图贴着卡片的角，卡片圆角 md、内边距 xs
  const thumbRadius = concentricRadius(theme.borderRadius.md, theme.spacing.xs);
  return {
    clusterCategory: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
      borderRadius: theme.borderRadius.md,
      padding: theme.spacing.xs,
      backgroundColor: theme.colors.surfaceCard,
    },
    clusterCategoryImageContainer: {
      width: theme.size.lg,
      height: theme.size.lg,
      borderRadius: thumbRadius,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceControl,
    },
    clusterCategoryImage: { width: '100%', height: '100%', borderRadius: thumbRadius },
    texts: { flex: 1 },
    clusterCategoryName: { ...theme.typography.subtext1Bold, color: theme.colors.textPrimary, flexShrink: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center' },
    clusterCategoryElementCount: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  };
});
