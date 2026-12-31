/**
 * 【本版新增】元素评论 API 实现（2026-11-27；服务端 server/src/graphql/commentsSchema.ts，Document 见 documents/own.ts 的 ElementComment*）。
 * 服务端错误的 detail（COMMENT_EMPTY / COMMENT_TOO_LONG）和 code（RATE_LIMITED / NOT_FOUND / FORBIDDEN）换成 CommentError。
 */
import {
  COMMENT_REPLIES_PAGE_SIZE,
  COMMENTS_PAGE_SIZE,
  CommentError,
  type CommentErrorCode,
  type CommentImageDraft,
  type CommentSort,
  type ElementComment,
  type ElementCommentPage,
  type ElementEngagement,
} from '../models/comments';
import type { CommentRepository } from '../repositories/CommentRepository';
import { ApiError } from './apiError';
import { mapChatUser, type ChatUserDto } from './chatMappers';
import { gql } from './graphqlClient';
import {
  CreateElementCommentDocument,
  DeleteElementCommentDocument,
  ElementCommentRepliesDocument,
  ElementCommentsDocument,
  ElementEngagementDocument,
  LikeElementCommentDocument,
  ReportElementCommentDocument,
  UnlikeElementCommentDocument,
} from './documents';
import { uploadImage } from './upload';
import type { NsfwStatus } from '../models/contentFiltering';

type ElementCommentDto = {
  id: string;
  elementId: string;
  parentId?: string | null;
  authorId: string;
  author?: ChatUserDto | null;
  replyToUser?: ChatUserDto | null;
  body: string;
  image?: { url?: string | null; width: number; height: number; blurhash?: string | null; notSafeForWorkStatus: NsfwStatus } | null;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  replyCount: number;
  isElementOwner: boolean;
  canDelete: boolean;
  likedByElementOwner: boolean;
  /** 只有顶层评论列表带 */
  ownerReply?: ElementCommentDto | null;
};
type PageDto = { items: ElementCommentDto[]; nextCursor: string | null };

export function mapElementComment(c: ElementCommentDto): ElementComment {
  return {
    id: c.id,
    elementId: c.elementId,
    parentId: c.parentId ?? null,
    authorId: c.authorId,
    author: mapChatUser(c.author),
    replyToUser: mapChatUser(c.replyToUser),
    body: c.body,
    image: c.image
      ? { uri: c.image.url ?? null, width: c.image.width, height: c.image.height, blurhash: c.image.blurhash ?? null, nsfw: c.image.notSafeForWorkStatus }
      : null,
    createdAt: c.createdAt,
    likeCount: c.likeCount,
    likedByMe: c.likedByMe,
    replyCount: c.replyCount,
    isElementOwner: c.isElementOwner,
    canDelete: c.canDelete,
    likedByElementOwner: c.likedByElementOwner,
    ownerReply: c.ownerReply ? mapElementComment(c.ownerReply) : null,
  };
}

const mapPage = (p: PageDto): ElementCommentPage => ({ items: p.items.map(mapElementComment), nextCursor: p.nextCursor });

const KNOWN: ReadonlySet<string> = new Set<CommentErrorCode>(['COMMENT_EMPTY', 'COMMENT_TOO_LONG', 'RATE_LIMITED', 'NOT_FOUND', 'FORBIDDEN']);

/** GraphQL 业务错误 → CommentError；网络 / 登录类原样抛 */
function toCommentError(e: unknown): unknown {
  if (!(e instanceof ApiError) || e.kind !== 'graphql') return e;
  const ext = e.graphQLErrors[0]?.extensions ?? {};
  const detail = typeof ext.detail === 'string' ? ext.detail : null;
  const code = typeof ext.code === 'string' ? ext.code : null;
  const known = detail && KNOWN.has(detail) ? detail : code && KNOWN.has(code) ? code : null;
  return known ? new CommentError(known as CommentErrorCode) : e;
}

async function call<T>(document: string, variables?: Record<string, unknown>): Promise<T> {
  try {
    return await gql<T>(document, variables);
  } catch (e) {
    throw toCommentError(e);
  }
}

export class ApiCommentRepository implements CommentRepository {
  async getEngagement(elementId: string): Promise<ElementEngagement> {
    return (await call<{ elementEngagement: ElementEngagement }>(ElementEngagementDocument, { elementId })).elementEngagement;
  }

  async listComments(elementId: string, sort: CommentSort, after?: string | null) {
    const data = await call<{ elementComments: PageDto }>(ElementCommentsDocument, {
      elementId,
      first: COMMENTS_PAGE_SIZE,
      after: after ?? null,
      sort: sort.toUpperCase(),
    });
    return mapPage(data.elementComments);
  }

  async listReplies(commentId: string, after?: string | null) {
    const data = await call<{ elementCommentReplies: PageDto }>(ElementCommentRepliesDocument, {
      commentId,
      first: COMMENT_REPLIES_PAGE_SIZE,
      after: after ?? null,
    });
    return mapPage(data.elementCommentReplies);
  }

  async createComment(elementId: string, body: string, replyToCommentId?: string | null, image?: CommentImageDraft | null) {
    const imageUploadId = image ? await uploadImage(image.uri, 'COMMENT') : null;
    const data = await call<{ createElementComment: ElementCommentDto }>(CreateElementCommentDocument, {
      elementId,
      body,
      replyToCommentId: replyToCommentId ?? null,
      imageUploadId,
    });
    return mapElementComment(data.createElementComment);
  }

  async deleteComment(commentId: string) {
    await call(DeleteElementCommentDocument, { commentId });
  }

  async setLiked(commentId: string, liked: boolean) {
    if (liked) {
      const data = await call<{ likeElementComment: { likeCount: number; likedByMe: boolean } }>(LikeElementCommentDocument, { commentId });
      return { likeCount: data.likeElementComment.likeCount, likedByMe: data.likeElementComment.likedByMe };
    }
    const data = await call<{ unlikeElementComment: { likeCount: number; likedByMe: boolean } }>(UnlikeElementCommentDocument, { commentId });
    return { likeCount: data.unlikeElementComment.likeCount, likedByMe: data.unlikeElementComment.likedByMe };
  }

  async reportComment(commentId: string, reason?: string | null) {
    await call(ReportElementCommentDocument, { commentId, reason: reason ?? null });
  }
}
