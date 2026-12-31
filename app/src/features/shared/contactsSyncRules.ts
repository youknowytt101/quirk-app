/**
 * 通讯录同步的纯逻辑（m3450 isContactsPermissionAllowed / normalizeContactsPermission /
 * readDeviceContacts 的整理部分 / syncContactsInBatches）。不引原生库和数据层，供 contactsSync.ts 与单测共用。
 * 取证细节见 contactsSync.ts 文件头。
 */
export type ContactsPermission = 'granted' | 'limited' | 'denied' | 'unavailable';

/** 与 data/models/contacts.ts 的 SyncContactInput 同形（这里不引数据层，避免单测拉进整个 data） */
export type SyncContactEntry = { fullName: string; phoneNumber: string; hasAvatar: boolean };

/** m3450 常量：每批联系人数 */
export const CONTACTS_SYNC_BATCH_SIZE = 100;

export function isContactsPermissionAllowed(permission: ContactsPermission): boolean {
  return permission === 'granted' || permission === 'limited';
}

export function normalizeContactsPermission(response: { status: string; accessPrivileges?: 'all' | 'limited' | 'none' }): ContactsPermission {
  if (response.status !== 'granted') return 'denied';
  if (response.accessPrivileges === 'limited') return 'limited';
  if (response.accessPrivileges === 'none') return 'denied';
  return 'granted';
}

export type DeviceContact = {
  name?: string;
  firstName?: string;
  lastName?: string;
  phoneNumbers?: { number?: string }[];
  imageAvailable?: boolean;
};

/** m3450 readDeviceContacts：把系统联系人整理成上传条目（姓名兜底、空号跳过、按号码全局去重） */
export function toSyncContacts(contacts: DeviceContact[]): SyncContactEntry[] {
  const seen = new Set<string>();
  const out: SyncContactEntry[] = [];
  for (const contact of contacts) {
    const fullName = contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim();
    if (!fullName) continue;
    for (const entry of contact.phoneNumbers ?? []) {
      const phoneNumber = entry?.number?.trim();
      if (!phoneNumber || seen.has(phoneNumber)) continue;
      seen.add(phoneNumber);
      out.push({ fullName, phoneNumber, hasAvatar: contact.imageAvailable ?? false });
    }
  }
  return out;
}

/** m3450 syncContactsInBatches：每批 100 条逐批上传，某批失败不中断，只累计成功批次的条数 */
export async function syncContactsInBatches(
  userId: string,
  contacts: SyncContactEntry[],
  syncBatch: (input: { userId: string; contacts: SyncContactEntry[] }) => Promise<boolean>,
): Promise<number> {
  let syncedCount = 0;
  for (let offset = 0; offset < contacts.length; offset += CONTACTS_SYNC_BATCH_SIZE) {
    const batch = contacts.slice(offset, offset + CONTACTS_SYNC_BATCH_SIZE);
    if (await syncBatch({ userId, contacts: batch })) syncedCount += batch.length;
  }
  return syncedCount;
}
