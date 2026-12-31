/**
 * 全站唯一的搜索框（DESIGN.md 3.3；形状取自 m2179 SearchInput，高度 2026-12-23 用户定全部 40）：
 * 全圆角灰底、左边放大镜 24，有字时右边出 ×（点了清空、键盘留着，2026-12-22）。
 * - onSheet：放在弹层里，底换成 surfaceSheetCard（深色主题下弹层和 surfaceCard 同色，看不出来）
 * - scope：在某个人 / 合集里搜，放大镜换成头像 + 名字的小胶囊（m2257 SearchPill）
 * 顶栏里和取消、返回并排时传 style 撑开。
 */
import { useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type StyleProp, type TextInputInstance, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data';
import { AppTextInput } from './AppTextInput';
import { Avatar } from './Avatar';
import { CustomPressable } from './CustomPressable';
import { CloseIcon, SearchIcon } from './icons/AppIcons';

/** 和顶栏按钮同高（HEADER_CONTROL_SIZE） */
export const SEARCH_INPUT_HEIGHT = 40;

export type SearchInputProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** 不传用 common.search */
  placeholder?: string;
  editable?: boolean;
  autoFocus?: boolean;
  onSheet?: boolean;
  scope?: { avatar: ImageSource | null; name: string };
  /** 键盘「搜索」键 */
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  inputRef?: RefObject<TextInputInstance | null>;
  style?: StyleProp<ViewStyle>;
};

/** 搜索框左端的「在谁里面搜」胶囊；主页顶栏的搜索按钮展开后也画它（ProfileTopBar） */
export function SearchScopePill({ avatar, name }: { avatar: ImageSource | null; name: string }) {
  return (
    <View style={styles.pill}>
      <Avatar size="miniPlus" source={avatar} />
      <Text style={styles.pillText} numberOfLines={1} ellipsizeMode="tail">
        {name}
      </Text>
    </View>
  );
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  editable = true,
  autoFocus,
  onSheet = false,
  scope,
  onSubmitEditing,
  onFocus,
  onBlur,
  inputRef,
  style,
}: SearchInputProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const ownRef = useRef<TextInputInstance | null>(null);
  const ref = inputRef ?? ownRef;
  const label = placeholder ?? t('common.search');
  return (
    <View style={[styles.shell, onSheet ? styles.onSheet : null, scope ? styles.scoped : null, style]}>
      {scope ? <SearchScopePill avatar={scope.avatar} name={scope.name} /> : <SearchIcon size={24} color={theme.colors.textTertiary} />}
      <AppTextInput
        ref={ref}
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={theme.colors.textTertiary}
        cursorColor={theme.colors.textPrimary}
        selectionColor={theme.colors.border}
        editable={editable}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        enterKeyHint="search"
        onSubmitEditing={onSubmitEditing}
        onFocus={onFocus}
        onBlur={onBlur}
        accessibilityLabel={scope ? `${label}, ${scope.name}` : label}
      />
      {value.length > 0 && editable ? (
        <CustomPressable
          testID="search.clearInput"
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel={t('search.clear')}
          hitSlop={10}
          onPress={() => {
            onChangeText('');
            ref.current?.focus();
          }}
        >
          <CloseIcon size={16} color={theme.colors.textTertiary} />
        </CustomPressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  shell: {
    height: SEARCH_INPUT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.md,
    backgroundColor: theme.colors.surfaceCard,
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  onSheet: { backgroundColor: theme.colors.surfaceSheetCard },
  // 胶囊贴着框的左端，四边都空 4
  scoped: { paddingLeft: theme.spacing.xxs },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.iconGap,
    height: 32,
    maxWidth: 127,
    paddingLeft: theme.spacing.xs,
    paddingRight: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceControl,
  },
  pillText: { ...theme.typography.subtext1, color: theme.colors.textPrimary, flexShrink: 1 },
  input: {
    ...theme.typography.bodyMedium,
    flex: 1,
    alignSelf: 'stretch',
    color: theme.colors.textPrimary,
    paddingHorizontal: 0,
    paddingVertical: 0,
    margin: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
}));
