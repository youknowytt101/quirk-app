/**
 * 本地存储后端（原生）：react-native-mmkv，每个实例 id 一个 MMKV 实例。浏览器版见 storageBackend.web.ts。
 * 打开失败直接抛，由 storage.ts 换成空实现。
 */
import { createMMKV } from 'react-native-mmkv';

export type StorageBackend = {
  getString: (key: string) => string | undefined;
  getBoolean: (key: string) => boolean | undefined;
  getNumber: (key: string) => number | undefined;
  set: (key: string, value: string | number | boolean) => void;
  remove: (key: string) => void;
  getAllKeys: () => string[];
};

export function openStorageBackend(id: string): StorageBackend {
  const mmkv = createMMKV({ id });
  return {
    getString: (key) => mmkv.getString(key),
    getBoolean: (key) => mmkv.getBoolean(key),
    getNumber: (key) => mmkv.getNumber(key),
    set: (key, value) => mmkv.set(key, value),
    remove: (key) => {
      mmkv.remove(key);
    },
    getAllKeys: () => mmkv.getAllKeys(),
  };
}
