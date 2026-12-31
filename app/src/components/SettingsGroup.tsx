/**
 * 设置类页面的分组列表（DESIGN.md 3.4 / 3.5）：设置、语言、AI 设置、开发者后台共用。
 * 页面底 surfaceGroupedPage，左右 spacing.md 由页面容器给。
 * - SettingsGroupTitle：分组标题
 * - SettingsGroup：surfaceSheet 底、xl 圆角的卡片，行之间自动画分割线
 * - SettingsRow：m3012 的量（四边 16、图标 24、间距 12），高 56；可以带副标题、当前值、黑色胶囊、右侧自定义内容（开关、对勾、按钮）
 * - SettingsNote：分组下面的说明
 */
import { Children, Fragment, type ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { Divider } from './Divider';
import { ChevronRightIcon } from './icons/AppIcons';

export function SettingsGroupTitle({ title }: { title: string }) {
  return (
    <Text accessibilityRole="header" style={styles.groupTitle}>
      {title}
    </Text>
  );
}

export function SettingsGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <Divider /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export type SettingsRowTone = 'muted' | 'alert' | 'primary';

type RowProps = {
  icon?: ReactNode;
  title: string;
  subtitle?: string | null;
  /** 右边的当前值，例如外观的「跟随系统」 */
  value?: string | null;
  tone?: SettingsRowTone;
  /** 右边的黑色胶囊（升级 Pro 的「了解更多」） */
  pill?: string;
  /** 右边放自定义内容，在 value 之后 */
  right?: ReactNode;
  onPress?: () => void;
  /** 缺省：能点的才有箭头 */
  showChevron?: boolean;
  disabled?: boolean;
  /** 危险操作（退出登录）：文字用警示色，图标由调用方给同色 */
  destructive?: boolean;
  /** 单选列表里选中的那行 */
  selected?: boolean;
  accessibilityLabel?: string;
};

export function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  tone = 'muted',
  pill,
  right,
  onPress,
  showChevron = onPress != null,
  disabled = false,
  destructive = false,
  selected,
  accessibilityLabel,
}: RowProps) {
  const { theme } = useUnistyles();
  const body = (
    <>
      {icon}
      <View style={styles.text}>
        <Text style={[styles.title, disabled ? styles.muted : destructive ? styles.destructive : null]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={[styles.value, tone === 'alert' ? styles.valueAlert : tone === 'primary' ? styles.valuePrimary : null]}>{value}</Text> : null}
      {pill ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      ) : null}
      {right}
      {showChevron ? <ChevronRightIcon size={20} color={theme.colors.textTertiary} /> : null}
    </>
  );
  return onPress ? (
    <CustomPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={selected == null ? undefined : { selected }}
      disabled={disabled}
      onPress={onPress}
      style={styles.row}
    >
      {body}
    </CustomPressable>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

export function SettingsNote({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'alert' }) {
  return <Text style={[styles.note, tone === 'alert' ? styles.noteAlert : null]}>{children}</Text>;
}

const styles = StyleSheet.create((theme) => ({
  groupTitle: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
    marginBottom: theme.spacing.xs,
    marginTop: theme.spacing.xl,
    marginLeft: theme.spacing.md,
  },
  group: { backgroundColor: theme.colors.surfaceSheet, overflow: 'hidden', borderRadius: theme.borderRadius.xl },
  row: {
    minHeight: 56,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  title: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  muted: { color: theme.colors.textTertiary },
  destructive: { color: theme.colors.danger },
  subtitle: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  value: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  valueAlert: { ...theme.typography.subtext1Medium, color: theme.colors.danger },
  valuePrimary: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  pill: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.iconGap,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
  },
  pillText: { ...theme.typography.subtext2Medium, color: theme.colors.onAction },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary, marginTop: theme.spacing.xs, marginHorizontal: theme.spacing.md },
  noteAlert: { color: theme.colors.danger },
}));
