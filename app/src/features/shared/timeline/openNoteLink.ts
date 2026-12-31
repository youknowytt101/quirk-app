/** 点了正文里的网址 / #话题 / @用户名（./noteLinks）：时间线卡片和帖子页共用 */
import { pushGlobalSearch } from '../../../state/globalSearchRequest';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';
import type { NoteLink } from './noteLinks';

export function openNoteLink(link: NoteLink, openProfile: (userId: string) => void) {
  if (link.kind === 'mention') openProfile(link.userId);
  else if (link.kind === 'topic') pushGlobalSearch({ searchTerm: link.topic });
  else void openInAppBrowser(link.url);
}
