/** 当前视频有几档清晰度：要用到时（开菜单，或选了固定档）才去取一次播放列表。null = 还在取；取不到按只有一档 */
import { useEffect, useState } from 'react';

import { parseMasterPlaylist, type HlsVariant } from '@quirk/core/hlsVariants';

const NONE: HlsVariant[] = [];

export function useVideoVariants(uri: string | null, enabled: boolean): HlsVariant[] | null {
  // 签名会换，按路径认同一个视频
  const path = uri != null && /\/hls\/[^/?#]+\.m3u8\?/.test(uri) ? uri.split('?')[0]! : null;
  const [loaded, setLoaded] = useState<{ path: string; variants: HlsVariant[] } | null>(null);
  const have = loaded != null && loaded.path === path;
  useEffect(() => {
    if (!enabled || path == null || uri == null || have) return;
    let active = true;
    fetch(uri)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((text) => {
        if (active) setLoaded({ path, variants: parseMasterPlaylist(text) });
      })
      .catch(() => {
        if (active) setLoaded({ path, variants: NONE });
      });
    return () => {
      active = false;
    };
  }, [enabled, path, uri, have]);
  if (path == null) return NONE;
  return have ? loaded.variants : null;
}
