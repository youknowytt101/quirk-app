/**
 * 应用级图片组件（m1206 Image，包 expo-image）。缺省值照参考版：
 * - autoplay false、contentFit 'fill'、allowDownscaling true
 * - source 是字符串 URL 时：withHeightResize 给了就加 `h=<withHeightResize × PixelRatio>&fit=cover`（m1207 withImageHeightParams）；
 *   headers 给了就包成 `{ uri, headers }`
 * - recyclingKey：字符串 source 用它本身，`{ uri }` 用 uri（列表复用格子时不串图）
 * - 有 placeholder 时 transition 强制为 0
 * 其余属性原样透传（调用方显式传的 recyclingKey 会覆盖上面算出来的）。
 *
 * 【本版专有】source 还可以是随包资源号（引导页等随包图片）：recyclingKey 用 String(资源号)，不加 URL 参数。
 * 【本版新增】cacheKey（FRONTEND_PAID_PLAN 批 4）：网络图片按它存磁盘缓存，不按 URL。目标后端的原图是短期签名 URL，
 * 每次拿到的地址都不一样，按 URL 缓存会反复下载；调用方传 `元素 id:用途`（docs/integration/ARCHITECTURE.md 第二节）。
 * 随包资源号没有 URL，忽略它。
 * 【C-01 新增】网络图片 URL 换成地址池当前的媒体域名（data/endpoints mediaUrl）；换过域名又没给 cacheKey 时，
 * 用主域名写法的 URL 当 cacheKey，换域名不重新下载。加载失败回报给媒体池（30 秒 5 次重探）。
 */
import { Image, type ImageProps } from 'expo-image';
import { PixelRatio } from 'react-native';

import { canonicalMediaUrl, mediaUrl, reportMediaError } from '@quirk/data/endpoints';
import { withImageHeightParams } from '@quirk/core/imageUrl';

const PIXEL_RATIO = PixelRatio.get();

export type AppImageProps = Omit<ImageProps, 'source'> & {
  source?: ImageProps['source'] | string | null;
  /** 按显示高度（dp）给 URL 加 h 参数 */
  withHeightResize?: number;
  headers?: Record<string, string>;
  /** 磁盘缓存键（网络图片才生效）；不给就按 URL */
  cacheKey?: string;
};

function recyclingKeyOf(source: AppImageProps['source']): string | undefined {
  if (typeof source === 'string') return source;
  if (typeof source === 'number') return String(source);
  if (source != null && !Array.isArray(source) && typeof source === 'object' && 'uri' in source && typeof source.uri === 'string') {
    return source.uri;
  }
  return undefined;
}

export function AppImage({
  source,
  autoplay = false,
  contentFit = 'fill',
  allowDownscaling = true,
  cachePolicy,
  headers,
  onLoadStart,
  onLoad,
  onError,
  placeholder,
  transition,
  withHeightResize,
  cacheKey,
  ...rest
}: AppImageProps) {
  let resolved: ImageProps['source'] | string | null | undefined = source;
  if (typeof source === 'string') {
    const raw = withHeightResize ? withImageHeightParams(source, withHeightResize * PIXEL_RATIO) : source;
    const uri = mediaUrl(raw);
    const canonical = canonicalMediaUrl(raw);
    const key = cacheKey ?? (canonical !== uri ? canonical : undefined);
    resolved = headers != null || key != null ? { uri, ...(headers != null ? { headers } : null), ...(key != null ? { cacheKey: key } : null) } : uri;
  } else if (source != null && !Array.isArray(source) && typeof source === 'object' && 'uri' in source && typeof source.uri === 'string' && source.uri) {
    const uri = mediaUrl(source.uri);
    const canonical = canonicalMediaUrl(source.uri);
    const key = cacheKey ?? source.cacheKey ?? (canonical !== uri ? canonical : undefined);
    if (uri !== source.uri || key !== source.cacheKey) resolved = { ...source, uri, ...(key != null ? { cacheKey: key } : null) };
  }
  return (
    <Image
      recyclingKey={recyclingKeyOf(resolved)}
      source={resolved}
      autoplay={autoplay}
      cachePolicy={cachePolicy}
      contentFit={contentFit}
      allowDownscaling={allowDownscaling}
      onLoadStart={onLoadStart}
      onLoad={onLoad}
      onError={(event) => {
        reportMediaError();
        onError?.(event);
      }}
      placeholder={placeholder}
      transition={placeholder != null ? 0 : transition}
      {...rest}
    />
  );
}
