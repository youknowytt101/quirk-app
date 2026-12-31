/**
 * 分享一个链接（本版 2026-12-15）：系统分享面板；分享不了时退回复制链接 + 提示。
 * 网页版的 Share.share 只是 navigator.share 的封装，不支持的浏览器（桌面 Chrome / Firefox 等）直接报错，不兜底就是点了没反应；
 * 用户自己关掉分享面板（AbortError）不算失败，不复制。
 */
import { Share } from 'react-native';

import { copyLink } from './copyLink';

export function shareLink(url: string): Promise<void> {
  return Share.share({ message: url }).then(
    () => undefined,
    (error: unknown) => {
      if (error instanceof Error && error.name === 'AbortError') return;
      return copyLink(url).catch(() => {});
    },
  );
}
