/**
 * 元素页详情：ElementDetailsById + ElementSavedState → ElementDetails。
 * ApiElementRepository 用（S7）。
 *
 * 字段来源（参考版模块）：
 * - 图片 / 视频：elementView.media（MultiMediaElementView）?? element.multipleMedia ?? element.media
 * - 内容标记 / 笔记 / 链接：mapElementTile（参考版这里还有商品 m1725 getProductElement*，本版 2026-11-18 去掉）
 * - 保存者头像组（m2660）：getElementTopUserConnections(view)，每项 { avatarUrl ?? '', verifiedAvatarUrl: verifiedProfile?.avatarUrl ?? null }，
 *   两个都空的项丢掉；总数取 topUserConnections.meta.count。ElementDetailsById 的 topUsers 没选 verifiedProfile，
 *   所以经这条 Document 的认证头像（字标）都会被丢掉——照参考版。
 * - 来源链接：element.source.url（m1725 getElementResolvedUrl；FeedElementTile 里别名 sourceUrl）
 * - 作者：element.ownerId ?? element.owner.id（m1725 getElementOwnerId）
 * - 认证署名（m2660 ElementVerifiedProfileAttribution）：2026-11-26 用户定账户只分普通 / Pro、去掉认证，不再查也不显示
 * - 保存态：areSavedToLibrary[0]
 */
import type { ElementConnections, ElementDetails } from '../models/element';
import { ElementDetailsByIdDocument, ElementSavedStateDocument } from './documents';
import { elementImage, getElementGeneratedCaptionText, imageFromUrl, mapElementTile, type ElementTileDto, type MediaDto } from './mappers';

type UserConnectionDto = { id: string; avatarUrl?: string | null; verifiedProfile?: { avatarUrl?: string | null } | null };

export type ElementDetailsByIdData = {
  elementView: {
    element: ElementTileDto & { ownerId?: string | null; owner?: { id: string } | null };
    topUserConnections?: { items?: UserConnectionDto[] | null; meta?: { count?: number | null } | null } | null;
    media?: MediaDto[] | null;
  };
};

export type ElementSavedStateData = { areSavedToLibrary: boolean[] };

type QueryFn = <T>(document: string, variables: Record<string, unknown>) => Promise<T>;

/** 两个查询并发（参考版元素页 m2660 / m2710 各自发；本版元素页还是一次 getElement 取全） */
export async function fetchElementDetails(query: QueryFn, elementId: string, viewerId: string): Promise<ElementDetails> {
  const [view, saved] = await Promise.all([
    query<ElementDetailsByIdData>(ElementDetailsByIdDocument, { id: elementId, viewerId }),
    query<ElementSavedStateData>(ElementSavedStateDocument, { elementId, userId: viewerId }),
  ]);
  return mapElementDetails(view, saved);
}

function videoSourceFromUrl(uri: string): { source: { uri: string } } {
  return { source: { uri } };
}

function mapTopUserConnections(view: ElementDetailsByIdData['elementView']): ElementConnections | undefined {
  const top = view.topUserConnections;
  if (top == null) return undefined;
  const avatars = (top.items ?? []).flatMap((u) => {
    const avatarUrl = u.avatarUrl ?? '';
    const verifiedAvatarUrl = u.verifiedProfile?.avatarUrl ?? null;
    if (avatarUrl.length > 0) return [{ avatar: imageFromUrl(avatarUrl), verified: false }];
    if (verifiedAvatarUrl) return [{ avatar: imageFromUrl(verifiedAvatarUrl), verified: true }];
    // 本版 2026-12-04（用户要求文字 / 投票帖也有头像）：没头像图的人不再丢掉，画按 id 取色的默认头像（同主页），否则只剩「+1」
    return [{ avatar: null, verified: false, seed: u.id }];
  });
  return { avatars, count: top.meta?.count ?? avatars.length };
}

export function mapElementDetails(view: ElementDetailsByIdData, saved: ElementSavedStateData): ElementDetails {
  const el = view.elementView.element;
  const card = mapElementTile(el);
  const medias = view.elementView.media ?? el.multipleMedia ?? (el.media ? [el.media] : []);
  const ownerId = el.ownerId ?? el.owner?.id ?? undefined;
  const videoMedia = medias.find((m) => m.__typename === 'Video');
  const videoUri = videoMedia?.mux?.playbackUrl ?? videoMedia?.url;
  const sourceUrl = el.source?.url ?? el.source?.sourceUrl ?? undefined;
  const details: ElementDetails = {
    id: el.id,
    images: medias.length
      ? medias.map((m) => elementImage(m.__typename === 'Video' ? (m.thumbnail?.url ?? m.url) : (m.url ?? m.video?.thumbnailUrl), m.blurHash) ?? { uri: '' })
      : [card.image],
    aspectRatio: card.aspectRatio,
    isVideo: !!card.isVideo,
    saved: !!saved.areSavedToLibrary[0],
    text: card.text,
    video: videoUri ? videoSourceFromUrl(videoUri) : undefined,
    connections: mapTopUserConnections(view.elementView),
    sourceUrl: sourceUrl || undefined,
    ownerId,
  };
  const caption = getElementGeneratedCaptionText(el);
  if (caption != null) details.caption = caption;
  // 参数不成形（间隔 / 帧数 / 列数不是正数）的当作没有拼图，进度条只显示时间
  const board = videoMedia?.storyboard;
  if (board && board.interval > 0 && board.count > 0 && board.columns > 0 && board.rows > 0 && board.frameWidth > 0 && board.frameHeight > 0) {
    details.videoStoryboard = board;
  }
  if (card.link) details.link = card.link;
  if (card.nsfw) details.nsfw = card.nsfw;
  if (card.aiGenerated) details.aiGenerated = true;
  return details;
}
