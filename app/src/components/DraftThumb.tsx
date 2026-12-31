/**
 * 还没发出去的图：圆角缩略图 + 右上角的叉（DESIGN.md 3.9），评论、AI 输入框、发帖确认卡片共用。
 * RemoveBadge 单独用在别的可删的格子上（置顶频道）；不传 onPress 就只画样子。
 */
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppImage } from './AppImage';
import { CustomPressable } from './CustomPressable';
import { CloseIcon } from './icons/AppIcons';

export const DRAFT_THUMB_SIZE = 56;

export function RemoveBadge({ onPress, accessibilityLabel, style }: { onPress?: () => void; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const icon = <CloseIcon size={12} color={theme.colors.onMedia} />;
  if (!onPress)
    return (
      <View style={[styles.badge, style]} pointerEvents="none">
        {icon}
      </View>
    );
  return (
    <CustomPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t('common.remove')}
      hitSlop={10}
      onPress={onPress}
      style={[styles.badge, style]}
    >
      {icon}
    </CustomPressable>
  );
}

export function DraftThumb({
  uri,
  onRemove,
  accessibilityLabel,
  size = DRAFT_THUMB_SIZE,
  testID,
}: {
  uri: string;
  /** 不传就不能删 */
  onRemove?: () => void;
  accessibilityLabel?: string;
  size?: number;
  testID?: string;
}) {
  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <AppImage source={{ uri }} style={[styles.image, { width: size, height: size }]} contentFit="cover" />
      {onRemove ? <RemoveBadge onPress={onRemove} accessibilityLabel={accessibilityLabel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  image: { borderRadius: theme.borderRadius.sm, backgroundColor: theme.colors.surfaceControl },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.mediaScrim,
  },
}));
