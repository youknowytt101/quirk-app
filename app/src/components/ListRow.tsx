/**
 * 用户、会话、合集这类列表里的一行（DESIGN.md 3.5）：左边 40 的头像或图标圆，中间两行字，右边一个控件。
 * 聊天、搜索联想、关注列表共用；左右 16、上下 12、间距 12，和分割线缩进 LIST_ROW_TEXT_START 对得上。
 * - strong：名字用粗体。缺省常规体（聊天类列表粗体只留给未读）
 * - afterTitle：紧跟名字的徽章；titleEnd：名字那一行最右边（时间）
 * - flush：页面容器已经给了边距时不再加
 * 不传 onPress 就只画内容，给外面自己包了可点区域的用（会话行要按下变底色）。
 */
import type { ReactNode } from 'react';
import { Text, View, type AccessibilityRole, type AccessibilityState } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { CustomPressable } from './CustomPressable';

/** 头像、图标圆的边长 */
export const LIST_ROW_LEADING = 40;
/** 文字从这里开始，分割线也从这里画 */
export const LIST_ROW_TEXT_START = spacing.md + LIST_ROW_LEADING + spacing.sm;

type Props = {
  leading: ReactNode;
  title: string;
  strong?: boolean;
  afterTitle?: ReactNode;
  titleEnd?: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  flush?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  haptics?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  testID?: string;
};

export function ListRow({
  leading,
  title,
  strong = false,
  afterTitle,
  titleEnd,
  subtitle,
  trailing,
  flush = false,
  onPress,
  disabled,
  haptics,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  testID,
}: Props) {
  const rowStyle = [styles.row, flush ? styles.flush : null];
  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, strong ? styles.strong : null]} numberOfLines={1}>
            {title}
          </Text>
          {afterTitle}
          {titleEnd ? (
            <>
              <View style={styles.spacer} />
              {titleEnd}
            </>
          ) : null}
        </View>
        {typeof subtitle === 'string' ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {trailing}
    </>
  );
  if (!onPress)
    return (
      <View style={rowStyle} testID={testID}>
        {body}
      </View>
    );
  return (
    <CustomPressable
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={accessibilityState}
      disabled={disabled}
      haptics={haptics}
      onPress={onPress}
      style={rowStyle}
    >
      {body}
    </CustomPressable>
  );
}

/** 左边不是头像时的图标圆（发起群聊、动态、搜索词） */
export function ListRowIcon({ children }: { children: ReactNode }) {
  return <View style={styles.icon}>{children}</View>;
}

const styles = StyleSheet.create((theme) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  flush: { paddingHorizontal: 0, paddingVertical: 0 },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  title: { ...theme.typography.body, color: theme.colors.textPrimary, flexShrink: 1 },
  strong: { ...theme.typography.bodyBold },
  spacer: { flex: 1 },
  subtitle: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  icon: {
    width: LIST_ROW_LEADING,
    height: LIST_ROW_LEADING,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
