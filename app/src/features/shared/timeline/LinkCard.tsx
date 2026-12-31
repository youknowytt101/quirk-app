/**
 * 时间线的链接卡片（本版自有，2026-12-22 用户要求）：预览图 + 域名 + 标题，一整块圆角底，无描边。
 * 横图在上面铺满；方图 / 竖图是左边小方图；没有预览图的左边画链接图标，X 直播画 X 图标（2026-12-22 用户要求）（纯文字帖正文里的网址，服务端取到预览之前也是这样）。点按由外层卡片处理（TimelinePost）：在应用内浏览器打开。
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import { LinkIcon, XIcon } from '../../../components/icons/SvgIcons';
import { getHostFromUrl, getLinkTitle, isXLiveUrl } from '../../../components/linkElementRules';
import { linkImageBox } from './cardLayout';
import { MediaCell, TIMELINE_MEDIA_RADIUS } from './TimelineMedia';

export function LinkCard({ element, url, width }: { element: FeedElement; url: string; width: number }) {
  const { theme } = useUnistyles();
  const { t } = useTranslation();
  const host = getHostFromUrl(url);
  const live = isXLiveUrl(url);
  // 没有标题的用网址本身（去掉协议和末尾斜杠）
  const title = getLinkTitle(element) ?? (live ? t('element.xLive') : url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''));
  const box = element.link ? linkImageBox(element.aspectRatio, width) : null;
  const row = box?.large !== true;
  return (
    <View testID="timeline.linkCard" style={[styles.root, row && styles.row, { width }]}>
      {box ? (
        <MediaCell element={element} width={box.width} height={box.height} active={false} hideSound />
      ) : (
        <View style={styles.icon}>
          {live ? <XIcon size={24} color={theme.colors.textPrimary} /> : <LinkIcon size={24} color={theme.colors.textTertiary} />}
        </View>
      )}
      <View style={[styles.text, row && styles.rowText]}>
        {host && host !== title ? (
          <Text style={styles.host} numberOfLines={1}>
            {host}
          </Text>
        ) : null}
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { borderRadius: TIMELINE_MEDIA_RADIUS, overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  text: { padding: theme.spacing.sm, gap: theme.spacing.xxxs },
  rowText: { flex: 1, minWidth: 0 },
  host: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  title: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
}));
