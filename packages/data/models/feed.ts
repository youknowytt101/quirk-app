/**
 * 首页 Feed 的数据模型。
 * 参考版走 GraphQL（For You：推荐元素瀑布流；Following：关注的人保存元素的动态，
 * 见m3434 FeedItemContent / m3437 FeedItemHeader 用到的字段）。
 */
import type { ImageSource } from './content';
import type { FilterableContent } from './contentFiltering';

/** 元素（参考版 ElementInterface 的子集：页面目前只用图片类） */
export type FeedElement = FilterableContent & {
  id: string;
  /** For You 推荐批次（服务端 recommendationContext.slateId），推荐行为上报带上 */
  slateId?: string;
  /** 作者 id（拉黑后首页立刻去掉这个人的帖子用）；没选 owner 的来源没有 */
  ownerId?: string;
  image: ImageSource;
  /** 宽 / 高 */
  aspectRatio: number;
  /** 多图元素（原 StackIcon 标记），1 表示单图 */
  mediaCount: number;
  /** 关注流：因为这个关注的人收藏了才出现（作者就是关注的人时没有），时间线卡片顶上标「某某收藏了」 */
  savedBy?: { id: string; name: string };
  /** 文章（格子上的图是封面）：点开进帖子页读，不进看图页 */
  isArticle?: true;
  /** 视频元素（右上角 PlayIcon） */
  isVideo?: boolean;
  /**
   * 视频元素的播放地址（信息流已经下发的签名 m3u8 / mp4 地址）。本版 2026-12-15：元素页详情回来前就用它起播，
   * 省掉等详情的那个往返（features/element/seedVideoUri）；Document 没选视频 url 的来源页没有，照旧等详情
   */
  videoUri?: string;
  /** 媒体的 blurHash（m2450 getElementBlurHash）；网格格子用它的主色做底色（m2451 getHexColorFromBlurHash） */
  blurHash?: string;
  /** 文字类元素：'url' 是无图链接，'note' 是纯文字帖和旧笔记。 */
  text?: ElementText;
  /**
   * 有媒体的链接元素（原 WebsiteElementTile 带 media；m2454 hasLinkFooter）：网格卡片下方挂链接条（m2453）。
   * 没有媒体的链接元素不挂它，走 text { kind 'url' }（m2377 LinkFallbackCard）
   */
  link?: { url: string; articleTitle?: string };
  /**
   * 上传状态占位格（m3308 UPLOAD_PLACEHOLDER_TYPENAME 'UploadFeedStateElement'）：主页 / 合集网格第一格的虚线框，
   * 不是真元素，渲染成 UploadFeedStateTile（features/upload）
   */
  uploadPlaceholder?: true;
};

import type { PostPayload } from './post';

/** 笔记 / 链接元素的内容 */
export type ElementText = { kind: 'note' | 'url'; body: string; /** kind = url：网页标题，没有预览图的链接卡片也可能有 */ title?: string };

/** 新建元素的输入（m3052 / m3056 CreateSheet → 上传媒体、m3082 URL；笔记 2026-12-05 去掉） */
export type NewElementInput =
  | { kind: 'media'; uri: string; width: number; height: number; isVideo: boolean }
  /** preview：App 自己抓的网页预览（链接卡片帖，2026-12-04）；X 链接不带 */
  | { kind: 'url'; url: string; post?: PostPayload; preview?: { title: string | null; imageUrl: string | null } | null };

/** 新建元素加到哪：某个合集，或自己的主页（原 isOnProfile） */
export type CreateTarget = { type: 'cluster'; clusterId: string } | { type: 'profile' };

/**
 * For You 就绪检查结果（m2760 ensureForYouFeedReady）：ready（repaired = 是否做过自动修复），
 * 或 failed + reason（feed_not_ready / topic_selection_failed / config_fetch_failed / not_authenticated）。
 */
export type ForYouReadyResult =
  | { status: 'ready'; repaired: boolean }
  | { status: 'failed'; reason: 'feed_not_ready' | 'topic_selection_failed' | 'config_fetch_failed' | 'not_authenticated' };

export type UserSummary = {
  id: string;
  username: string;
  fullName: string;
  avatar: ImageSource | null;
  /** 账号绑定了认证主页（品牌 / 合作方，原 me.verifiedProfile）。m2211 登录时据此走 finalizeDesktopOnlySession →
   * requiresDesktop → OpenDesktop（m3640）。只在 getMe 里给 */
  hasVerifiedProfile?: boolean;
};

export type Page<T> = { items: T[]; nextCursor: string | null };
