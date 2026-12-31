/**
 * 设置页权限行的真实状态（m3013 useSettingsOptions 的 permissionsSettingOptions）。
 * - 相册：ImagePicker.getMediaLibraryPermissionsAsync（参考版 MediaLibrary.getPermissionsAsync）
 *   granted → authorized（部分授权 → limited）；undetermined → notDetermined；denied → noAccess
 *   iOS 选图不用相册权限，只有保存图片要，所以看的是「只写入」那一档
 * - 通讯录 / 推送（安卓）：PermissionsAndroid.check（READ_CONTACTS / POST_NOTIFICATIONS），true → authorized，否则 noAccess
 * - 通讯录（iOS）：expo-contacts；推送还没做，设置页不显示那一行
 * 从系统设置回来（AppState 变回 active）时重新读取。
 */
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

export type PermissionLabel = 'authorized' | 'limited' | 'notDetermined' | 'noAccess' | 'unavailable';

export type SettingsPermissions = {
  cameraRoll: PermissionLabel;
  contacts: PermissionLabel;
  push: PermissionLabel;
};

async function checkAndroid(permission: string | undefined): Promise<PermissionLabel> {
  if (Platform.OS !== 'android' || permission == null) return 'unavailable';
  try {
    // @ts-expect-error PermissionsAndroid 的权限名类型是字面量联合
    return (await PermissionsAndroid.check(permission)) ? 'authorized' : 'noAccess';
  } catch {
    return 'unavailable';
  }
}

async function readContacts(): Promise<PermissionLabel> {
  if (Platform.OS !== 'ios') return checkAndroid(PermissionsAndroid.PERMISSIONS.READ_CONTACTS);
  try {
    const Contacts = await import('expo-contacts/legacy');
    const { status, accessPrivileges } = await Contacts.getPermissionsAsync();
    if (status === 'undetermined') return 'notDetermined';
    if (status !== 'granted') return 'noAccess';
    return accessPrivileges === 'limited' ? 'limited' : 'authorized';
  } catch {
    return 'unavailable';
  }
}

async function readAll(): Promise<SettingsPermissions> {
  let cameraRoll: PermissionLabel;
  try {
    const media = await ImagePicker.getMediaLibraryPermissionsAsync(Platform.OS === 'ios');
    if (media.status === 'granted') cameraRoll = media.accessPrivileges === 'limited' ? 'limited' : 'authorized';
    else if (media.status === 'undetermined') cameraRoll = 'notDetermined';
    else cameraRoll = 'noAccess';
  } catch {
    cameraRoll = 'unavailable';
  }
  const [contacts, push] = await Promise.all([
    readContacts(),
    // Android 13 以下没有通知运行时权限，视为已授权
    Platform.OS === 'android' && Number(Platform.Version) < 33
      ? Promise.resolve<PermissionLabel>('authorized')
      : checkAndroid(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS),
  ]);
  return { cameraRoll, contacts, push };
}

export function useSettingsPermissions(): SettingsPermissions | null {
  const [value, setValue] = useState<SettingsPermissions | null>(null);
  const refresh = useCallback(() => {
    readAll()
      .then(setValue)
      .catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  return value;
}
