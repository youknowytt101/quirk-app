/**
 * 存到系统相册（对应m2109 元素菜单「Save to camera roll」调用的存媒体工具：
 * 参数 remoteUri / fileNamePrefix `element-<id>` / isVideo，提示依次 savingToCameraRoll →
 * savedToCameraRoll | saveToCameraRollFailed；没权限 errors.cameraRollPermission；没有媒体 noMediaToSave）。
 *
 * 图可以是随包资源（require 数字）、本地 file:// uri 或远程 https 地址：随包资源和远程图先用 expo-asset 落到本地再存。
 * 只申请写入权限（expo-media-library requestPermissionsAsync(writeOnly = true)）。
 * 存的是原图本身；参考版远程图会先下载并按 fileNamePrefix 命名，这里随包资源保留原文件名。
 */
import { Asset as BundledAsset } from 'expo-asset';
import { Asset as LibraryAsset, requestPermissionsAsync } from 'expo-media-library';
import type { ImageSourcePropType } from 'react-native';

import { reportDeviceError } from '../observability/reportDeviceError';
import { useToastStore } from '../state/toastStore';

type T = (key: string) => string;

/** 远程地址路径里的扩展名（`/media/<uuid>.jpg?exp=…&sig=…` → jpg）；取不到按 jpg */
function remoteExtension(uri: string): string {
  const path = uri.split(/[?#]/)[0] ?? '';
  const match = /\.([a-z0-9]{2,5})$/i.exec(path);
  return match ? match[1]!.toLowerCase() : 'jpg';
}

async function toLocalUri(source: ImageSourcePropType): Promise<string | null> {
  if (typeof source === 'number') {
    const asset = BundledAsset.fromModule(source);
    await asset.downloadAsync();
    return asset.localUri ?? null;
  }
  if (source && !Array.isArray(source) && typeof source === 'object' && 'uri' in source && source.uri) {
    const uri = source.uri;
    // 远程图（元素媒体，2026-12-15 修）：媒体库只收本地文件，且按扩展名判类型（Asset.create → MimeType.from），
    // 所以先用 expo-asset 下到缓存目录、文件名带上原扩展名（签名参数在 query 里，不能让它混进扩展名）
    if (/^https?:\/\//i.test(uri)) {
      const asset = new BundledAsset({ name: 'element', type: remoteExtension(uri), hash: null, uri });
      await asset.downloadAsync();
      return asset.localUri ?? null;
    }
    return uri;
  }
  return null;
}

export async function saveToCameraRoll(source: ImageSourcePropType | null | undefined, t: T): Promise<void> {
  const toast = useToastStore.getState();
  if (source == null) {
    toast.showError({ text: t('toast.noMediaToSave') });
    return;
  }
  const permission = await requestPermissionsAsync(true);
  if (!permission.granted) {
    toast.showError({ text: t('errors.cameraRollPermission') });
    return;
  }
  toast.showInfo({ text: t('toast.savingToCameraRoll') });
  try {
    const localUri = await toLocalUri(source);
    if (localUri == null) {
      toast.showError({ text: t('toast.noMediaToSave') });
      return;
    }
    await LibraryAsset.create(localUri);
    toast.showSuccess({ text: t('toast.savedToCameraRoll') });
  } catch (e) {
    reportDeviceError(e, 'save-to-camera-roll');
    toast.showError({ text: t('toast.saveToCameraRollFailed') });
  }
}
