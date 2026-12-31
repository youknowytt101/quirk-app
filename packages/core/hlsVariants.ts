/**
 * 本服务 HLS 地址上的两件事（2026-12-24，视频页菜单）：有几档清晰度，整段 mp4 的下载地址。都是纯函数，服务端见 videoStreams.ts。
 */

/** 一档：地址和短边像素 */
export type HlsVariant = { url: string; height: number };

/** 主播放列表里的各档，高的在前；只有一档时服务端给的是分片列表，返回空 */
export function parseMasterPlaylist(text: string): HlsVariant[] {
  const lines = text.split('\n').map((line) => line.trim());
  const variants: HlsVariant[] = [];
  lines.forEach((line, i) => {
    if (!line.startsWith('#EXT-X-STREAM-INF:')) return;
    const size = /RESOLUTION=(\d+)x(\d+)/.exec(line);
    const url = lines[i + 1];
    if (size && url && !url.startsWith('#')) variants.push({ url, height: Math.min(Number(size[1]), Number(size[2])) });
  });
  return variants.sort((a, b) => b.height - a.height);
}

/** 播放地址换成整段 mp4 的地址；本来就是 mp4 的原样返回 */
export function videoFileUrl(uri: string): string {
  return uri.replace(/(\/hls\/[^/?#.]+)\.m3u8\?/, '$1.mp4?').replace(/&key=inline\b/, '');
}
