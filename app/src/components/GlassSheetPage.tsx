/**
 * 弹层里的标题行和下一页（本版自有，2026-12-23 用户要求：确认、举报不再另弹一个，在同一个弹层里换内容）。
 * - SheetTitle：所有弹层的标题都用它，居中；onBack 给了左上角有返回键
 * - GlassSheetPage：换到的下一页，内容淡入。安卓返回键 = 返回键，回上一页，不关整个弹层。
 *   在 GlassSheet 里返回时高度平滑变回去（useGlassSheetMorph）；在 SheetFrame 里高度由原生面板过渡
 */
import { useEffect, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { MOTION_DURATION } from '../theme/motion';
import { useGlassSheetBack, useGlassSheetMorph } from './GlassSheet';
import { HeaderBackButton } from './HeaderIconButton';

export function SheetTitle({ title, onBack }: { title?: string; onBack?: () => void }) {
  return (
    <View style={styles.header}>
      {onBack ? <HeaderBackButton onPress={onBack} testID="glassSheet.back" /> : null}
      {title ? (
        <Text style={styles.title} numberOfLines={1} pointerEvents="none" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

type Props = {
  /** 不给就没有返回键（举报成功那一步） */
  onBack?: () => void;
  /** 顶上居中的标题 */
  title?: string;
  /** 内容自己留左右和底边（一列 GlassMenuRow） */
  flush?: boolean;
  testID?: string;
  children: ReactNode;
};

export function GlassSheetPage({ onBack: goBack, title, flush = false, testID, children }: Props) {
  const morph = useGlassSheetMorph();
  const onBack = goBack ? () => morph(goBack) : undefined;
  const setBack = useGlassSheetBack();
  useEffect(() => {
    setBack(onBack ?? null);
  });
  useEffect(() => () => setBack(null), [setBack]);
  return (
    <Animated.View testID={testID} entering={FadeIn.duration(MOTION_DURATION.base)}>
      <SheetTitle title={title} onBack={onBack} />
      <View style={flush ? styles.flush : styles.content}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // 返回键 40，和弹层的圆角让开一点
  header: { height: 48, paddingTop: theme.spacing.xs, flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.xs },
  // 两边让开返回键，正好居中
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    position: 'absolute',
    top: theme.spacing.xs + 10,
    left: 56,
    right: 56,
    textAlign: 'center',
  },
  content: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  flush: { paddingTop: theme.spacing.xxs, paddingBottom: theme.spacing.xs },
}));
