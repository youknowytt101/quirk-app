/**
 * 生日字段（m2785 DateOfBirthField）。
 * 参考版点输入框弹系统日期选择（@react-native-community/datetimepicker，mode 'date'、display 'default'，
 * 安卓上是对话框）；选定（event.type === 'set'）后写回 "MM / DD / YYYY"。
 * 本版 2026-11-27 改用应用内 DatePickerDialog（components/DatePickerDialog，用户要求弹窗样式统一），行为不变。
 * - 初始日期：当前值解析失败时用 1990-01-01
 * - 可选范围：1920-01-01 到今天
 * - openOnMount：路由参数 openDobPicker 为 true 时一进页面就打开（参考版从别处跳来补生日用）
 */
import { useState } from 'react';

import { DatePickerDialog } from '../../../components/DatePickerDialog';
import { formatDobDisplayValue, parseDobInputDate } from '@quirk/core/dob';
import { SettingsInput } from '../../../components/SettingsInput';

const DEFAULT_DATE = new Date(1990, 0, 1);
const MINIMUM_DATE = new Date(1920, 0, 1);

export function DateOfBirthField({
  label,
  placeholder,
  value,
  onChange,
  openOnMount,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  openOnMount?: boolean;
}) {
  const [showPicker, setShowPicker] = useState(openOnMount === true);
  const pickerValue = parseDobInputDate(value) ?? DEFAULT_DATE;

  return (
    <>
      <SettingsInput label={label} placeholder={placeholder} value={value} rightContent={null} onPress={() => setShowPicker(true)} />
      <DatePickerDialog
        open={showPicker}
        title={label}
        value={pickerValue}
        minimumDate={MINIMUM_DATE}
        maximumDate={new Date()}
        onCancel={() => setShowPicker(false)}
        onConfirm={(date) => {
          setShowPicker(false);
          onChange(formatDobDisplayValue(date));
        }}
      />
    </>
  );
}
