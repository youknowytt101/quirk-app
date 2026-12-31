/**
 * 本地存储后端（浏览器）：localStorage。接口同 storageBackend.ts。
 * 键名格式沿用 react-native-mmkv 的 web 实现（`实例id\键`，值一律存字符串），
 * 换掉 mmkv 之前 web 版已经写下的偏好、缓存照样读得到。
 * 浏览器禁用站点存储时（屏蔽站点数据、沙箱 iframe、部分隐私模式，访问 localStorage 本身就抛错）
 * 和 mmkv 一样退到内存：同一次打开页面里写了能读回，关页就没了。
 */
import type { StorageBackend } from './storageBackend';

const SEPARATOR = '\\';

type KeyValueStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  keys: () => string[];
};

const memory = new Map<string, string>();
const inMemory: KeyValueStore = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => void memory.set(key, value),
  removeItem: (key) => void memory.delete(key),
  keys: () => [...memory.keys()],
};

let resolved: KeyValueStore | null = null;

function store(): KeyValueStore {
  if (resolved) return resolved;
  try {
    const ls = globalThis.localStorage;
    const probe = '__quirk_storage_probe__';
    ls.setItem(probe, probe);
    ls.removeItem(probe);
    resolved = {
      getItem: (key) => ls.getItem(key),
      setItem: (key, value) => ls.setItem(key, value),
      removeItem: (key) => ls.removeItem(key),
      keys: () => Object.keys(ls),
    };
  } catch {
    resolved = inMemory;
  }
  return resolved;
}

export function openStorageBackend(id: string): StorageBackend {
  if (id.includes(SEPARATOR)) throw new Error('存储实例 id 不能含反斜杠');
  const kv = store();
  const prefix = `${id}${SEPARATOR}`;
  const read = (key: string) => kv.getItem(prefix + key);
  return {
    getString: (key) => read(key) ?? undefined,
    getBoolean: (key) => {
      const v = read(key);
      return v == null ? undefined : v === 'true';
    },
    getNumber: (key) => {
      const v = read(key);
      return v == null ? undefined : Number(v);
    },
    set: (key, value) => kv.setItem(prefix + key, String(value)),
    remove: (key) => kv.removeItem(prefix + key),
    getAllKeys: () =>
      kv
        .keys()
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length)),
  };
}
