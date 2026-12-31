/**
 * 侧边栏的一行（2026-12-22，首页侧边栏和 AI 侧边栏共用）：高 48、左右 16、图标 24、图标和文字间距 16、文字 bodyMedium。
 * 两份侧边栏只有这一种行，主次靠分组和分割线区分，不靠放大字号；所有图标、文字各在一条竖线上。
 * 右边可以放当前值（value）或一个控件（trailing）；不传 onPress 就是不可点的一行（右边放控件时用）。
 * muted：暂时用不了的行（游客看到的、要登录的），文字置灰，图标由调用方传灰的；照样能点，hint 给读屏说明为什么灰。
 */
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { Divider } from '../components/Divider';
import { CustomPressable } from './CustomPressable';

export const DRAWER_ICON_SIZE = 24;

type Props = {
  icon: ReactNode;
  label: string;
  value?: string | null;
  trailing?: ReactNode;
  onPress?: () => void;
  muted?: boolean;
  hint?: string;
  testID?: string;
};

export function DrawerRow({ icon, label, value, trailing, onPress, muted = false, hint, testID }: Props) {
  const content = (
    <>
      {icon}
      <Text style={[styles.label, muted && styles.muted]} numberOfLines={1}>
        {label}
      </Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {trailing}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} testID={testID} onPress={onPress} style={styles.row}>
      {content}
    </CustomPressable>
  );
}

export function DrawerDivider() {
  return <Divider start={spacing.md} end={spacing.md} style={styles.divider} />;
}

const styles = StyleSheet.create((theme) => ({
  row: { height: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md },
  label: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary, flex: 1 },
  muted: { color: theme.colors.textTertiary },
  value: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  divider: { marginVertical: theme.spacing.xs },
}));
