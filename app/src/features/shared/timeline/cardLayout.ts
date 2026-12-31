/** 链接卡片 / 文章卡片的尺寸和文字规则（本版自有，2026-12-22）：纯函数，卡片和图片预取共用，保证取的是同一档图 */

/** 链接预览图比这宽的用大图卡（图在上、铺满卡片宽），否则是左边小方图 */
const LINK_LARGE_MIN_ASPECT = 1.5;
/** 大图最扁到这个比例，更扁的裁左右 */
const LINK_LARGE_MAX_ASPECT = 2.2;
const LINK_THUMB = 96;
/** 文章封面固定 5:2 */
export const ARTICLE_COVER_ASPECT = 5 / 2;

/** 链接预览图的框；width 是卡片宽 */
export function linkImageBox(aspectRatio: number, width: number): { large: boolean; width: number; height: number } {
  if (!(aspectRatio >= LINK_LARGE_MIN_ASPECT)) return { large: false, width: LINK_THUMB, height: LINK_THUMB };
  return { large: true, width, height: width / Math.min(aspectRatio, LINK_LARGE_MAX_ASPECT) };
}

/** 有链接卡片时，文案末尾同一个网址不再显示（卡片已经是它了）；写在中间的留着 */
export function withoutTrailingUrl(text: string, url: string): string {
  const trimmed = text.trimEnd();
  if (!url || !trimmed.endsWith(url)) return text;
  const rest = trimmed.slice(0, -url.length);
  // 前面紧挨着别的字，说明是另一个更长的地址的一部分
  return rest === '' || /\s$/.test(rest) ? rest.trimEnd() : text;
}
