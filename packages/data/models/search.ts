/**
 * 搜索的数据模型。
 * - starter 卡：m3503 SearchStarterCard（coverImage / primaryText / secondaryText / searchTerm）
 * - 搜索历史：m3499 SearchHistoryCard + m3510 useSearchHistory
 * - 输入可用性：m3521 getGlobalSearchInputProps 的 availability
 *   （参考版这版 availability 取到的是 'maintenance-disabled'，输入框 editable:false）
 */
import type { ImageSource } from './content';

/** 落地页的搜索起点卡片 */
export type SearchStarter = {
  id: string;
  searchTerm: string;
  primaryText: string;
  /** 可空：没有副标题时参考版不渲染第二行 */
  secondaryText?: string;
  coverImage?: ImageSource;
};

/** 历史条目的类型（参考版还有 cluster / profile，先只做关键词） */
export type SearchHistoryItem = {
  id: string;
  searchTerm: string;
  /** cluster / profile 类历史才有封面 */
  coverImage?: ImageSource;
};

/**
 * 搜索可用性（m3521）。
 * - 'available'：正常搜索
 * - 'maintenance-disabled'：维护中，输入框不可编辑，占位文案换成 search.maintenancePlaceholder
 */
export type SearchAvailability = 'available' | 'maintenance-disabled';

/**
 * 联想（m3508 SearchTypeahead + m3512 useSearchTypeahead：SearchAutocomplete 的
 * autocompleteSuggestions + users，GlobalSearchTypeaheadClusters 的合集）。
 */
export type SearchTypeaheadItem =
  | { kind: 'term'; id: string; searchTerm: string }
  | { kind: 'user'; id: string; username: string; name: string; avatar?: ImageSource; isVerified: boolean }
  | { kind: 'cluster'; id: string; name: string; ownerUsername: string; elementCount: number; cover?: ImageSource };

/** 结果页的标签（2026-12-23 用户要求照同类产品：热门 / 最新 / 用户 / 视频 / 照片；参考版 m3496 是 elements / clusters / profiles） */
export type SearchResultTabKey = 'top' | 'latest' | 'profiles' | 'videos' | 'photos';

/** Collections 结果（原 SearchClusters 的 items） */
export type SearchClusterResult = {
  id: string;
  name: string;
  ownerUsername: string;
  elementCount: number;
  cover?: ImageSource;
};

/** Profiles 结果（原 SearchUsers 的 items） */
export type SearchUserResult = {
  id: string;
  name: string;
  username: string;
  avatar?: ImageSource;
  isVerified: boolean;
  /** 本版：Pro 有效（UserPublicProfile.isPremium） */
  isPro?: boolean;
};
