/**
 * 空合集的「推荐元素」空态（m3273 ClusterSuggestedElementsEmptyState；m3262 UserClusterScreen 在自己可投稿的空合集里挂，
 * 别人的空合集仍是 EmptyState noElementsYet）。
 *
 * 参考版：
 * - searchTerm = clusterName.trim()；useSearchGlobalElementsUserQuery { searchTerm, userId, contentType Image, enablePublicElements true,
 *   origin SearchBox, meta { pageSize PREVIEW_COUNT 4 } }，requestPolicy cache-first，没有搜索词或没有 userId 时 pause
 * - 预览：结果前 4 个 → { id, url = getElementThumbnailUrl, blurHash = getElementBlurHash }（没缩略图的丢掉）；
 *   加载中画 4 个 Skeleton（height 100%、borderRadius 0）
 * - section { 宽 100%, 居中, paddingTop xxxl, paddingHorizontal lg }
 *   title cluster.suggestedElementsTitle { headingMedium, primary, 居中 }；hint cluster.suggestedElementsHint { caption, tertiary, 居中, marginTop xs }
 *   previewWrap { 宽 100%, maxWidth 280, marginTop xl }
 *   previewContainer { row, gap 2, 高 104, overflow hidden, radius xl, hairline surfaceBorder, elevated }；previewImage { flex 1, elevated }
 *   Button common.view（primary large fitContent，没有预览时 disabled）{ marginTop xl } → onPress（m3262 t16 打开 SelectClusterElements，completionLabel done）
 * - 本版：previewWrap 的 filter dropShadow 用 boxShadow 近似（RN 的 filter 在安卓只支持部分函数）
 * - 埋点 collectionEmptySuggestedElementsViewed / collectionSuggestedElementsViewed（本版没有埋点）
 */
import { GatedElementImage } from '../shared/tiles/GatedElementImage';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { useElementSearchPreview } from '@quirk/data/queries/smallQueries';
import { useViewerId } from '@quirk/data/state/session';

/** m3273 PREVIEW_COUNT */
const PREVIEW_COUNT = 4;

type Props = { clusterName: string; onPress: () => void };

export function ClusterSuggestedElementsEmptyState({ clusterName, onPress }: Props) {
  const { t } = useTranslation();
  const userId = useViewerId();
  const { previews, fetching } = useElementSearchPreview(clusterName.trim(), userId ?? undefined, PREVIEW_COUNT);
  const loading = fetching && previews.length === 0;

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{t('cluster.suggestedElementsTitle')}</Text>
      <Text style={styles.hint}>{t('cluster.suggestedElementsHint')}</Text>
      <View style={styles.previewWrap}>
        <View style={styles.previewContainer}>
          {loading
            ? Array.from({ length: PREVIEW_COUNT }, (_, i) => <Skeleton key={i} style={styles.previewImage} height="100%" borderRadius={0} />)
            : previews.map((e) => (
                // 本版：按看图权限画（没买过的付费元素模糊）
                <GatedElementImage
                  key={e.id}
                  elementId={e.id}
                  source={e.image}
                  style={styles.previewImage}
                  placeholder={e.blurHash ? { blurhash: e.blurHash } : undefined}
                />
              ))}
        </View>
      </View>
      <Button text={t('common.view')} variant="primary" size="large" fitContent disabled={previews.length === 0} onPress={onPress} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  section: {
    width: '100%',
    alignItems: 'center',
    paddingTop: theme.spacing.xxxl,
    paddingHorizontal: theme.spacing.lg,
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  hint: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  previewWrap: {
    width: '100%',
    maxWidth: 280,
    marginTop: theme.spacing.xl,
  },
  previewContainer: {
    flexDirection: 'row',
    gap: theme.spacing.xxxs,
    height: 104,
    overflow: 'hidden',
    borderRadius: theme.borderRadius.xl,
    backgroundColor: theme.colors.surfaceCard,
  },
  previewImage: {
    flex: 1,
    backgroundColor: theme.colors.surfaceCard,
  },
  button: {
    marginTop: theme.spacing.xl,
  },
}));
