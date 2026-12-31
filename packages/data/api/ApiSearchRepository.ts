/**
 * 全局搜索的 API 实现（2026-11-18 由 ApiCommerceRepositories 拆出；参考版 Products 标签的 searchProducts 随原商城删除）。
 */
import type { FeedElement, Page } from '../models/feed';
import type { SearchAvailability, SearchClusterResult, SearchHistoryItem, SearchStarter, SearchTypeaheadItem, SearchUserResult } from '../models/search';
import { isSearchMaintenanceEnabled, type FeatureFlagRepository } from '../repositories/FeatureFlagRepository';
import type { SearchRepository } from '../repositories/SearchRepository';
import { currentViewerId } from '../state/session';
import { gql } from './graphqlClient';
import {
  ForgetAllGlobalSearchHistoryDocument,
  ForgetGlobalSearchHistorySearchTermDocument,
  GlobalSearchTypeaheadClustersDocument,
  RememberGlobalSearchHistorySearchTermDocument,
  SearchAutocompleteDocument,
  SearchClustersDocument,
  SearchGlobalElementTilesDocument,
  SearchGlobalSearchHistoryDocument,
  SearchStartersDocument,
  SearchUsersDocument,
} from './documents';
import {
  type ClusterResultDto,
  type ElementTileDto,
  type ListMetadataDto,
  type PublicUserDto,
  type StarterDto,
  imageFromUrl,
  mapElementTile,
  mapSearchClusterResult,
  mapSearchStarter,
  mapSearchUserResult,
  META,
  requireUserId,
  requireViewerId,
  toPage,
} from './mappers';

export class ApiSearchRepository implements SearchRepository {
  constructor(private readonly flags: FeatureFlagRepository) {}

  async getStarters(): Promise<SearchStarter[]> {
    // m3511：count 5，再按 id 去重取前 3（页面已改用 searchQueries.useSearchStarters，这里同步改正）
    const data = await gql<{ searches: { searchStarters: StarterDto[] } }>(SearchStartersDocument, { count: 5, userId: requireViewerId() });
    const seen = new Set<string>();
    return data.searches.searchStarters
      .filter((s) => (seen.has(String(s.id)) ? false : (seen.add(String(s.id)), true)))
      .slice(0, 3)
      .map(mapSearchStarter);
  }

  async getHistory(): Promise<SearchHistoryItem[]> {
    const data = await gql<{ globalSearchHistory: { entries: { __typename: string; searchTerm?: string }[] } }>(SearchGlobalSearchHistoryDocument, {
      ownerId: requireUserId(),
    });
    // 本版历史只显示关键词类（合集 / 用户类历史条目 UI 未做）
    return data.globalSearchHistory.entries.filter((e) => e.searchTerm).map((e) => ({ id: `term:${e.searchTerm}`, searchTerm: e.searchTerm! }));
  }

  async forgetHistoryItem(id: string): Promise<void> {
    await gql(ForgetGlobalSearchHistorySearchTermDocument, { ownerId: requireUserId(), searchTerm: id.replace(/^term:/, '') });
  }

  async clearHistory(): Promise<void> {
    await gql(ForgetAllGlobalSearchHistoryDocument, { ownerId: requireUserId() });
  }

  async rememberSearchTerm(searchTerm: string): Promise<void> {
    await gql(RememberGlobalSearchHistorySearchTermDocument, { ownerId: requireUserId(), searchTerm });
  }

  getAvailability(): SearchAvailability {
    return isSearchMaintenanceEnabled(this.flags) ? 'maintenance-disabled' : 'available';
  }

  async getTypeahead(searchTerm: string): Promise<SearchTypeaheadItem[]> {
    const userId = currentViewerId();
    const meta = { pageSize: 3 };
    const [auto, clusters] = await Promise.all([
      gql<{ search: { autocompleteSuggestions: { items: { searchTerm: string }[] }; users: { items: PublicUserDto[] } } }>(SearchAutocompleteDocument, {
        searchTerm,
        meta,
        userId,
      }),
      gql<{ searchClusters: { items: ClusterResultDto[] } }>(GlobalSearchTypeaheadClustersDocument, { searchTerm, meta, userId }),
    ]);
    return [
      ...auto.search.autocompleteSuggestions.items.map((s): SearchTypeaheadItem => ({ kind: 'term', id: `term-${s.searchTerm}`, searchTerm: s.searchTerm })),
      ...auto.search.users.items.map((u): SearchTypeaheadItem => ({
        kind: 'user',
        id: u.id,
        username: u.username,
        name: u.name ?? u.fullName ?? u.username,
        avatar: imageFromUrl(u.avatarUrl) ?? undefined,
        isVerified: !!(u.isVerifiedProfile ?? u.verifiedProfile),
      })),
      ...clusters.searchClusters.items.map((c): SearchTypeaheadItem => ({
        kind: 'cluster',
        id: c.id,
        name: c.name,
        ownerUsername: c.owner.username,
        elementCount: c.numberOfElements,
        cover: imageFromUrl(c.cover?.url ?? c.coverImageUrl) ?? undefined,
      })),
    ];
  }

  async searchElements(searchTerm: string, searchColor: string | null, cursor: string | null): Promise<Page<FeedElement>> {
    const viewerId = requireViewerId();
    const data = await gql<{ searchElements: { results: { element: ElementTileDto }[]; meta: ListMetadataDto } }>(SearchGlobalElementTilesDocument, {
      searchTerm,
      // m3235：normalizeHexColor 后去掉 '#'、转大写
      searchColor: searchColor ? searchColor.replace(/^#/, '').toUpperCase() : null,
      origin: 'EXPLORE',
      meta: META(30, cursor),
      followerId: viewerId,
      viewerId,
    });
    return { items: data.searchElements.results.map((r) => mapElementTile(r.element)), nextCursor: data.searchElements.meta?.nextPageCursor ?? null };
  }

  async searchClusters(searchTerm: string, cursor: string | null): Promise<Page<SearchClusterResult>> {
    const data = await gql<{ searchClusters: { items: ClusterResultDto[]; meta: ListMetadataDto } }>(SearchClustersDocument, {
      searchTerm,
      meta: META(30, cursor),
      followerId: currentViewerId(),
    });
    return toPage(data.searchClusters, mapSearchClusterResult);
  }

  async searchUsers(searchTerm: string, cursor: string | null): Promise<Page<SearchUserResult>> {
    const data = await gql<{ search: { users: { items: PublicUserDto[]; meta: ListMetadataDto } } }>(SearchUsersDocument, {
      searchTerm,
      meta: META(30, cursor),
      userId: currentViewerId(),
    });
    return toPage(data.search.users, mapSearchUserResult);
  }
}
