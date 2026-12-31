/** 筛选胶囊（DESIGN.md 3.7）：一排放不下要横滑、或者和别的筛选并排时用；2～4 个选一个、撑得下的用 Segments / SegmentedControl。 */
import { Text } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';

export function FilterChip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  const { theme } = useUnistyles();
  return (
    <CustomPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.colors.actionPrimary : theme.colors.surfaceControl }]}
    >
      <Text style={[styles.label, { color: selected ? theme.colors.onAction : theme.colors.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  chip: { height: 32, paddingHorizontal: theme.spacing.md, borderRadius: theme.borderRadius.full, justifyContent: 'center' },
  label: { ...theme.typography.subtext1Medium },
}));
