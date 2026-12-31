/**
 * 链接元素的卡片（m2453 LinkElement、m2377 LinkFallbackCard / SourceButton / SourceIcon）。
 *
 * m2453 LinkElement（网格 m2325 / 多选 m3267 在 hasLinkFooter 时用）：
 *   View container { flex 1, background }（参考版有 hairline surfaceBorder 描边，本版 2026-12-15 用户要求去掉）
 *   ├ View mediaContainer { flex 1, minHeight 0, elevated }：m2375 ElementMedia
 *   └ View footer { 高 LINK_ELEMENT_FOOTER_HEIGHT 24, paddingHorizontal md, row, 居中, gap xxs − 2 }
 *       LinkIcon 12 tertiary + Text title { caption, primary, flexShrink 1 } numberOfLines 1 = getLinkLabel
 *   本版 2026-12-22（用户定）：点链接条在应用内浏览器打开网页，点其余地方照旧进帖子；长按链接条和长按格子一样。
 *   有网页标题的写两行、条高 44，只有域名的一行、高 24（linkElementRules getLinkFooterHeight）
 *
 * m2377 LinkFallbackCard（m2375 ElementMedia 在 getLinkFallbackDomain 非空时画；没有媒体的链接元素）：
 *   View container { flex 1, 居中, overflow hidden, lightElevation } onLayout 记宽
 *   ├ 宽量到后：Text domain { headingMedium, width 90%, primary, 居中, fontSize = getDomainFontSize } numberOfLines 1，域名大写
 *   └ showsSourceButton 时：sourceButtonRow { absolute, top / left / right sm, row, flex-end }
 *       SourceButton { minHeight 44, flexShrink 1, row, 居中, gap 6, paddingVertical xs, paddingLeft sm, paddingRight xxxl,
 *       radius full, 1px surfaceBorder, background, shadows.raised }：SourceIcon（16，依次试 /apple-touch-icon.png、/favicon.ico）+
 *       Text sourceTitle { regularPlus, flexShrink 1, primary } 域名 numberOfLines 1 ellipsize middle +
 *       sourceArrow { absolute, right 10 } ArrowUpRight 18 secondary；点了 m1785 visitElementSite（打开链接）
 *   showsSourceButton 由 m2375 传（元素页上为 true，待确认）
 */
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { LinkIcon } from '../../../components/icons/SvgIcons';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';
import { getDomainFontSize, LINK_ELEMENT_FOOTER_HEIGHT } from '../../../components/linkElementRules';
import { ArrowUpRight } from '../../../components/icons';

/** m2377 模块常量：图标 16、箭头 18；favicon 依次试这些路径 */
const SOURCE_ICON_SIZE = 16;
const SOURCE_ARROW_SIZE = 18;
/** m2465 PressScaleContainer 的 delayLongPress 默认值（格子和链接条共用） */
export const DELAY_LONG_PRESS_MS = 280;
const FAVICON_PATHS = ['/apple-touch-icon.png', '/favicon.ico'];

/** m2453 LinkElement：媒体 + 底部链接条 */
export function LinkElement({
  label,
  url,
  height,
  onLongPress,
  children,
}: {
  label: string;
  url: string;
  height: number;
  onLongPress?: () => void;
  children: ReactNode;
}) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.container}>
      <View style={styles.mediaContainer}>{children}</View>
      <CustomPressable
        testID="masonry.link"
        accessibilityRole="link"
        haptics={false}
        targetScale={1}
        // 条比较矮，往上多接一点；下面是格子边
        hitSlop={{ top: 12 }}
        onPress={() => void openInAppBrowser(url)}
        onLongPress={onLongPress}
        delayLongPress={onLongPress ? DELAY_LONG_PRESS_MS : undefined}
        style={[styles.footer, { height }]}
      >
        <LinkIcon size={12} color={theme.colors.textTertiary} />
        <Text numberOfLines={height > LINK_ELEMENT_FOOTER_HEIGHT ? 2 : 1} style={styles.title}>
          {label}
        </Text>
      </CustomPressable>
    </View>
  );
}

/** m2377 LinkFallbackCard */
export function LinkFallbackCard({ domain, url, showsSourceButton = false }: { domain: string; url: string; showsSourceButton?: boolean }) {
  const [width, setWidth] = useState(0);
  const fontSize = getDomainFontSize(domain, width);
  return (
    <View style={styles.fallbackContainer} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Text numberOfLines={1} style={[styles.domain, { fontSize, lineHeight: fontSize * 1.25 }]}>
          {domain.toUpperCase()}
        </Text>
      ) : null}
      {showsSourceButton ? (
        <View style={styles.sourceButtonRow} pointerEvents="box-none">
          <SourceButton domain={domain} url={url} />
        </View>
      ) : null}
    </View>
  );
}

/** m2377 SourceButton */
function SourceButton({ domain, url }: { domain: string; url: string }) {
  const { theme } = useUnistyles();
  return (
    <CustomPressable style={styles.sourceButton} onPress={() => openInAppBrowser(url).catch(() => {})} accessibilityRole="link">
      <SourceIcon domain={domain} />
      <Text numberOfLines={1} ellipsizeMode="middle" style={styles.sourceTitle}>
        {domain}
      </Text>
      <View style={styles.sourceArrow}>
        <ArrowUpRight size={SOURCE_ARROW_SIZE} color={theme.colors.textSecondary} />
      </View>
    </CustomPressable>
  );
}

/** m2377 SourceIcon：依次试 favicon 路径，都失败时显示链接图标 */
function SourceIcon({ domain }: { domain: string }) {
  const { theme } = useUnistyles();
  const [attempt, setAttempt] = useState(0);
  const path = FAVICON_PATHS[attempt];
  return (
    <View style={styles.sourceIcon}>
      {path ? (
        <Image source={{ uri: `https://${domain}${path}` }} style={styles.sourceIconImage} onError={() => setAttempt((a) => a + 1)} />
      ) : (
        <LinkIcon size={SOURCE_ICON_SIZE - 2} color={theme.colors.textSecondary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  mediaContainer: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surfaceCard,
  },
  footer: {
    paddingHorizontal: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxs,
  },
  title: {
    ...theme.typography.subtext2,
    color: theme.colors.textPrimary,
    flexShrink: 1,
  },
  fallbackContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceCard,
  },
  domain: {
    ...theme.typography.headline2,
    width: '90%',
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  sourceButtonRow: {
    position: 'absolute',
    top: theme.spacing.sm,
    right: theme.spacing.sm,
    left: theme.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  sourceButton: {
    minHeight: 44,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.iconGap,
    paddingVertical: theme.spacing.xs,
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.xxxl,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
    boxShadow: theme.shadows.raised,
  },
  sourceIcon: {
    width: SOURCE_ICON_SIZE,
    height: SOURCE_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceIconImage: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.borderRadius.xxs,
  },
  sourceTitle: {
    ...theme.typography.subtext1Medium,
    flexShrink: 1,
    color: theme.colors.textPrimary,
  },
  sourceArrow: {
    position: 'absolute',
    right: 10,
  },
}));
