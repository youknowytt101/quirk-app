/**
 * 毛玻璃弹窗里的菜单模板（本版自有，2026-12-23 用户定，全站弹窗都用）。放在 GlassSheet 或 SheetFrame 里，从上到下：
 * 一排胶囊（可选，只有这一排是胶囊）→ 人（GlassMenuPerson，点了在下面展开一列选项）→ 一行一项的图标 + 文字（GlassMenuRow，头像和图标一样大、左右都对齐，文字和人名左边对齐，展开的选项也不缩进）→「更多」换到下一页，少数人才有的项放那一页的分割线下面。
 * - 展开收起是逐帧改高度，弹窗跟着长高 / 变矮（GlassSheet 不传 fill 时高度跟内容走）
 * - 要在弹窗里换成下一页（确认、填表）的行写 morph：高度从这一页平滑过渡到下一页；下一页用 GlassSheetPage
 */
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { TimelineCard } from '@quirk/data/models/timeline';
import { spacing } from '@quirk/tokens/tokens';
import { Divider } from '../components/Divider';
import { MOTION_DURATION, MOTION_SPRING } from '../theme/motion';
import { Avatar } from './Avatar';
import { CustomPressable } from './CustomPressable';
import { useGlassSheetMorph } from './GlassSheet';
import { ChevronDownIcon } from './icons/SvgIcons';

/** 图标和头像都这么大（Avatar extraSmall） */
const ROW_ICON = 24;
/** 收起动画肯定放完了 */
const COLLAPSED_MS = 600;

/** fade：从下一页退回来时淡入；刚打开时跟着弹窗滑进来，不用 */
export function GlassMenu({ fade = false, children }: { fade?: boolean; children: ReactNode }) {
  return (
    <Animated.View entering={fade ? FadeIn.duration(MOTION_DURATION.base) : undefined}>
      <View style={styles.menu}>{children}</View>
    </Animated.View>
  );
}

type RowProps = {
  Icon?: ComponentType<{ size?: number; color?: string }>;
  /** 已经画好的 24 图标，和 Icon 二选一 */
  icon?: ReactNode;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** 单选里：是不是当前选中的 */
  selected?: boolean;
  /** 行尾：对勾、当前值 */
  trailing?: ReactNode;
  /** 点了在弹窗里换成下一页 */
  morph?: boolean;
  testID?: string;
};

export function GlassMenuRow({ Icon, icon, label, onPress, destructive, selected, trailing, morph, testID }: RowProps) {
  const swap = useGlassSheetMorph();
  const { theme } = useUnistyles();
  return (
    <CustomPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected == null ? undefined : { selected }}
      onPress={morph ? () => swap(onPress) : onPress}
      style={styles.row}
    >
      {Icon ? <Icon size={ROW_ICON} color={destructive ? theme.colors.danger : theme.colors.textPrimary} /> : icon}
      <Text style={[styles.label, destructive ? styles.destructive : null]} numberOfLines={2}>
        {label}
      </Text>
      {trailing}
    </CustomPressable>
  );
}

type PersonProps = {
  person: Pick<TimelineCard['author'], 'id' | 'name' | 'username' | 'avatar'>;
  badge?: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** 展开的一列 GlassMenuRow；没有就不画箭头、点不了 */
  children?: ReactNode;
  testID?: string;
};

export function GlassMenuPerson({ person, badge, open, onToggle, children, testID }: PersonProps) {
  const { theme } = useUnistyles();
  const canOpen = children != null;
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    progress.set(withSpring(open ? 1 : 0, MOTION_SPRING.settle));
  }, [open, progress]);
  // 从下一页退回来时直接是展开的：还没量到全高就先按内容高，弹层第一次量到的就是真高度
  const optionsStyle = useAnimatedStyle(() => ({
    height: height > 0 ? Math.max(0, height * progress.get()) : progress.get() === 1 ? 'auto' : 0,
    opacity: progress.get(),
  }));
  // 一上来就是展开的：选项先排在布局里，好让外层第一次就有真高度；收起之前换成脱离布局
  const [inFlow, setInFlow] = useState(open);
  if (!open && inFlow) setInFlow(false);
  // 网页版：收起放完后从 Tab 顺序里去掉
  const [reachable, setReachable] = useState(open);
  if (open && !reachable) setReachable(true);
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setReachable(false), COLLAPSED_MS);
    return () => clearTimeout(timer);
  }, [open]);
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${180 * progress.get()}deg` }] }));
  return (
    <View>
      <CustomPressable
        testID={testID}
        accessibilityRole={canOpen ? 'button' : 'text'}
        accessibilityLabel={person.username ? `${person.name}, @${person.username}` : person.name}
        aria-expanded={canOpen ? open : undefined}
        accessibilityState={canOpen ? { expanded: open } : undefined}
        disabled={!canOpen}
        onPress={onToggle}
        style={styles.person}
      >
        <Avatar source={person.avatar} size="extraSmall" seed={person.id} />
        <View style={styles.names}>
          <Text style={styles.name} numberOfLines={1}>
            {person.name}
          </Text>
          {badge}
          {person.username ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{person.username}
            </Text>
          ) : null}
        </View>
        {canOpen ? (
          <Animated.View style={arrowStyle}>
            <ChevronDownIcon size={20} color={theme.colors.textTertiary} />
          </Animated.View>
        ) : null}
      </CustomPressable>
      {canOpen ? (
        <Animated.View
          style={[OPTIONS_STYLE, optionsStyle, Platform.OS === 'web' && !reachable ? HIDDEN_STYLE : null]}
          pointerEvents={open ? 'auto' : 'none'}
          aria-hidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        >
          {/* 脱离布局才量得到全高：排在布局里会被外层的高度压住（展开着时外层就是全高，不受影响） */}
          <View style={inFlow ? null : styles.optionsInner} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
            {children}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

export function GlassMenuDivider() {
  return <Divider start={spacing.md} end={spacing.md} style={styles.divider} />;
}

/** 动画组件的样式用普通对象 */
const OPTIONS_STYLE = { overflow: 'hidden' } as const;
const HIDDEN_STYLE = { visibility: 'hidden' } as object;

const styles = StyleSheet.create((theme) => ({
  menu: { paddingTop: theme.spacing.xxs, paddingBottom: theme.spacing.xs },
  // 用户名很长时折成两行，动词不被省略号截掉
  row: {
    minHeight: 48,
    paddingVertical: theme.spacing.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  label: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary, flex: 1 },
  destructive: { color: theme.colors.danger },
  person: { height: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md },
  names: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  handle: { ...theme.typography.body, color: theme.colors.textTertiary, flexShrink: 2 },
  optionsInner: { position: 'absolute', top: 0, left: 0, right: 0 },
  divider: { marginVertical: theme.spacing.xxs },
}));
