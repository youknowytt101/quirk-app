/**
 * 对应m3218 FeaturedCollectionCard + m3219 FeaturedCollectionCardContent + m3220 ImageSlot + m2623 PremiumText。
 * 常量取自m3217：卡片高 180、图片区高 136、最大宽 252、footer 上内边距 8、
 * 标题行高 16 / 下边距 2、副标题行高 18。
 * 图片区：3 张并排、间距 2、radius 16、hairline 描边，外层 0 4px 22px rgba(0,0,0,.06) 阴影。
 * 副标题："@用户名" + 认证徽章（tertiary，上移 1.5，间距 3）+ "· N Elements"。
 */
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { VerifiedBadgeIcon } from '../../../components/icons/AppIcons';
import type { FeaturedCollection } from '@quirk/data';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { MOTION_DURATION } from '../../../theme/motion';

export const FEATURED_CARD_HEIGHT = 180;
export const FEATURED_CARD_IMAGE_HEIGHT = 136;
export const FEATURED_CARD_MAX_WIDTH = 252;
const FEATURED_CARD_FOOTER_TOP_PADDING = 8;
const FEATURED_CARD_TITLE_BOTTOM_MARGIN = 2;

type Props = {
  collection: FeaturedCollection;
  cardWidth: number;
  onPress: () => void;
};

export function FeaturedCollectionCard({ collection, cardWidth, onPress }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  return (
    <CustomPressable onPress={onPress}>
      <View style={[styles.container, { width: cardWidth, height: FEATURED_CARD_HEIGHT }]}>
        <View style={styles.imagesGrid}>
          {collection.images.slice(0, 3).map((image, index) => (
            <View key={index} style={styles.imageSlot}>
              <Image source={gridThumbnailSource(image)} style={styles.imageWrapper} contentFit="cover" transition={MOTION_DURATION.base} />
            </View>
          ))}
        </View>
        <View style={styles.footer}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>
              {collection.title}
            </Text>
          </View>
          <View style={styles.subtitleRow}>
            <View style={styles.premiumContainer}>
              <Text style={[styles.subtitle, styles.premiumText]} numberOfLines={1} ellipsizeMode="tail">
                @{collection.username}
              </Text>
              {collection.hasVerifiedProfile ? (
                <View style={styles.badgeWrapper}>
                  <VerifiedBadgeIcon color={theme.colors.textTertiary} />
                </View>
              ) : null}
              <Text style={styles.subtitle} numberOfLines={1}>
                · {collection.elementCount} {t('common.elements')}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { backgroundColor: theme.colors.surfacePage },
  imagesGrid: {
    flexDirection: 'row',
    height: FEATURED_CARD_IMAGE_HEIGHT,
    overflow: 'hidden',
    gap: theme.spacing.xxxs,
    borderRadius: theme.borderRadius.md,
  },
  imageSlot: { flex: 1 },
  imageWrapper: { width: '100%', height: '100%', backgroundColor: theme.colors.surfaceCard },
  footer: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: FEATURED_CARD_FOOTER_TOP_PADDING,
    paddingBottom: 0,
    paddingLeft: theme.spacing.xxs,
    paddingRight: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxxs,
    marginBottom: FEATURED_CARD_TITLE_BOTTOM_MARGIN,
    minWidth: 0,
  },
  title: {
    ...theme.typography.subtext1,
    color: theme.colors.textPrimary,
    flex: 1,
    minWidth: 0,
  },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap },
  // m2623 PremiumText
  premiumContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    minWidth: 0,
    flexShrink: 1,
  },
  premiumText: { flexShrink: 1, minWidth: 0 },
  badgeWrapper: { marginTop: theme.spacing.xxxs },
  subtitle: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
  },
}));
