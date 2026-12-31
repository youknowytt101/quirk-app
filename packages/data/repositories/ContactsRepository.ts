import type { SyncContactsBatchInput } from '../models/contacts';

/** 通讯录同步（m3450 syncContactsBatch → SyncContactsBatch mutation）。 */
export interface ContactsRepository {
  /**
   * 上传一批联系人。返回 `data.contact.syncContactsBatch.success === true`（m3450：
   * urql `mutation(...).toPromise()` 不抛错，GraphQL / 网络错误时 data 为空 → false）。
   */
  syncContactsBatch(input: SyncContactsBatchInput): Promise<boolean>;
}
