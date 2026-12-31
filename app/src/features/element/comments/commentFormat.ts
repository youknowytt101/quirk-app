/**
 * 互动面板的文字格式化（数字、短写数字、上传日期、评论错误文案），2026-12-05 从 ElementInteractionSheet.tsx 拆出来。
 */
import { CommentError } from '@quirk/data/models/comments';

/** 元素 caption 里 `<n>…</n>` 标的是可点标签（ElementDescription），这里只显示文字 */
export const plainCaption = (caption: string | undefined) => (caption ?? '').replace(/<\/?n>/g, '').trim();

export function formatCount(n: number, lang: string) {
  try {
    return new Intl.NumberFormat(lang).format(n);
  } catch {
    return String(n);
  }
}

/** 图标排的数字：短写（1.2K / 1.2万），2026-12-19 挪到 utils/compactCount.ts */
export { formatCompactCount } from '../../../utils/compactCount';

export function formatUploadDate(iso: string, lang: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function errorText(e: unknown, t: (k: string) => string, fallback: string) {
  if (e instanceof CommentError) {
    if (e.code === 'COMMENT_TOO_LONG') return t('comments.tooLong');
    if (e.code === 'RATE_LIMITED') return t('comments.rateLimited');
    if (e.code === 'NOT_FOUND') return t('comments.notFound');
  }
  return fallback;
}
