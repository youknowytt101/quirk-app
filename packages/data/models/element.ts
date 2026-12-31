/**
 * 元素详情的数据模型（m2653 ElementsViewerScreen / m2659 ElementCarouselItem）。
 */
import type { ImageSource } from './content';
import type { ElementText } from './feed';
import type { FilterableContent } from './contentFiltering';

/**
 * 视频进度条缩略图拼图（本版 2026-12-18，服务端 Video.storyboard）：一张 jpg 里按 columns 列排着 count 帧，
 * 第 i 帧是第 i × interval 秒的画面，在第 i % columns 列、第 floor(i / columns) 行，每帧 frameWidth × frameHeight 像素
 */
export type VideoStoryboard = {
  url: string;
  interval: number;
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  count: number;
};

export type ElementDetails = FilterableContent & {
  id: string;
  /** 多图元素有多张（参考版大图区可以左右滑）；在组里时是组里每一张（顺序同 mediaElementIds） */
  images: ImageSource[];
  /**
   * 组（2026-11-25，参考版 schema ElementTile.group）：一条推文 / 一次多选上传的几张，每张是独立元素。
   * 在组里时 images 的每一张对应这里的元素 id（缓存键按各自元素），mediaIndex 是当前元素在组里第几张（元素页从这一张开始）
   */
  mediaElementIds?: string[];
  mediaIndex?: number;
  /** 在组里时：这条帖子的评论和计数记在哪个元素上（组里第一张，信息流里代表这条帖子的也是它） */
  commentElementId?: string;
  /** 宽 / 高 */
  aspectRatio: number;
  isVideo: boolean;
  /** 视频地址（原 Video.mux.playbackUrl / url） */
  video?: { source: number | { uri: string } };
  /** 视频进度条缩略图拼图（本版 2026-12-18）；还没生成的没有 */
  videoStoryboard?: VideoStoryboard;
  /** 当前用户有没有保存过 */
  saved: boolean;
  /** 笔记 / 链接元素 */
  text?: ElementText;
  /** 有媒体的链接元素：原网页地址和标题（同 FeedElement.link） */
  link?: { url: string; articleTitle?: string };
  /**
   * 保存过它的人（m1725 getElementTopUserConnections → m2664 ConnectionsInfo）：前几位头像 + 总数。
   * count 为 0 时元素页 metaRow 左侧什么都不显示
   */
  connections?: ElementConnections;
  /** 来源链接（m1725 getElementResolvedUrl / getLinkFallbackDomain；有才显示 metaRow 右侧 ↗，m2689 SourceLabel） */
  sourceUrl?: string;
  /**
   * 元素作者 id（m1725 getElementOwnerId：element.ownerId ?? element.owner.id）。
   * m2109 isElementOwnedBy(element, userId) 为真才显示「添加来源 / 编辑来源」。没给当作不是自己的
   */
  ownerId?: string;
  /**
   * 元素描述（m1725 getElementGeneratedCaptionText：generatedCaption.text trim 后非空才有）。
   * 原文里用 `<n>…</n>` 标出可点的标签词（m2683 parseCaptionSegments）；商品元素不显示（m2660）
   */
  caption?: string;
};

/**
 * 从哪里打开的元素页（原 ELEMENTS_VIEWER 路由参数 source）。决定菜单里「删除 / 移除」那一项（m2111）：
 * - all-elements：设置 → 全部元素（m2639）→ 删除元素（DeleteElements）
 * - profile：主页网格（m3305；别人主页带 userId）→ 从自己主页移除（断开公开元素合集）
 * - collection：合集网格（m3264）→ 从这个合集移除（断开 collectionId）
 */
export type ElementViewerSource = { kind: 'all-elements' } | { kind: 'profile'; userId?: string } | { kind: 'collection'; collectionId: string };

/** m2665 AvatarStack 的一项：verified 时参考版用 verifiedAvatarUrl（SVG 字标，m2262 RemoteSvgAvatar 模板模式） */
/** seed：没头像图时画按用户 id 取色的默认头像（本版 2026-12-04，同主页） */
export type ElementConnectionAvatar = { avatar: ImageSource | null; verified: boolean; seed?: string };

export type ElementConnections = { avatars: ElementConnectionAvatar[]; count: number };

/** 元素连接面板（m2666 ElementConnectionsSheet）的两个标签：保存它的人、收录它的合集 */
export type ElementConnectionLists = {
  profiles: import('./profile').ProfileConnection[];
  clusters: ElementConnectionCluster[];
};

export type ElementConnectionCluster = import('./profile').ProfileCollection & { ownerUsername: string; isFollowed?: boolean };

/** 连接面板一页（m2661 useElementConnectionsProfiles / Clusters 的游标分页）；total 用于标签计数 */
export type ElementConnectionPage<T> = { items: T[]; nextCursor: string | null; total: number };

/*
 * 参考版的商品元素（ProductElementTile / element.product：商品名、品牌、价格、售罄、商品页链接、Shop 按钮强调色，6c）
 * 本版 2026-11-18 用户要求随原商城一起去掉，ElementProduct 类型删除。
 */
