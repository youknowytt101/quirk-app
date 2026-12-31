/**
 * Explore 的数据模型（m3221 useExploreCategories、m3214 / m3210 精选与分类元素、
 * m3213 / m3211 spotlight 合集）。
 */
import type { ImageSource } from './content';

/** 顶部标签：第一个固定是 Featured，后面是服务端下发的分类 */
export type ExploreCategory = {
  key: string;
  /** i18n key（explore.fashion 等）；服务端给的新分类没有翻译时用 name */
  labelKey?: string;
  name: string;
};

/** 精选合集卡片（m3219 FeaturedCollectionCardContent 用到的字段） */
export type FeaturedCollection = {
  id: string;
  title: string;
  username: string;
  hasVerifiedProfile: boolean;
  elementCount: number;
  /** 卡片上并排的 3 张图 */
  images: ImageSource[];
};

export const FEATURED_TAB_KEY = 'featured';
