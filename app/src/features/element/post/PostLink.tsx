/**
 * 帖子页的外链（本版自有，2026-12-22）：标题 + 域名一行，点了在应用内浏览器打开。
 * 有预览图的：图照普通媒体画在上面（PostMedia），这一条接在下面；没有预览图的只有这一条，不再画一大块域名。
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import { ArrowUpRight } from '../../../components/icons';
import { LinkIcon, XIcon } from '../../../components/icons/SvgIcons';
import { getHostFromUrl, isXLiveUrl } from '../../../components/linkElementRules';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';

export function PostLink({ url, title }: { url: string; title: string | null }) {
  const { theme } = useUnistyles();
  const host = getHostFromUrl(url) ?? url;
  const { t } = useTranslation();
  const live = isXLiveUrl(url);
  const heading = title ?? (live ? t('element.xLive') : null);
  return (
    <CustomPressable testID="post.link" accessibilityRole="link" style={styles.root} onPress={() => void openInAppBrowser(url)}>
      {live ? <XIcon size={20} color={theme.colors.textPrimary} /> : <LinkIcon size={20} color={theme.colors.textTertiary} />}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>
          {heading || host}
        </Text>
        <Text style={styles.host} numberOfLines={1}>
          {heading ? host : url}
        </Text>
      </View>
      <ArrowUpRight size={18} color={theme.colors.textTertiary} />
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginHorizontal: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
  },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  host: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
}));
