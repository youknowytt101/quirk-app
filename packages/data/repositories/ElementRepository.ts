import type { ElementEventInput, ImpressionInput } from '../models/interactions';
import type { ElementConnectionCluster, ElementConnectionPage, ElementDetails } from '../models/element';
import type { ProfileConnection } from '../models/profile';
import type { CreateTarget, FeedElement, NewElementInput, Page } from '../models/feed';

/** 元素详情页数据（m2653 ElementsViewerScreen）。 */
export interface ElementRepository {
  getElement(elementId: string): Promise<ElementDetails>;
  /** 下面那屏的相关元素；pageSize 缺省 20（帖子页、视频页），相似画布传 CANVAS_PAGE_SIZE 120（m2767） */
  getRelated(elementId: string, cursor: string | null, pageSize?: number): Promise<Page<FeedElement>>;
  /** 元素连接面板 Profiles 标签（m2661 useElementConnectionsProfiles，游标分页） */
  getConnectionProfiles(elementId: string, cursor: string | null): Promise<ElementConnectionPage<ProfileConnection>>;
  /** 元素连接面板 Collections 标签（m2661 ElementConnectionClusters，游标分页） */
  getConnectionClusters(elementId: string, cursor: string | null): Promise<ElementConnectionPage<ElementConnectionCluster>>;
  /**
   * 「不感兴趣」（m2110 useDislikeElement → DislikeElement）。本版新增到仓储（A-9：原先页面直接提示成功、不调接口）。
   * 失败抛错
   */
  dislike(elementId: string): Promise<void>;
  /** 撤销不感兴趣 */
  undoDislike(elementId: string): Promise<void>;
  /** 举报元素（m2166 onSubmitReport → reportElement） */
  report(elementId: string, reason: string, caption?: string): Promise<void>;
  /** 新建元素（原 CreateSheet 上传 / URL / 笔记） */
  create(target: CreateTarget, inputs: NewElementInput[]): Promise<FeedElement[]>;
  /** 删除自己的元素（m2111 useDeleteElementsMutation：DeleteElements({ userId, elementIds })），失败抛错 */
  deleteElement(elementId: string): Promise<void>;
  /** 一次删掉多个自己的元素（主页「帖子」页多选删除，2026-12-03），失败抛错 */
  deleteElements(elementIds: string[]): Promise<void>;
  /** 添加 / 修改来源链接（m3083 useSetElementSourceUrl：SetElementSourceUrl({ input: { elementId, url } })），失败抛错 */
  setSourceUrl(elementId: string, url: string): Promise<void>;
  /** 推荐行为上报（本版自有后端）：曝光批量（参考版 RecordImpressionsBatch） */
  recordImpressions(impressions: ImpressionInput[]): Promise<void>;
  /** 打开元素（参考版 ViewElement） */
  recordView(elementId: string, userInteractionSource?: string | null, slateId?: string | null, contextId?: string | null): Promise<void>;
  /** 元素事件（参考版 RecordElementEvent） */
  recordEvent(input: ElementEventInput): Promise<void>;
}
