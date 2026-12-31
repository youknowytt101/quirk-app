/**
 * 【本版新增】元素评论（2026-11-27，参考版没有；服务端 server/src/modules/comments）。
 * 只有一层回复：parentId 为空是顶层；回复的 parentId 一律是顶层评论 id，replyToUser 是被回复的人。
 */
import type { ChatUser } from './chat';
import type { NsfwStatus } from './contentFiltering';

/** 评论里的人（和聊天共用一个形状：id / 用户名 / 显示名 / 头像 / Pro） */
export type CommentUser = ChatUser;

/** 评论配图（2026-12-22）；uri 为 null = 游客看不安全的图，只有宽高 / blurhash */
export type CommentImage = { uri: string | null; width: number; height: number; blurhash: string | null; nsfw?: NsfwStatus };
/** 还没发出去的配图（本机文件） */
export type CommentImageDraft = { uri: string; width: number; height: number };

export type ElementComment = {
  id: string;
  elementId: string;
  /** 顶层评论 id；顶层自己为 null */
  parentId: string | null;
  authorId: string;
  /** 删号的人为 null */
  author: CommentUser | null;
  /** 回复的是谁（顶层为 null） */
  replyToUser: CommentUser | null;
  /** 只发图的是空串 */
  body: string;
  image: CommentImage | null;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  /** 回复数（只有顶层有意义） */
  replyCount: number;
  /** 评论人就是元素作者（打「作者」标签） */
  isElementOwner: boolean;
  /** 我能删（评论作者或元素作者） */
  canDelete: boolean;
  /** 元素作者赞过（显示「作者赞过」） */
  likedByElementOwner: boolean;
  /** 元素作者在这条下面的第一条回复：回复收着时也直接露出来（只有顶层评论列表带） */
  ownerReply: ElementComment | null;
  /** 前端乐观插入、还没收到服务端结果 */
  pending?: boolean;
};

/** 顶层评论的排序（2026-12-22），按弹窗里的次序；相关 = 点赞、回复和新旧综合（算法在服务端 modules/comments） */
export const COMMENT_SORTS = ['recent', 'relevant', 'likes'] as const;
export type CommentSort = (typeof COMMENT_SORTS)[number];
export const DEFAULT_COMMENT_SORT: CommentSort = 'relevant';

export type ElementCommentPage = { items: ElementComment[]; nextCursor: string | null };

/**
 * createdAt：上传时间（导入的是原帖发布时间）。
 * saveCount：多少人收藏了（不算作者）；downloadCount / shareCount：被下载 / 转发次数（不算作者）。口径见 server/src/modules/comments/comments.ts
 */
export type ElementEngagement = {
  elementId: string;
  createdAt?: string | null;
  viewCount: number;
  saveCount: number;
  downloadCount: number;
  shareCount: number;
  commentCount: number;
};

/** 一条评论最多多少个字符（和服务端 COMMENT_MAX_LENGTH 一致，按码点算） */
export const COMMENT_MAX_LENGTH = 500;
export const COMMENTS_PAGE_SIZE = 20;
export const COMMENT_REPLIES_PAGE_SIZE = 10;

export type CommentErrorCode = 'COMMENT_EMPTY' | 'COMMENT_TOO_LONG' | 'RATE_LIMITED' | 'NOT_FOUND' | 'FORBIDDEN';

export class CommentError extends Error {
  constructor(readonly code: CommentErrorCode) {
    super(code);
    this.name = 'CommentError';
  }
}
