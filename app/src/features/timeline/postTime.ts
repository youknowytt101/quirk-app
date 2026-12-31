/** 单列卡片上的发布时间（同 X）：不满 7 天是相对时间，满了显示日期（2026-12-22 从 TimelinePost 抽出来，和文章行共用） */
import { useTranslation } from 'react-i18next';

import { timeAgoParts, timelineDate } from '@quirk/core/timeAgo';

export function usePostTime(createdAt: string | undefined): string | null {
  const { t, i18n } = useTranslation();
  if (createdAt == null) return null;
  const date = timelineDate(createdAt, i18n.language);
  if (date != null) return date;
  const age = timeAgoParts(createdAt);
  return age == null ? null : age.count === 0 ? t('timeAgo.justNow') : t(`timeAgo.${age.unit}`, { count: age.count });
}
