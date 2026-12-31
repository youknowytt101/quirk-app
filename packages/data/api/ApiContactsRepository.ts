/**
 * 通讯录同步的 API 实现（m3450 syncContactsBatch）。
 * 变量照参考版：{ userId, createdOrUpdatedContacts: contacts, deletedPhoneNumbers: [] }。
 */
import type { SyncContactsBatchInput } from '../models/contacts';
import type { ContactsRepository } from '../repositories/ContactsRepository';
import { SyncContactsBatchDocument } from './documents';
import { gql } from './graphqlClient';

type SyncContactsBatchData = { contact?: { syncContactsBatch?: { success?: boolean | null } | null } | null };

export class ApiContactsRepository implements ContactsRepository {
  async syncContactsBatch({ userId, contacts }: SyncContactsBatchInput): Promise<boolean> {
    try {
      const data = await gql<SyncContactsBatchData>(SyncContactsBatchDocument, {
        userId,
        createdOrUpdatedContacts: contacts,
        deletedPhoneNumbers: [],
      });
      return data?.contact?.syncContactsBatch?.success === true;
    } catch {
      // 参考版 toPromise 不抛错：出错时 data 为空，结果按 false
      return false;
    }
  }
}
