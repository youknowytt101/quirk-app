/**
 * AI 对话加图：拍一张或从相册选（AI 页和帖子页的 AI 面板共用，2026-12-22 从 AssistantScreen 拆出来）。
 */
import * as ImagePicker from 'expo-image-picker';
import type { TFunction } from 'i18next';
import { Linking, Platform } from 'react-native';

import type { AssistantImage } from '@quirk/data/queries/assistantQueries';
import { appAlert } from '../../components/AppAlert';
import { useToastStore } from '../../state/toastStore';

/** 选图进行中：附件钮和菜单里几个入口，连点时只开一次相册（重复调会抛「已有选图在进行」） */
let picking = false;

export type ImageFrom = 'camera' | 'library';
/** 网页版不列「拍照」：手机浏览器的选图窗口里自带，电脑上没有 */
export const HAS_CAMERA = Platform.OS !== 'web';

/** 相机要先授权；拒绝过、系统不再弹窗的，提示去系统设置开 */
async function cameraAllowed(t: TFunction): Promise<boolean> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted && !permission.canAskAgain) {
    appAlert(t('settings.permissionRequired'), t('assistant.cameraPermission'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('contactsSync.settingsButton'), onPress: () => void Linking.openSettings().catch(() => {}) },
    ]);
  }
  return permission.granted;
}

/** 拍一张或从相册选；取消、正在选、打不开（没权限等）都返回空数组 */
export async function pickImages(from: ImageFrom, limit: number, t: TFunction): Promise<AssistantImage[]> {
  if (picking) return [];
  picking = true;
  try {
    if (from === 'camera' && !(await cameraAllowed(t))) return [];
    const result =
      from === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: false,
            allowsMultipleSelection: limit > 1,
            selectionLimit: limit,
            quality: 0.9,
          });
    if (result.canceled) return [];
    return (result.assets ?? []).slice(0, limit).map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
  } catch {
    // 相机打不开（没有相机应用等）要说一声，不然点了像没反应
    if (from === 'camera') useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
    return [];
  } finally {
    picking = false;
  }
}
