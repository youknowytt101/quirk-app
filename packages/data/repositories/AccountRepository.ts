import type { AccountDetails, AccountDetailsInput, EditableProfile, SaveProfileResult, SaveResult, UpdatePasswordInput } from '../models/account';
import type { ContentFilteringSettings } from '../models/contentFiltering';
import type { HomeChannels } from '../models/homeChannels';

/** 账户设置（m2774 AccountDetailsScreen / m3023 UpdatePasswordScreen / m2777 CloseAccountDialog /
 * m2960 EditProfileScreen）。 */
export interface AccountRepository {
  getAccountDetails(): Promise<AccountDetails>;
  saveAccountDetails(input: AccountDetailsInput): Promise<SaveResult>;
  updatePassword(input: UpdatePasswordInput): Promise<SaveResult>;
  /** m2965 useEditProfile */
  getEditableProfile(): Promise<EditableProfile>;
  saveProfile(input: EditableProfile): Promise<SaveProfileResult>;
  /** 内容过滤（m2959：读 me.contentFilteringSettings，写 UpdateContentFilteringSettings） */
  getContentFiltering(): Promise<ContentFilteringSettings>;
  updateContentFiltering(settings: ContentFilteringSettings): Promise<void>;
  /**
   * 首页频道栏（本版 2026-11-29，参考版没有）：服务端下发的频道目录 + 自己的「我的频道」顺序。
   * 本机 MMKV 只当缓存，服务端是真相（features/home/channels.ts）
   */
  getHomeChannels(): Promise<HomeChannels>;
  /** 整列表覆盖，返回服务端规范化后的那份（未知 key 丢掉、去重、常驻顶到最前） */
  setHomeChannels(channels: string[]): Promise<string[]>;
}
