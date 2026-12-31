/**
 * 【本版新增】元素评论（2026-11-27，参考版没有）。api 实现走 documents/own 的 ElementComment* Document。
 * 业务错误抛 CommentError（models/comments），界面按 code 出文案。
 */
import type { CommentImageDraft, CommentSort, ElementComment, ElementCommentPage, ElementEngagement } from '../models/comments';

export interface CommentRepository {
  /** 互动面板头部：查看次数、评论数 */
  getEngagement(elementId: string): Promise<ElementEngagement>;
  /** 顶层评论；after 只能接同一种排序的上一页 */
  listComments(elementId: string, sort: CommentSort, after?: string | null): Promise<ElementCommentPage>;
  /** 某条顶层评论下的回复，旧的在前 */
  listReplies(commentId: string, after?: string | null): Promise<ElementCommentPage>;
  /** 发评论；replyToCommentId 给了就是回复（回复的回复由服务端挂到同一条顶层下面）；image 先上传再发 */
  createComment(elementId: string, body: string, replyToCommentId?: string | null, image?: CommentImageDraft | null): Promise<ElementComment>;
  deleteComment(commentId: string): Promise<void>;
  setLiked(commentId: string, liked: boolean): Promise<{ likeCount: number; likedByMe: boolean }>;
  reportComment(commentId: string, reason?: string | null): Promise<void>;
}
