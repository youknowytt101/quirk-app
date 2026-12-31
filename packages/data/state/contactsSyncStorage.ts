/**
 * 通讯录同步的本地标记（m3449）。
 * - MMKV 实例 id 'contacts-sync'（原 createMMKV({ id: 'contacts-sync' })）
 * - 'contacts.device.hasAcceptedDataDisclosure'：设备级，是否同意过通讯录数据披露（不分用户）
 * - `contacts.${userId}.hasSyncedContacts`：该用户是否同步过通讯录
 * - `contacts.${userId}.hasHiddenSyncCard`：该用户是否隐藏了首页通讯录卡片
 * 参考版 getter 在没有 userId 时直接返回 false、setter 直接返回（见 m3449 getHasSyncedContacts 开头的分支）；
 * 读出来的值按 `=== true` 判断。
 */
import { getStorage } from '@quirk/core/storage';

const STORAGE_ID = 'contacts-sync';
const DATA_DISCLOSURE_KEY = 'contacts.device.hasAcceptedDataDisclosure';

/** m3449 getStorageKey：`contacts.${userId}.${key}` */
function getStorageKey(userId: string, key: 'hasSyncedContacts' | 'hasHiddenSyncCard'): string {
  return `contacts.${userId}.${key}`;
}

export function getHasAcceptedContactsDataDisclosure(): boolean {
  return getStorage(STORAGE_ID).getBoolean(DATA_DISCLOSURE_KEY) === true;
}

export function setHasAcceptedContactsDataDisclosure(value: boolean): void {
  getStorage(STORAGE_ID).set(DATA_DISCLOSURE_KEY, value);
}

export function getHasSyncedContacts(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return getStorage(STORAGE_ID).getBoolean(getStorageKey(userId, 'hasSyncedContacts')) === true;
}

export function setHasSyncedContacts(userId: string | null | undefined, value: boolean): void {
  if (!userId) return;
  getStorage(STORAGE_ID).set(getStorageKey(userId, 'hasSyncedContacts'), value);
}

export function getHasHiddenContactsSyncCard(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return getStorage(STORAGE_ID).getBoolean(getStorageKey(userId, 'hasHiddenSyncCard')) === true;
}

export function setHasHiddenContactsSyncCard(userId: string | null | undefined, value: boolean): void {
  if (!userId) return;
  getStorage(STORAGE_ID).set(getStorageKey(userId, 'hasHiddenSyncCard'), value);
}
