/**
 * 通讯录同步的数据模型（m3450 readDeviceContacts / syncContactsBatch）。
 * 一条联系人 = SyncContactInput：{ fullName, phoneNumber, hasAvatar }（m3450 readDeviceContacts 里 push 的对象，
 * 字段名与 SyncContactsBatch 的 createdOrUpdatedContacts 一致）。
 */
export type SyncContactInput = {
  fullName: string;
  phoneNumber: string;
  hasAvatar: boolean;
};

export type SyncContactsBatchInput = {
  userId: string;
  contacts: SyncContactInput[];
};
