/**
 * 国家字段（m2780 CountryField）：显示国家名（getCountryLabel），右侧 18 的 ChevronDownIcon
 * （colors.textTertiary），点了打开 CountryCodeSheet，选中后把国家码写回表单。国家名按界面语言显示（data/countryNames.ts）。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { ChevronDownIcon } from '../../../components/icons';
import { getLocalizedCountryLabel } from '@quirk/data/countryNames';
import { SettingsInput } from '../../../components/SettingsInput';
import { CountryCodeSheet } from '../../shared/CountryCodeSheet';

export function CountryField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const { theme } = useUnistyles();
  const { i18n } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <SettingsInput
        label={label}
        placeholder={placeholder}
        value={value ? getLocalizedCountryLabel(value, i18n.language) : ''}
        onPress={() => setSheetOpen(true)}
        rightIcon={<ChevronDownIcon size={20} color={theme.colors.textTertiary} />}
      />
      <CountryCodeSheet visible={sheetOpen} selectedCountryCode={value} onSelectCountryCode={onChange} onDismiss={() => setSheetOpen(false)} />
    </>
  );
}
