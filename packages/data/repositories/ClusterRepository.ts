import type { ClusterDetails, ClusterEditInput } from '../models/cluster';
import type { FeedElement, Page } from '../models/feed';
import type { InteractionContext } from '../models/interactions';
import type { ProfileCollection } from '../models/profile';

/** 合集详情页数据（m3262 UserClusterScreen）。 */
/** 一次拖动排序（m3258 createReorderCommit）：elementId 挪到 insertAfterElementId 后面，null = 最前（m3259 getInsertAfterItemId） */
export type ReorderMove = { elementId: string; insertAfterElementId: string | null };

export interface ClusterRepository {
  getCluster(clusterId: string): Promise<ClusterDetails>;
  /** 关注 / 取消关注别人的合集（m3278 useFollowClusterMutation / useUnfollowClusterMutation，input {clusterId, userId}） */
  setFollowing(clusterId: string, follow: boolean): Promise<void>;
  getElements(clusterId: string, cursor: string | null, pageSize?: number): Promise<Page<FeedElement>>;
  /** 合集页「相似」（m3272 useClusterSimilarElements → SimilarElementsForCluster：clusterRecommendations.elementsV2，不翻页） */
  getSimilarElements(clusterId: string): Promise<FeedElement[]>;
  /**
   * 整理态拖完一次（m3255 onReorder → m3260 useReorderClusterElement）：只提交被拖的那个元素挪到谁后面（move，m3258 createReorderCommit），
   * orderedIds 是完整新顺序
   */
  reorderElements(clusterId: string, orderedIds: string[], move: ReorderMove): Promise<void>;
  /** 从合集里移除（m2190 Remove） */
  removeElements(clusterId: string, ids: string[]): Promise<void>;
  /** 移到另一个合集（m2190 Move） */
  moveElements(fromClusterId: string, toClusterId: string, ids: string[]): Promise<void>;
  /**
   * 把元素存进合集（m3094 useMoveElements.connectElementToCluster → EditElementsConnectionsToClusters，
   * 只 connect 不 disconnect）。长按格子开的 Move 面板选中合集时用（批 3，m2643 → SHEET_NAMES.MOVE）。
   */
  /** attribution：从哪个页面 / 批次 / 种子收的（推荐归因，本版加的） */
  connectElements(clusterId: string, ids: string[], attribution?: InteractionContext): Promise<void>;
  /** 编辑页保存（m2315 useEditCluster） */
  updateCluster(clusterId: string, input: ClusterEditInput): Promise<void>;
  /** 合集菜单：置顶 / 取消置顶、删除（m3028 ClusterMenuSheetContent） */
  setPinned(clusterId: string, pinned: boolean): Promise<void>;
  deleteCluster(clusterId: string): Promise<void>;
  /** 新建合集（m3037 CreateClusterMutation，input 带 parentClusterId：给了就是子合集），返回新合集 id */
  createCluster(input: { name: string; isPrivate: boolean; parentClusterId?: string | null }): Promise<string>;
  // 本版：合集标价 / 购买随 2026-11-21 去掉付费删除（改成 Pro 才能保存部分元素，见 models/pro）
  /** 子合集列表（m3094 useMoveSheetSubclusters → MoveSubclusters 查询），Move 面板的子合集树用（6j-1b） */
  getSubclusters(clusterId: string): Promise<ProfileCollection[]>;
  /** 换封面（m2308 useSaveCoppedImage 的 cluster-cover 分支 → editCluster coverImageUrl） */
  setCover(clusterId: string, imageUri: string): Promise<void>;
  /** 合集内搜索（m3281 UserClusterSearchOverlay → searchClusterElements） */
  searchElements(clusterId: string, query: string): Promise<Page<FeedElement>>;
  /** 子合集从父合集移出、变成顶层合集（m3085 DetachClusterFromParent({ input: { clusterId, userId } })），失败抛错 */
  detachFromParent(clusterId: string): Promise<void>;
  // 参考版的协作者操作（leaveCollaboration / removeCollaborator）随协作者功能删除（2026-11-18 用户要求）
}
