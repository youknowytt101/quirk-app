/**
 * 合集「看相似」栏（m2061 ClusterSeeSimilarTabBarContent，BAR_CONTENT_INDEX cluster-see-similar，6h）。
 * m3283 useClusterActionBarState：合集页 isEnabled && canUseClusterActions（= canContribute）时用 cluster 栏，
 * 否则用这一栏，onPress = onSimilarPress。栏尺寸 TAB_BAR_CLUSTER_SEE_SIMILAR_WIDTH 156 × HEIGHT 54（m1747）。
 * - button：absoluteFill、row、居中、gap 6、paddingHorizontal spacing.lg、圆角 BAR_PILL_RADIUS；CustomPressable haptics
 * - label：typography.subtext1Medium、colors.textPrimary、单行、不随系统字号缩放；文案 cluster.seeSimilar
 * - 右侧 ChevronDown 18、colors.textTertiary
 */
import { Text } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { ChevronDownIcon } from '../../../components/icons';

export function ClusterSeeSimilarBarContent({ label, onPress }: { label: string; onPress: () => void }) {
  const { theme } = useUnistyles();
  return (
    <CustomPressable onPress={onPress} style={styles.button} haptics accessibilityRole="button">
      <Text numberOfLines={1} allowFontScaling={false} style={styles.label}>
        {label}
      </Text>
      <ChevronDownIcon size={20} color={theme.colors.textTertiary} />
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  button: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.iconGap,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.full,
  },
  label: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
  },
}));
