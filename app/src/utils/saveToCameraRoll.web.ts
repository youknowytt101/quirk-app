/**
 * 「存到相册」的 web 实现（对应m2109 元素菜单「Save to camera roll」，原生版见 saveToCameraRoll.ts）：浏览器没有相册，改成下载文件。
 * 跨域的签名媒体地址上 <a download> 不生效，所以先 fetch 成 Blob 再用本地对象地址触发下载（媒体域名要放行 CORS）。
 * 下载失败就报 saveToCameraRollFailed（不退到 window.open：已经在 await 之后，不算用户点击，会被弹窗拦截）。提示文案沿用原生版的几个键。
 */
import { Asset as BundledAsset } from 'expo-asset';
import type { ImageSourcePropType } from 'react-native';

import { useToastStore } from '../state/toastStore';

type T = (key: string) => string;

function sourceUri(source: ImageSourcePropType): string | null {
  if (typeof source === 'number') return BundledAsset.fromModule(source).uri;
  if (source && !Array.isArray(source) && typeof source === 'object' && 'uri' in source && source.uri) return source.uri;
  return null;
}

function fileNameFrom(uri: string, type: string) {
  const last = decodeURIComponent(new URL(uri, window.location.href).pathname.split('/').pop() ?? '');
  if (/\.[a-z0-9]{2,5}$/i.test(last)) return last;
  const ext = type.split('/')[1]?.split(';')[0] || 'jpg';
  return `quirk-${Date.now()}.${ext}`;
}

export async function saveToCameraRoll(source: ImageSourcePropType | null | undefined, t: T): Promise<void> {
  const toast = useToastStore.getState();
  const uri = source == null ? null : sourceUri(source);
  if (uri == null) {
    toast.showError({ text: t('toast.noMediaToSave') });
    return;
  }
  toast.showInfo({ text: t('toast.savingToCameraRoll') });
  try {
    const res = await fetch(uri);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = fileNameFrom(uri, blob.type);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
    toast.showSuccess({ text: t('toast.savedToCameraRoll') });
  } catch {
    toast.showError({ text: t('toast.saveToCameraRollFailed') });
  }
}
