/**
 * 本版 2026-12-04：链接卡片帖的网页预览（docs/integration/POST_TYPES.md 3.2）。
 * 服务端不替客户端请求任意网址（防 SSRF），所以 App 自己取网页、读 Open Graph：
 * 标题 og:title → twitter:title → <title>；图 og:image → twitter:image（相对地址按最终网址补全）。
 * 发布时预览图经 uploadImage 传上去，和标题一起交给 createFromUrl 的 preview。
 * 取不到（超时、不是 HTML、没有这些标签）返回 null，发布页照旧显示域名卡。
 */

export type WebPreview = { title: string | null; imageUrl: string | null };

const TIMEOUT_MS = 8000;
/** 只看网页开头这么多字符（meta 都在 <head> 里） */
const HEAD_CHARS = 300_000;
const TITLE_MAX = 300;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** <meta property|name="key" content="..."> 的 content（属性顺序不限） */
function metaContent(head: string, key: string): string | null {
  const tags = head.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const name = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() !== key) continue;
    const content = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    const value = content == null ? '' : decodeEntities(content).trim();
    if (value) return value;
  }
  return null;
}

function absoluteHttpUrl(value: string | null, base: string): string | null {
  if (!value) return null;
  try {
    const u = new URL(value, base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** 从 HTML 里读预览（单测用；fetchWebPreview 取完网页调它） */
export function parseWebPreview(html: string, pageUrl: string): WebPreview | null {
  const head = html.slice(0, HEAD_CHARS);
  const docTitle = /<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1];
  const rawTitle = metaContent(head, 'og:title') ?? metaContent(head, 'twitter:title') ?? (docTitle ? decodeEntities(docTitle).trim() : null);
  const title = rawTitle ? rawTitle.replace(/\s+/g, ' ').slice(0, TITLE_MAX) : null;
  const imageUrl = absoluteHttpUrl(metaContent(head, 'og:image') ?? metaContent(head, 'og:image:url') ?? metaContent(head, 'twitter:image'), pageUrl);
  return title || imageUrl ? { title: title || null, imageUrl } : null;
}

export async function fetchWebPreview(url: string): Promise<WebPreview | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'text/html,application/xhtml+xml' } });
    if (!res.ok || !(res.headers.get('content-type') ?? '').toLowerCase().includes('html')) return null;
    const html = await res.text();
    return parseWebPreview(html, res.url || url);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
