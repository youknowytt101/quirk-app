/**
 * 侧边抽屉的面板容器（m3498 SearchHistoryDrawer 的外壳抽出来，2026-11-23 用户要求首页侧边栏和最近搜索抽屉样式一致、复用容器）：
 * - 宽 DRAWER_PANEL_WIDTH（m3498 267；2026-12-22 加到 296：267 时「首页样式」那行放不下正常字号，长一点的外语会被截断），底色 colors.surfaceCard，右边 hairline surfaceBorder
 * - 头部：顶部安全区 + spacing.sm 之下，高 40、左右 spacing.md，左标题 headingMedium primary，右边可放一个操作（最近搜索的「清除」）；
 *   标题和右边操作都不传就不画头部（2026-12-16 首页侧边栏去掉「菜单」标题行）
 * 用的地方：features/home/HomeDrawerLayout（首页三道杠，推着整个主界面滑开）。最近搜索抽屉 2026-11-29 随搜索页改版删掉。
 */
import type { ReactNode } from 'react';
import { StyleSheet as RNStyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

/** 抽屉宽（m3498 是 267，见文件头） */
export const DRAWER_PANEL_WIDTH = 296;

export function DrawerPanel({ title, headerRight, children }: { title?: string; headerRight?: ReactNode; children?: ReactNode }) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingTop: insets.top + theme.spacing.sm }]}>
      {title || headerRight ? (
        <View style={styles.header}>
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {headerRight}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceCard,
    borderRightWidth: RNStyleSheet.hairlineWidth,
    borderRightColor: theme.colors.border,
  },
  header: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    flexShrink: 1,
  },
}));
