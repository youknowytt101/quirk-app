/**
 * 探索页瀑布流的封面卡片（2026-12-19 从漫画页的卡片抽出来；2026-12-20 漫画删了，现在游廊 / 工具 features/games/GamesPage 用）。
 * 卡片排版参考同类产品的瀑布流卡片（2026-12-16 用户要求；字号 / 颜色用本版 token）：带底色的圆角卡片，
 * 上面封面按原比例画（瀑布流），下面信息区：标题最多两行，再一行左右两段说明（游廊：类型 + 网站域名）。
 * 浏览量（2026-12-19 用户要求两边卡片都显示）：叠在封面左下角的半透明小药丸（眼睛图标 + 短写数字），不占信息区。
 * 卡片用 CustomPressable（手势库，同全站可点元素；2026-12-16 以前是 RN 自带的 Pressable，手机网页版会吃到侧边栏关闭那下补发的 click，见 HomeDrawerLayout）。
 */
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { fixedColors } from '@quirk/tokens/tokens';
import { gridThumbnailSource } from '@quirk/core/imageUrl';
import type { ImageSource } from '@quirk/data/models/content';
import { CustomPressable } from '../../components/CustomPressable';
import { EyeIcon } from '../../components/icons';
import { DEFAULT_GRID_GAP } from '../../theme/barConstants';
import { MOTION_DURATION } from '../../theme/motion';
import { formatCompactCount } from '../../utils/compactCount';

const HALF_GAP = DEFAULT_GRID_GAP / 2;
/** 没有封面尺寸时的比例（高 / 宽） */
const FALLBACK_RATIO = 4 / 3;
/** 浏览量药丸上的字 / 图标颜色：封面上不随主题变 */
const BADGE_FOREGROUND = fixedColors.onMedia;

export type CoverCardProps = {
  cover: { source: ImageSource; width: number; height: number } | null;
  /** 列宽 */
  width: number;
  title: string;
  /** 信息区第二行左边（可省） */
  metaStart?: string | null;
  /** 信息区第二行右边 */
  metaEnd?: string | null;
  viewCount: number;
  onPress: () => void;
};

export function CoverCard({ cover, width, title, metaStart, metaEnd, viewCount, onPress }: CoverCardProps) {
  const { t, i18n } = useTranslation();
  const ratio = cover && cover.width > 0 && cover.height > 0 ? cover.height / cover.width : FALLBACK_RATIO;
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.card}>
      <View style={[styles.tile, { width }]}>
        <View style={[styles.cover, { height: width * ratio }]}>
          {cover ? <Image source={gridThumbnailSource(cover.source)} style={styles.coverImage} contentFit="cover" transition={MOTION_DURATION.base} /> : null}
          <View style={styles.views} accessibilityLabel={t('explore.views', { count: viewCount })}>
            <EyeIcon size={12} color={BADGE_FOREGROUND} strokeWidth={2.25} />
            <Text style={styles.viewsText}>{formatCompactCount(viewCount, i18n.language)}</Text>
          </View>
        </View>
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {metaStart || metaEnd ? (
            <View style={styles.meta}>
              {metaStart ? (
                <Text style={styles.metaStart} numberOfLines={1}>
                  {metaStart}
                </Text>
              ) : null}
              {metaEnd ? (
                <Text style={styles.metaEnd} numberOfLines={1}>
                  {metaEnd}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: { padding: HALF_GAP },
  // 整张卡片带底色、圆角裁切（封面只有上面两个角是圆的）
  tile: { borderRadius: theme.borderRadius.element, overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  cover: { width: '100%', backgroundColor: theme.colors.surfaceSheetCard },
  coverImage: { width: '100%', height: '100%' },
  views: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.iconGap,
    paddingVertical: theme.spacing.xxxs,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.mediaScrim,
  },
  viewsText: { ...theme.typography.subtext2, color: BADGE_FOREGROUND },
  info: { paddingHorizontal: theme.spacing.xs, paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.xs + 2, gap: theme.spacing.iconGap },
  title: { ...theme.typography.subtext1Bold, color: theme.colors.textPrimary },
  meta: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  metaStart: { ...theme.typography.subtext2, color: theme.colors.textSecondary, flexShrink: 1 },
  metaEnd: { ...theme.typography.subtext2, color: theme.colors.textTertiary, marginLeft: 'auto', flexShrink: 0 },
}));
