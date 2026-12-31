/**
 * 打开系统选图器之前要不要先拿相册权限。
 * iOS 的选图器在另一个进程里，只把选中的几张交给 App，不需要相册权限；去申请反而多弹一次窗，
 * 而且 Info.plist 没写读取相册的说明，一申请系统就会杀掉 App。
 */
import { requestMediaLibraryPermissionsAsync } from 'expo-image-picker';
import { Platform } from 'react-native';

export async function ensurePhotoPickerPermission(): Promise<boolean> {
  if (Platform.OS === 'ios') return true;
  return (await requestMediaLibraryPermissionsAsync()).granted;
}
