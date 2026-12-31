/**
 * Skia 图（卡片 / 画布截图）→ 本地 PNG 文件。合集分享「下载」和画布分享共用。
 * Skia 没有直接写文件的接口：编码成 base64 PNG，经 expo-image-manipulator 落到缓存目录。
 */
import { ImageFormat, type SkImage } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

export async function saveSkImageToFile(image: SkImage): Promise<{ uri: string; width: number; height: number }> {
  const base64 = image.encodeToBase64(ImageFormat.PNG, 100);
  const rendered = await ImageManipulator.manipulate(`data:image/png;base64,${base64}`).renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/**
 * 分享卡片图片：存成 PNG → expo-sharing 调系统分享面板（安卓走 FileProvider 的 content://）。
 * 系统不支持文件分享时退回分享链接。image 为 null（卡片还没画出来）也退回链接
 */
export async function shareSkImage(image: SkImage | null, fallbackLink: string, dialogTitle?: string) {
  if (image != null && (await Sharing.isAvailableAsync())) {
    const saved = await saveSkImageToFile(image);
    await Sharing.shareAsync(saved.uri, { mimeType: 'image/png', dialogTitle });
    return;
  }
  await Share.share({ message: fallbackLink });
}
