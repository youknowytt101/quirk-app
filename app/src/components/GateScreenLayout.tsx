/**
 * 对应m1203 GateScreenLayout：盖住整个 App 的「门」页（强制更新 m1313、全站维护 m1088 共用）。
 *
 * 参考版结构与样式（m1203 StyleSheet）：
 * - overlay：absoluteFill、居中、paddingHorizontal spacing.lg、colors.surfacePage、overflow hidden
 * - 背景 MaintenanceOrbit（m1205）
 * - content { width 100%、maxWidth 320、居中、gap spacing.xxxl、zIndex 1 }：Logo（size 32、colors.textPrimary）+ copy + children
 * - copy { width 100%、居中、gap spacing.sm }：
 *   title：colors.textPrimary、居中；variants page：maintenance → typography.title3，update → typography.title3 + alignSelf stretch；
 *     numberOfLines 由调用方给（更新页 2）
 *   subtitle：typography.body、colors.textTertiary。update 页用 CenteredText（m1217），
 *     maintenance 页用 Text + subtitleMaintenance { 居中、alignSelf center、maxWidth 200 }
 * - 挂载时 safeDismissAllSheets('gate-screen') + 收起键盘；update 页键盘一弹出就收起
 * 本版没有参考版的全局面板管理器（safeDismissAllSheets），只收键盘；Logo 用 icons/Logo（宽 size、高 size × 23 / 20，同 LogoSpinner）。
 */
import { useEffect, type ReactNode } from 'react';
import { Keyboard, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Logo } from './icons/Logo';
import { MaintenanceOrbit } from './MaintenanceOrbit';

const LOGO_SIZE = 32;

type Props = {
  page: 'maintenance' | 'update';
  title: string;
  subtitle: string;
  titleNumberOfLines?: number;
  children?: ReactNode;
};

export function GateScreenLayout({ page, title, subtitle, titleNumberOfLines, children }: Props) {
  const { theme } = useUnistyles();
  useEffect(() => {
    Keyboard.dismiss();
  }, []);
  useEffect(() => {
    if (page !== 'update') return undefined;
    const sub = Keyboard.addListener('keyboardDidShow', () => Keyboard.dismiss());
    return () => sub.remove();
  }, [page]);

  return (
    <View style={styles.overlay}>
      <MaintenanceOrbit />
      <View style={styles.content}>
        <Logo width={LOGO_SIZE} height={(LOGO_SIZE * 23) / 20} color={theme.colors.textPrimary} />
        <View style={styles.copy}>
          <Text style={[styles.title, page === 'update' ? styles.titleUpdate : styles.titleMaintenance]} numberOfLines={titleNumberOfLines}>
            {title}
          </Text>
          <Text style={[styles.subtitle, page === 'maintenance' ? styles.subtitleMaintenance : styles.centered]}>{subtitle}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.surfacePage,
    overflow: 'hidden',
  },
  content: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: theme.spacing.xxxl,
    zIndex: 1,
  },
  copy: {
    width: '100%',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  title: {
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  titleMaintenance: {
    ...theme.typography.title3,
  },
  titleUpdate: {
    ...theme.typography.title3,
    alignSelf: 'stretch',
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
  },
  /** m1217 CenteredText */
  centered: {
    textAlign: 'center',
  },
  subtitleMaintenance: {
    textAlign: 'center',
    alignSelf: 'center',
    maxWidth: 200,
  },
}));
