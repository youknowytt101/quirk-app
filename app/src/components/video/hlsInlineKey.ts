/**
 * 本服务的 HLS 播放列表地址（`/hls/<id>.m3u8?exp=…&sig=…`）加上 `key=inline`（2026-12-15）：服务端把密钥以 `data:` 地址写进播放列表，
 * 播放器起播不用再单独取一次密钥（少一个到 api 的往返，见 server 的 videoStreams.open）。
 * 只在播放器能读 `data:` 密钥时用：App 的 ExoPlayer（DefaultDataSource 认 data:）、网页的 hls.js（XHR 读 data:）；
 * 浏览器自带的 HLS（Safari 等）不加，照旧取密钥地址。别的地址（mp4、随包资源、已经带 key= 的）原样返回。纯函数
 */
export function withInlineHlsKey(uri: string): string {
  if (!/\/hls\/[^/?#]+\.m3u8\?/.test(uri) || /[?&]key=/.test(uri)) return uri;
  return `${uri}&key=inline`;
}
