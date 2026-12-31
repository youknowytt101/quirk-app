/** 开关（DESIGN.md 3.7）：开是 actionPrimary，关是 surfaceTrack；禁用整体 40%。 */
import { Platform, Switch, type SwitchProps } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

const DISABLED_OPACITY = 0.4;

/** 网页版的开关开着时滑块另有一个颜色属性，不给就是库自带的青绿色 */
const activeThumb = (color: string) => (Platform.OS === 'web' ? ({ activeThumbColor: color } as SwitchProps) : null);

export function AppSwitch({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (on: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  const { theme } = useUnistyles();
  return (
    <Switch
      accessibilityLabel={accessibilityLabel}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      style={disabled ? { opacity: DISABLED_OPACITY } : undefined}
      trackColor={{ true: theme.colors.actionPrimary, false: theme.colors.surfaceTrack }}
      thumbColor={theme.colors.surfacePage}
      {...activeThumb(theme.colors.surfacePage)}
    />
  );
}
