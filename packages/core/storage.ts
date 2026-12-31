/**
 * 本地存储统一封装（批 2）。
 *
 * 参考版用的就是 react-native-mmkv：m554 导出 `createMMKV`，m555 是它的实现层，
 * 15 个模块按用途各开一个实例。本轮从参考版逆出来的实例 id / 键名：
 *
 * | 实例 id                             | 键 | 模块 |
 * | --- | --- | --- |
 * | `global-search`                     | `globalSearchCount` | m1640 |
 * | `feature-discovery`                 | `coachmarks.completed.holdToSave` / `coachmarks.legacyMigrationComplete`，旧键前缀 `featureDiscovery.` | m2644 |
 * | `element-count`                     | `numberOfElements` / `userCreatedAt` / `shouldLandOnSearch` | m1639 |
 * | `feed-data-cache`                   | `for-you-data-*` / `following-data-*` | m1734 |
 * | `for-you-viewed-position`           | `elementId` | m1735 |
 * | `feed-image-url-cache`              | `feed-images-*` | m2759 |
 * | `feature-flags`                     | — | m1378 |
 * | `graphcache`                        | `graphcache-data` / `graphcache-metadata` | m1708 |
 * | `notification-permission-analytics` | `last-notification-permission` | m1355 |
 * | `svg-cache`                         | — | m2260 |
 * | `first-landing-experiment`          | `experiment_first_landing` / `_assigned_at` | m3187 |
 * | `contacts-sync`                     | `contacts.*` | m3449 |
 * | 上传 / 待建元素队列                  | — | m1738 / m1740 |
 * | `preferences`                       | `preferredAppearance` / `hapticsEnabled` / `preferredLanguage` / `hasSeenIntro` / `lastOnboardingReviewUserId` | m643（6b 补查到，批 2 名单漏了） |
 *
 * 本版只用到其中与已实现功能相关的几个，id 和键名照抄（见各 store 文件）。
 *
 * **待确认**：
 * - 参考版的登录令牌**不在** MMKV 里 —— m1638 `useAuthStore`、m1753 / m1754 / m1759、
 *   m1705（urql authExchange）都不在上面 15 个 MMKV 使用者名单内，存在哪没逆出来。
 *   本版按安全要求自己选了 expo-secure-store（见 data/api/tokenStore.ts），这是本版的选择，不是参考版行为。
 * - 参考版的内容过滤设置也不本地存：m1742 只有 `hydrateContentFilterProfile` / `hasHydrated` / `setProfile`，
 *   是从服务端资料水合的（写回走 m2959 UpdateContentFilteringSettings）。真相仍在服务端（ApiAccountRepository 读写）；
 *   本版 2026-12-09 另存一份快照（实例 `content-filter`，键 `settings`，本版自取名）只当冷启缓存，见 state/contentFilterStore。
 * - 注册草稿的参考版实例 id 与键名没逆出来，本版自己取名并在文件里标明。
 *   （触感 / 外观偏好 6b 已查到在 m643 的 `preferences` 实例，见上表与 state/preferences.ts。）
 *
 * 容错：存储在安卓上可能被系统清掉，或在极端情况下打不开。所有读写都包 try/catch，
 * 读失败返回 undefined（调用方回默认值），写失败静默忽略，不让存储问题弄崩页面。
 */
// 后端按平台分叉：原生 react-native-mmkv（storageBackend.ts），浏览器 localStorage（storageBackend.web.ts）
import { openStorageBackend, type StorageBackend } from './storageBackend';

export type Storage = {
  getString: (key: string) => string | undefined;
  getBoolean: (key: string) => boolean | undefined;
  getNumber: (key: string) => number | undefined;
  set: (key: string, value: string | number | boolean) => void;
  remove: (key: string) => void;
  /** 全部键（m1708 clearGraphcacheStorage 按前缀清键时用） */
  getAllKeys: () => string[];
};

/** 打不开存储时用的空实现：读永远 undefined，写丢弃（页面照常跑，只是不持久） */
const NOOP: Storage = {
  getString: () => undefined,
  getBoolean: () => undefined,
  getNumber: () => undefined,
  set: () => undefined,
  remove: () => undefined,
  getAllKeys: () => [],
};

const instances = new Map<string, Storage>();

/** 按实例 id 取存储（同一 id 复用一个实例，id 取自上表） */
export function getStorage(id: string): Storage {
  const cached = instances.get(id);
  if (cached) return cached;

  let backend: StorageBackend;
  try {
    backend = openStorageBackend(id);
  } catch {
    instances.set(id, NOOP);
    return NOOP;
  }

  const storage: Storage = {
    getString(key) {
      try {
        return backend.getString(key);
      } catch {
        return undefined;
      }
    },
    getBoolean(key) {
      try {
        return backend.getBoolean(key);
      } catch {
        return undefined;
      }
    },
    getNumber(key) {
      try {
        return backend.getNumber(key);
      } catch {
        return undefined;
      }
    },
    set(key, value) {
      try {
        backend.set(key, value);
      } catch {
        // 存储写失败不是致命错误：内存里的状态照常用
      }
    },
    remove(key) {
      try {
        backend.remove(key);
      } catch {
        // 同上
      }
    },
    getAllKeys() {
      try {
        return backend.getAllKeys();
      } catch {
        return [];
      }
    },
  };
  instances.set(id, storage);
  return storage;
}

/** 读 JSON（解析失败或没存过都返回 undefined） */
export function readJson<T>(storage: Storage, key: string): T | undefined {
  const raw = storage.getString(key);
  if (raw == null) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

/** 写 JSON（序列化失败就当没写） */
export function writeJson(storage: Storage, key: string, value: unknown) {
  try {
    storage.set(key, JSON.stringify(value));
  } catch {
    // 同上
  }
}
