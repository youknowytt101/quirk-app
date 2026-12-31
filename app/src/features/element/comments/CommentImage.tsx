/**
 * 评论里的配图（本版自有，2026-12-22 用户要求）：正文下面一张圆角图，点开看大图（ImageViewer，挂在 CommentMenu 里）。
 * 内容过滤同元素：模糊的盖「查看露骨内容」胶囊，点了就地揭开；设成隐藏的不画。
 */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { ElementComment } from '@quirk/data/models/comments';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { revealBlurredContent } from '../../shared/tiles/revealContent';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../../shared/tiles/useContentTreatment';

const MAX_WIDTH = 220;
const MAX_HEIGHT = 260;
/** 特别长 / 特别扁的裁到这个范围 */
const MIN_ASPECT = 0.6;
const MAX_ASPECT = 2.4;

export function CommentImage({ comment, onOpen, onLongPress }: { comment: ElementComment; onOpen: (uri: string) => void; onLongPress: () => void }) {
  const { t } = useTranslation();
  const { image } = comment;
  const treatment = useContentTreatment(comment.id, { nsfw: image?.nsfw });
  if (image == null || treatment === 'Hide') return null;
  const aspect = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, image.width / Math.max(1, image.height)));
  const width = Math.min(MAX_WIDTH, MAX_HEIGHT * aspect);
  const { uri } = image;
  const covered = treatment === 'Blur' || uri == null;
  const reveal = () => void revealBlurredContent(comment.id, image.nsfw);
  return (
    <CustomPressable
      haptics={false}
      testID="comments.image"
      style={[styles.root, { width, height: width / aspect }]}
      // 要写 button：网页版手势库按 role=button 才认点按
      accessibilityRole="button"
      accessibilityLabel={t('comments.photo')}
      disabled={comment.pending}
      onPress={() => (covered ? reveal() : onOpen(uri))}
      onLongPress={onLongPress}
    >
      <AppImage
        source={uri}
        placeholder={image.blurhash ? { blurhash: image.blurhash } : undefined}
        contentFit="cover"
        blurRadius={treatment === 'Blur' ? CONTENT_BLUR_RADIUS : 0}
        style={StyleSheet.absoluteFill}
      />
      {covered ? (
        <View style={styles.cover}>
          <Button size="small" variant="secondary" fitContent text={t('element.viewExplicitContent')} onPress={reveal} />
        </View>
      ) : null}
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { borderRadius: theme.borderRadius.sm, overflow: 'hidden', marginTop: theme.spacing.iconGap, backgroundColor: theme.colors.surfaceControl },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
}));
