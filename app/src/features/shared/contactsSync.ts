/**
 * 读设备通讯录并分批上传（m3450：isContactsPermissionAllowed / normalizeContactsPermission /
 * requestContactsPermission / readDeviceContacts / syncContactsBatch / syncContactsInBatches /
 * syncDeviceContactsForUser）。纯逻辑在 contactsSyncRules.ts。
 *
 * - 参考版用的是 expo-contacts 旧接口（requestPermissionsAsync / getContactsAsync / Fields，m3450 依赖 m3018）；
 *   Expo SDK 57 起把这套接口挪到了 `expo-contacts/legacy`，主入口的同名函数运行时会直接抛错，所以从 legacy 引入。
 * - 权限归一（normalizeContactsPermission）：status 'granted' 时看 accessPrivileges ——
 *   'limited' → 'limited'、'none' → 'denied'、其余 → 'granted'；status 不是 granted → 'denied'。
 *   isAvailableAsync 为 false → 'unavailable'。
 * - 读联系人（readDeviceContacts）：fields = [Name, PhoneNumbers, ImageAvailable]；
 *   fullName = name.trim()，空时退回 [firstName, lastName].filter(Boolean).join(' ').trim()，仍为空就跳过该联系人；
 *   每个号码 number.trim()，空号码跳过，全局按号码去重（Set），每个号码一条 { fullName, phoneNumber, hasAvatar }，
 *   hasAvatar = imageAvailable ?? false。
 * - 分批（syncContactsInBatches）：每批 100 条（m3450 常量 100），逐批上传；某批失败不中断，
 *   只有成功的批次计入 syncedCount。
 * - 结果（syncDeviceContactsForUser）：权限不允许 → permission_denied；读通讯录出错 → failed；
 *   没有联系人 → success 0 / 0；分批过程抛错 → failed；否则 success（带 syncedCount / totalCount）。
 */
import * as Contacts from 'expo-contacts/legacy';

import { repositories } from '@quirk/data';
import { reportDeviceError } from '../../observability/reportDeviceError';
import {
  isContactsPermissionAllowed,
  normalizeContactsPermission,
  syncContactsInBatches,
  toSyncContacts,
  type ContactsPermission,
  type SyncContactEntry,
} from './contactsSyncRules';

export type { ContactsPermission } from './contactsSyncRules';

export type ContactsSyncResult = {
  status: 'success' | 'failed' | 'permission_denied';
  permission: ContactsPermission;
  syncedCount: number;
  totalCount: number;
};

export async function requestContactsPermission(): Promise<ContactsPermission> {
  try {
    const available = await Contacts.isAvailableAsync();
    if (!available) return 'unavailable';
    return normalizeContactsPermission(await Contacts.requestPermissionsAsync());
  } catch {
    return 'unavailable';
  }
}

export async function readDeviceContacts(): Promise<SyncContactEntry[]> {
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.ImageAvailable],
  });
  return toSyncContacts(data);
}

export async function syncDeviceContactsForUser({ userId, permission }: { userId: string; permission: ContactsPermission }): Promise<ContactsSyncResult> {
  if (!isContactsPermissionAllowed(permission)) {
    return { status: 'permission_denied', permission, syncedCount: 0, totalCount: 0 };
  }
  let contacts: SyncContactEntry[];
  try {
    contacts = await readDeviceContacts();
  } catch (e) {
    reportDeviceError(e, 'read-contacts');
    return { status: 'failed', permission, syncedCount: 0, totalCount: 0 };
  }
  if (contacts.length === 0) return { status: 'success', permission, syncedCount: 0, totalCount: 0 };
  const syncedCount = await syncContactsInBatches(userId, contacts, (input) => repositories.contacts.syncContactsBatch(input)).catch(() => null);
  if (syncedCount == null) return { status: 'failed', permission, syncedCount: 0, totalCount: contacts.length };
  return { status: 'success', permission, syncedCount, totalCount: contacts.length };
}
