/**
 * 本机是不是 iPhone / iPad（2026-12-16 侧边栏下载按钮用：苹果设备不能装 APK）。
 * 原生端看 Platform.OS；web 端看浏览器 User-Agent，见 deviceKind.web.ts。
 */
import { Platform } from 'react-native';

export function isAppleMobileDevice(): boolean {
  return Platform.OS === 'ios';
}
