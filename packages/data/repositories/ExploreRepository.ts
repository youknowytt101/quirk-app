import type { ExploreCategory, FeaturedCollection } from '../models/explore';
import type { FeedElement, Page } from '../models/feed';

/** Explore 页数据。tabKey 为 'featured' 时取精选，否则取对应分类。 */
export interface ExploreRepository {
  getCategories(): Promise<ExploreCategory[]>;
  getFeaturedCollections(tabKey: string): Promise<FeaturedCollection[]>;
  getElements(tabKey: string, cursor: string | null): Promise<Page<FeedElement>>;
}
