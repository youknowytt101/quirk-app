/**
 * 上传状态卡片（m3266 UploadFeedStateCard）+ 格子（m3265 UploadFeedStateTile）：主页 / 合集网格第一格的虚线框。
 *
 * m3266 StyleSheet：
 * - card：宽高 100%、圆角 4、2px 虚线 surfaceBorder、overflow hidden；uploadingCard 底透明
 * - uploadingContent：flex 1 居中、padding xs；里面 LogoSpinner 18（primary）+ uploadingTitle
 * - uploadingTitle：captionPlus primary、居中、绝对定位 bottom lg、单行
 * - cancelAction：绝对定位 top xs / right xs、zIndex 1；IconButton extraSmall outline + CloseIcon 14（onCancelUploads 有才显示）
 * - failedContent：flex 1 居中、gap md、左右 lg；failedTitle caption primary 居中；
 *   failedActions 横排 gap xs：重试（RotateCcw 18）、删除（TrashIcon 18），都是 IconButton regular outline，回调没给时禁用
 * 两种文字都没有时不渲染。
 * m3265 container：宽 100%、高 = itemWidth（正方形格子）。
 */
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { IconButton } from '../../components/IconButton';
import { LogoSpinner } from '../../components/LogoSpinner';
import { CloseIcon } from '../../components/icons/AppIcons';
import { createLucideIcon } from '../../components/icons/createLucideIcon';
import { TrashIcon } from '../../components/icons/SvgIcons';

/** m1319 RotateCcw（lucide） */
const RotateCcwIcon = createLucideIcon('RotateCcw', [
  ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
  ['path', { d: 'M3 3v5h5' }],
]);

export type UploadFeedStateCardProps = {
  uploadingText: string | null;
  statusText: string | null;
  onRetryFailed?: () => void;
  onDeleteFailed?: () => void;
  onCancelUploads?: () => void;
};

export function UploadFeedStateCard({ uploadingText, statusText, onRetryFailed, onDeleteFailed, onCancelUploads }: UploadFeedStateCardProps) {
  const { theme } = useUnistyles();
  if (uploadingText == null && statusText == null) return null;

  if (uploadingText != null) {
    return (
      <View style={[styles.card, styles.uploadingCard]}>
        {onCancelUploads ? (
          <View style={styles.cancelAction}>
            <IconButton Icon={<CloseIcon size={16} color={theme.colors.textPrimary} />} size="extraSmall" variant="secondary" onPress={onCancelUploads} />
          </View>
        ) : null}
        <View style={styles.uploadingContent}>
          <LogoSpinner size={18} tintColor={theme.colors.textPrimary} />
          <Text style={styles.uploadingTitle} numberOfLines={1}>
            {uploadingText}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.failedContent}>
        <Text style={styles.failedTitle}>{statusText}</Text>
        <View style={styles.failedActions}>
          <IconButton
            Icon={<RotateCcwIcon size={20} color={theme.colors.textPrimary} />}
            size="regular"
            variant="secondary"
            onPress={onRetryFailed}
            disabled={onRetryFailed == null}
          />
          <IconButton
            Icon={<TrashIcon size={20} color={theme.colors.textPrimary} />}
            size="regular"
            variant="secondary"
            onPress={onDeleteFailed}
            disabled={onDeleteFailed == null}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * 同一张虚线框卡片的「只有一行字（+ 转圈）」版（2026-12-03 发帖页链接卡复用）：
 * 读取链接预览时 loading = true 画 LogoSpinner，读完没有图片时只留文字。
 * 加载中：上下两个等高半区夹着转圈，转圈正好在格子正中；文字在下半区、离转圈留 sm（2026-12-04 用户报转圈不在中间、要文字靠下）。
 * 以前转圈和文字一起居中，两行字把转圈顶到上方。空文字（图片格垫底的占位）不画 Text，否则空的一行同样把转圈往上推。
 */
export function DashedPlaceholderCard({ text, loading }: { text: string; loading: boolean }) {
  const { theme } = useUnistyles();
  const label =
    text !== '' ? (
      <Text style={styles.failedTitle} numberOfLines={2}>
        {text}
      </Text>
    ) : null;
  return (
    <View style={[styles.card, styles.uploadingCard]}>
      {loading ? (
        <View style={styles.placeholderLoading}>
          <View style={styles.placeholderHalf} />
          <LogoSpinner size={18} tintColor={theme.colors.textPrimary} />
          <View style={[styles.placeholderHalf, styles.placeholderBelow]}>
            <View style={styles.placeholderBelowGap}>{label}</View>
          </View>
        </View>
      ) : (
        <View style={styles.placeholderContent}>{label}</View>
      )}
    </View>
  );
}

/** m3265 UploadFeedStateTile：正方形格子包一张卡片 */
export function UploadFeedStateTile({ itemWidth, ...card }: UploadFeedStateCardProps & { itemWidth: number }) {
  return (
    <View style={{ width: '100%', height: itemWidth }}>
      <UploadFeedStateCard {...card} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: {
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.xxs,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  uploadingCard: { backgroundColor: 'transparent' },
  uploadingContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.xs },
  cancelAction: { position: 'absolute', top: theme.spacing.xs, right: theme.spacing.xs, zIndex: 1 },
  uploadingTitle: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    position: 'absolute',
    bottom: theme.spacing.lg,
  },
  failedContent: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  failedTitle: { ...theme.typography.subtext2, color: theme.colors.textPrimary, textAlign: 'center' },
  failedActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  placeholderContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.xs },
  placeholderLoading: { flex: 1, alignItems: 'center', paddingHorizontal: theme.spacing.xxs },
  placeholderHalf: { flex: 1, alignSelf: 'stretch' },
  placeholderBelow: { alignItems: 'center' },
  /** 间距放在里层：放在半区自己的 padding 上会把下半区撑高，转圈跟着上移 */
  placeholderBelowGap: { marginTop: theme.spacing.sm },
}));
