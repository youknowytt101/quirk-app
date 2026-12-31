import type { FeedElement, Page } from '../models/feed';
import type { SearchAvailability, SearchClusterResult, SearchHistoryItem, SearchStarter, SearchTypeaheadItem, SearchUserResult } from '../models/search';

/** 搜索（m3496 SearchScreen：落地页 starters / 最近搜索 / 联想 / 结果三个标签）。 */
export interface SearchRepository {
  /** 落地页的搜索起点卡片（原 SearchStarters） */
  getStarters(): Promise<SearchStarter[]>;
  /** 最近搜索（原 SearchGlobalSearchHistory） */
  getHistory(): Promise<SearchHistoryItem[]>;
  /** 删除一条历史（原 ForgetGlobalSearchHistorySearchTerm） */
  forgetHistoryItem(id: string): Promise<void>;
  /** 清空历史（原 ForgetAllGlobalSearchHistory） */
  clearHistory(): Promise<void>;
  /** 提交搜索时记一条历史（原 RememberGlobalSearchHistorySearchTerm） */
  rememberSearchTerm(searchTerm: string): Promise<void>;
  /**
   * 搜索是否可用。参考版由远程开关决定（m3239 useIsSearchMaintenanceEnabled：
   * enable_search_maintenance || android_disable_search，默认 false = 可用）。
   */
  getAvailability(): SearchAvailability;
  /** 输入时的联想（原 SearchAutocomplete + GlobalSearchTypeaheadClusters） */
  getTypeahead(searchTerm: string): Promise<SearchTypeaheadItem[]>;
  /** Elements 标签（原 SearchGlobalElementTiles），searchColor 是不带 # 的 hex */
  searchElements(searchTerm: string, searchColor: string | null, cursor: string | null): Promise<Page<FeedElement>>;
  /** Collections 标签（原 SearchClusters） */
  searchClusters(searchTerm: string, cursor: string | null): Promise<Page<SearchClusterResult>>;
  /** Profiles 标签（原 SearchUsers） */
  searchUsers(searchTerm: string, cursor: string | null): Promise<Page<SearchUserResult>>;
}
