/**
 * 链接元素的判定与标签（m2454 getHostFromUrl / getLinkLabel / isLinkElement / hasLinkFooter，
 * 以及 m1725 getLinkFallbackDomain）。
 *
 * 参考版：
 * - getHostFromUrl(url)：normalizeUrl 后 new URL().hostname 去掉 www.，失败 null
 * - getLinkLabel(element)：articleTitle trim 非空 → 它；否则 getHostFromUrl(getElementResolvedUrl) ?? url.trim()；都没有 → 'Link'
 * - isLinkElement(element)：resolvedUrl 含 'twitter.com' 或 'x.com/' → false；
 *   否则 contentType === Link 或 type ∈ {Website, FromUrl, Article} 或 __typename === 'WebsiteElementTile' → true
 * - hasLinkFooter(element)：isLinkElement 且 getLinkFallbackDomain == null（有媒体，走 m2453 LinkElement：媒体 + 底部链接条）
 * - getLinkFallbackDomain(element)：链接元素、没有媒体（hasElementMedia false）、不是 YouTube，且 url 是 http(s) → 域名（去 www.），否则 null
 *   （有它时 m2375 画 m2377 LinkFallbackCard）
 *
 * 本版 2026-12-22（用户定）：只有文字、正文里带网址的帖子（还没取到网页预览的外链、X 直播）格子下面也有链接条，写域名；带图 / 视频的不加，保持纯图。
 *
 * 本版的 FeedElement：有媒体的链接元素挂 link（url / articleTitle），没媒体的链接元素是 text { kind 'url', body: url }。
 */
import type { FeedElement } from '@quirk/data';

/** m2453 LINK_ELEMENT_FOOTER_HEIGHT */
export const LINK_ELEMENT_FOOTER_HEIGHT = 24;
/** 本版 2026-12-22：有网页标题的链接条放两行（很多网站的预览图都一样，全靠标题分辨） */
const LINK_TITLE_FOOTER_HEIGHT = 44;

type LinkLike = Pick<FeedElement, 'link' | 'text'>;

/** m2454 getHostFromUrl */
export function getHostFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    // 原 normalizeUrl：没有协议时补 https://
    const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    const host = new URL(normalized).hostname;
    return host ? host.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}

/** m1725 getElementResolvedUrl（本版：link.url 或 url 文字元素的正文） */
export function getElementResolvedUrl(element: LinkLike): string | null {
  if (element.link) return element.link.url;
  if (element.text?.kind === 'url') return element.text.body;
  return null;
}

/** m2454 isLinkElement */
export function isLinkElement(element: LinkLike): boolean {
  const url = getElementResolvedUrl(element);
  if (url?.includes('twitter.com') === true || url?.includes('x.com/') === true) return false;
  return element.link != null || element.text?.kind === 'url';
}

/** m1725 getLinkFallbackDomain */
export function getLinkFallbackDomain(element: LinkLike): string | null {
  if (!isLinkElement(element) || element.link != null) return null;
  const url = getElementResolvedUrl(element);
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const host = new URL(url).hostname;
    return host ? host.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}

/** 网址末尾的句读不算；括号成对时（维基百科那类地址）留着 */
export function trimUrl(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url[url.length - 1]!;
    const unpairedParen = last === ')' && url.split(')').length > url.split('(').length;
    if (!unpairedParen && !'.,!?;:]'.includes(last)) return url;
    url = url.slice(0, -1);
  }
}

/**
 * 链接卡片的地址（2026-12-22 用户要求：带网址的帖子一律画预览卡片）：链接元素的网址，或纯文字帖正文里的第一个网址。
 * 后一种是服务端还没取到标题和图（server content/linkPreview.ts）的，先画只有域名的小卡。带图 / 视频的帖子返回 null
 */
export function getLinkCardUrl(element: LinkLike): string | null {
  if (element.text?.kind !== 'note') return getElementResolvedUrl(element) || null;
  const raw = /https?:\/\/[!#-&(-;=?-~]+/i.exec(element.text.body)?.[0];
  return raw ? trimUrl(raw) : null;
}

/**
 * 这条的主体是不是图 / 视频。全站点开内容只看这一条（2026-12-24 用户要求统一）：
 * 是 → 点画面进全屏看图页；文字、链接、文章 → 进帖子页。只有 id 没有图的（通知、分享链接）也进帖子页
 */
export function isMediaPost(element: Partial<FeedElement>): boolean {
  return element.image != null && element.text == null && element.isArticle !== true && getLinkCardUrl(element) == null;
}

/** 网页标题；没有返回 null */
export function getLinkTitle(element: LinkLike): string | null {
  return (element.link?.articleTitle ?? element.text?.title)?.trim() || null;
}

/** X 直播页（来源不给标题和图，卡片标题由界面写「X 直播」） */
export const isXLiveUrl = (url: string | null): boolean => url != null && /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/i\/(?:broadcasts|spaces)\//i.test(url);

/** 链接条点开的地址；没有链接条返回 null */
export function getLinkFooterUrl(element: LinkLike): string | null {
  if (element.text?.kind === 'note' || getLinkTitle(element)) return getLinkCardUrl(element);
  return isLinkElement(element) && getLinkFallbackDomain(element) == null ? getElementResolvedUrl(element) : null;
}

/** m2454 hasLinkFooter */
export function hasLinkFooter(element: LinkLike): boolean {
  return getLinkFooterUrl(element) != null;
}

/** 链接条的高（格子高 = 内容高 + 它）；没有链接条是 0 */
export function getLinkFooterHeight(element: LinkLike): number {
  if (!hasLinkFooter(element)) return 0;
  return getLinkTitle(element) ? LINK_TITLE_FOOTER_HEIGHT : LINK_ELEMENT_FOOTER_HEIGHT;
}

/** m2454 getLinkLabel */
export function getLinkLabel(element: LinkLike): string {
  const title = getLinkTitle(element);
  if (title) return title;
  const url = getLinkFooterUrl(element) ?? getElementResolvedUrl(element);
  return getHostFromUrl(url) ?? url?.trim() ?? 'Link';
}

/** m2377 getDomainFontSize：宽 × min(0.16, 1.1 / max(1, 域名长度)) */
export function getDomainFontSize(domain: string, width: number): number {
  return width * Math.min(0.16, 1.1 / Math.max(1, domain.length));
}
