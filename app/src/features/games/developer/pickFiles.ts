/**
 * 开发者后台选文件（App）：游戏包用 expo-document-picker（2026-12-20 起的新安装包才有原生模块，老包探测不到就不给传包，只能贴链接），
 * 封面用 expo-image-picker（系统照片选择器）。网页版见 pickFiles.web.ts。
 * 拿到的是拷进缓存目录的 file:// 地址，上传时读成 Blob（@quirk/data/api/upload）。
 */
import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';

export type PickedFile = { uri: string; name: string };

/** 这个安装包能不能选 zip / html（老包没有 ExpoDocumentPicker） */
export const CAN_PICK_PACKAGE = requireOptionalNativeModule('ExpoDocumentPicker') != null;

export async function pickPackage(): Promise<PickedFile | null> {
  if (!CAN_PICK_PACKAGE) return null;
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'application/x-zip-compressed', 'text/html'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, name: asset.name } : null;
}

export async function pickCover(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, name: asset.fileName ?? 'cover.jpg' } : null;
}
