/**
 * web 端：iPhone / iPod / iPad 算苹果设备（iPadOS 的 Safari 报成 Mac，用触点数区分，同 web/backHandler.ts）。
 * 原生端见 deviceKind.ts。
 */
export function isAppleMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|od|ad)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
