/**
 * 主页社交链接：
 * - getSocialLinks 照m3318 getSocialLinks：固定顺序 instagram / twitter / tiktok / spotify / website，
 *   有值的才留下（instagram 取 instagram ?? instagramUrl，twitter 取 twitter ?? twitterUrl，tiktok 取 tikTok ?? tiktokUrl），
 *   exclude 里的去掉。主页头部（m3315）传 exclude ['website']，再由 m3317 截前 2 个画成图标按钮。
 * - openSocialLink 照m3332 handleProfileAction 的社交分支 + m3333 openExternalSocialLink：
 *   instagram / twitter / tiktok 先取 *Url 再退回用户名；值去空格后为空不打开；
 *   http(s) 开头原样打开，像域名的补 https://，否则拼「基址/前缀+去掉开头 @ 的用户名」，用应用内浏览器打开。
 * - wechat 是本版自有：点了复制微信号（没有网页可开）。
 * - 2026-11-25 用户要求：顺序 抖音（tiktok）/ 微信 / 与你 / QQ / Telegram 在前，加 facebook / telegram（开网页）、qq / yuni 与你（没有网页，点了复制）。
 * - normalizeUrl 照m2283 normalizeUrl（m3316 handleOpenUrl 点网站时用）。
 */
import type { ProfileDetails } from '@quirk/data';
import { copyLink } from '../../utils/copyLink';
import { openInAppBrowser } from '../../utils/openInAppBrowser';

export type SocialLinkKey = 'tiktok' | 'wechat' | 'instagram' | 'twitter' | 'spotify' | 'facebook' | 'telegram' | 'qq' | 'yuni' | 'website';

const HTTP_PREFIX = /^https?:\/\//i;
const LOOKS_LIKE_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i;

export function getSocialLinks(
  profile: Pick<ProfileDetails, 'socialLinks' | 'websiteUrl'> | null | undefined,
  options: { exclude?: SocialLinkKey[] } = {},
): SocialLinkKey[] {
  const exclude = options.exclude ?? [];
  const links = profile?.socialLinks;
  const entries: [SocialLinkKey, string | undefined][] = [
    ['tiktok', links?.tikTok || links?.tiktokUrl],
    ['wechat', links?.wechat],
    ['yuni', links?.yuni],
    ['qq', links?.qq],
    ['telegram', links?.telegram],
    ['instagram', links?.instagram || links?.instagramUrl],
    ['twitter', links?.twitter || links?.twitterUrl],
    ['facebook', links?.facebook],
    ['spotify', links?.spotify],
    ['website', profile?.websiteUrl],
  ];
  return entries.flatMap(([key, value]) => (value && !exclude.includes(key) ? [key] : []));
}

export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (HTTP_PREFIX.test(trimmed)) return trimmed;
  return LOOKS_LIKE_DOMAIN.test(trimmed) ? `https://${trimmed}` : trimmed;
}

/** m3316 handleOpenUrl */
export async function openWebsite(url: string) {
  const normalized = normalizeUrl(url);
  if (!normalized) return;
  await openInAppBrowser(normalized);
}

/** m3333 openExternalSocialLink(value, baseUrl, prefix = '') */
async function openExternalSocialLink(value: string, baseUrl: string, prefix = '') {
  const trimmed = value.trim();
  if (!trimmed) return;
  let url = trimmed;
  if (!HTTP_PREFIX.test(trimmed)) {
    url = LOOKS_LIKE_DOMAIN.test(trimmed) ? `https://${trimmed}` : `${baseUrl.replace(/\/+$/, '')}/${prefix}${trimmed.replace(/^@/, '')}`;
  }
  await openInAppBrowser(url);
}

/** m3332 handleProfileAction 的 instagram / spotify / tiktok / twitter 分支 */
export function openSocialLink(profile: Pick<ProfileDetails, 'socialLinks' | 'websiteUrl'>, key: SocialLinkKey) {
  const links = profile.socialLinks;
  switch (key) {
    case 'instagram': {
      const value = links?.instagramUrl ?? links?.instagram;
      return value != null ? openExternalSocialLink(value, 'https://instagram.com') : undefined;
    }
    case 'twitter': {
      const value = links?.twitterUrl ?? links?.twitter;
      return value != null ? openExternalSocialLink(value, 'https://x.com') : undefined;
    }
    case 'tiktok': {
      const value = links?.tiktokUrl ?? links?.tikTok;
      return value != null ? openExternalSocialLink(value, 'https://www.tiktok.com', '@') : undefined;
    }
    case 'spotify':
      return links?.spotify != null ? openExternalSocialLink(links.spotify, 'https://open.spotify.com') : undefined;
    case 'wechat':
      // 微信号没有网页链接：复制到剪贴板并提示（本版自有）
      return links?.wechat?.trim() ? copyLink(links.wechat.trim(), 'toast.wechatCopied') : undefined;
    case 'facebook':
      return links?.facebook != null ? openExternalSocialLink(links.facebook, 'https://www.facebook.com') : undefined;
    case 'telegram':
      return links?.telegram != null ? openExternalSocialLink(links.telegram, 'https://t.me') : undefined;
    case 'qq':
      // QQ 号、与你账号同微信：没有公开主页链接，复制
      return links?.qq?.trim() ? copyLink(links.qq.trim(), 'toast.qqCopied') : undefined;
    case 'yuni':
      return links?.yuni?.trim() ? copyLink(links.yuni.trim(), 'toast.yuniCopied') : undefined;
    case 'website':
      // 主页头部把 website 排除在图标外（m3315 exclude ['website']），网站走简介下的文字链接
      return profile.websiteUrl ? openWebsite(profile.websiteUrl) : undefined;
  }
}
