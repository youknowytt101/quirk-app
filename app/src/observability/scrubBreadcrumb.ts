/**
 * Sentry 会把出错前的网络请求一起带上（面包屑），这里去掉地址里的敏感部分：
 * 签名参数（/media、/hls 的 exp + sig）只留路径；data: 地址只留类型（网页版播放器把视频密钥和播放列表当 data: 地址读）。
 */
type Breadcrumb = { data?: Record<string, unknown> };

export function scrubUrl(url: string): string {
  if (url.startsWith('data:')) return url.slice(0, /[;,]/.exec(url)?.index ?? 5);
  return url.split(/[?#]/)[0]!;
}

export function scrubBreadcrumb<T extends Breadcrumb>(breadcrumb: T): T {
  const url = breadcrumb.data?.url;
  if (typeof url === 'string') breadcrumb.data = { ...breadcrumb.data, url: scrubUrl(url) };
  return breadcrumb;
}
