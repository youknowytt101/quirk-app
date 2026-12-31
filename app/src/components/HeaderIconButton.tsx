/**
 * 页面顶栏按钮（2026-12-18 用户定的全站顶栏规则，见 DESIGN.md「顶栏」）：
 * - 一律纯图标，不垫任何底色（不要灰圆底、白圆底加阴影、毛玻璃圆钮），同首页顶栏的三道杠 / 搜索
 * - 点按区 HEADER_CONTROL_SIZE 40，图标 HEADER_ICON_SIZE 24、colors.textPrimary，hitSlop HEADER_CONTROL_HIT_SLOP
 * - 底层是 CustomPressable（手势库 Pressable）：透明顶栏浮在列表上时，命中停在按钮这层，不会点穿到下面的格子
 *
 * 新页面的返回键用 HeaderBackButton，其他顶栏图标用 HeaderIconButton，不要再用 IconButton 的 secondary / glass 当顶栏按钮。
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { ChevronLeftIcon } from './icons/SvgIcons';
import { HEADER_CONTROL_HIT_SLOP, HEADER_CONTROL_SIZE, HEADER_ICON_SIZE } from '../theme/barConstants';

const HIT_SLOP = { top: HEADER_CONTROL_HIT_SLOP, bottom: HEADER_CONTROL_HIT_SLOP, left: HEADER_CONTROL_HIT_SLOP, right: HEADER_CONTROL_HIT_SLOP };

export function HeaderIconButton({
  Icon,
  onPress,
  accessibilityLabel,
  disabled,
  testID,
  style,
}: {
  Icon: ReactNode;
  onPress?: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <CustomPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={HIT_SLOP}
      testID={testID}
      style={[styles.button, style]}
    >
      {Icon}
    </CustomPressable>
  );
}

/** 返回键：左箭头，无障碍标签缺省「返回」 */
export function HeaderBackButton({
  onPress,
  accessibilityLabel,
  testID,
  color,
}: {
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  /** 压在固定黑底上时给 */
  color?: string;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <HeaderIconButton
      Icon={<ChevronLeftIcon size={HEADER_ICON_SIZE} color={color ?? theme.colors.textPrimary} />}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? t('common.back')}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    width: HEADER_CONTROL_SIZE,
    height: HEADER_CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
