/**
 * 几个页面各用一处的小查询（2026-12-05 从各页面挪进数据层：页面不直接碰 Document / mappers / urql）。
 * - useUserAvatarUrl：底栏「我的」头像（TabBarProfileIcon）、元素页底栏左钮的上传者头像（ElementBar）
 * - useBlockedUsers：设置 → 已拉黑（BlockedAccountsScreen）
 * - useElementSearchPreview：空合集页「按合集名搜到的图」预览（ClusterSuggestedElementsEmptyState）
 * - useTopicSquare：首页频道面板的热门关键词（TopicSquare）
 * - useTrendingTopics：搜索页的热门话题榜（search/TrendingTopics）
 * - useTopicSquareTranslations：热门关键词的译文（TopicSquare 翻译按钮）
 */
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from 'urql';

import {
  GetBlockedUsersDocument,
  GetUserProfileDocument,
  SearchGlobalElementsUserDocument,
  TopicSquareDocument,
  TopicSquareTranslationsDocument,
  TrendingTopicsDocument,
} from '../api/documents';
import { imageFromUrl, mapConnection, mapSearchElement, type ProfileDto, type PublicUserDto, type SearchElementDto } from '../api/mappers';
import { useViewerId } from '../state/session';
import { useFreshPolicy, useMarkFetched } from './useFreshPolicy';

/** 热门关键词的一个话题（服务端 TopicSuggestion） */
export type TopicSuggestion = { name: string; postCount: number; hot: boolean };

/**
 * 头像地址（去空白；没有为空串）、图片源（没有为 null）+ 重拉（断网恢复时 network-only）。
 * userId 可以是任何人（底栏「我的」查自己；元素页底栏左钮查上传者，2026-12-15）。currentUserId 是观看者（登录用户 / 游客），
 * 同 profile.getProfile：查别人时把被查的人当 currentUserId，服务端不认，拿不到头像（12-15 元素页底栏一直是默认头像）
 */
export function useUserAvatarUrl(userId: string | undefined) {
  const viewerId = useViewerId();
  const hasUserId = userId != null && userId !== '' && viewerId != null;
  const variables = useMemo(() => ({ userId: userId ?? '', currentUserId: viewerId ?? undefined }), [userId, viewerId]);
  const [result, reexecute] = useQuery<{ user?: ProfileDto | null }>({
    query: GetUserProfileDocument,
    variables,
    pause: !hasUserId,
    requestPolicy: 'cache-and-network',
  });
  const avatarUrl = result.data?.user?.avatarUrl?.trim() ?? '';
  const avatarSource = useMemo(() => (avatarUrl.length > 0 ? imageFromUrl(avatarUrl) : null), [avatarUrl]);
  const refetch = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return { avatarUrl, avatarSource, refetch };
}

type BlockedUsersData = { blockedUsers?: { items?: PublicUserDto[] | null } | null };

export function useBlockedUsers(userId: string) {
  const [{ data, fetching }] = useQuery<BlockedUsersData>({
    query: GetBlockedUsersDocument,
    variables: useMemo(() => ({ userId }), [userId]),
    pause: !userId,
  });
  const users = useMemo(() => (data?.blockedUsers?.items ?? []).map(mapConnection), [data]);
  return { users, fetching };
}

type SearchData = { search?: { elements?: { items?: SearchElementDto[] | null } | null } | null };

/** 按词搜公开图片，取前 count 个有图的 */
export function useElementSearchPreview(searchTerm: string, userId: string | undefined, count: number) {
  const variables = useMemo(
    () => ({
      searchTerm,
      userId: userId ?? undefined,
      contentType: 'IMAGE',
      enablePublicElements: true,
      origin: 'SEARCH_BOX',
      meta: { pageSize: count },
    }),
    [searchTerm, userId, count],
  );
  const [result] = useQuery<SearchData>({
    query: SearchGlobalElementsUserDocument,
    variables,
    pause: searchTerm.length === 0 || userId == null,
    requestPolicy: 'cache-first',
  });
  const previews = useMemo(
    () =>
      (result.data?.search?.elements?.items ?? [])
        .slice(0, count)
        .map(mapSearchElement)
        .filter((e) => e.image != null),
    [result.data, count],
  );
  return { previews, fetching: result.fetching };
}

/** visible 为假时不拉（面板关着） */
export function useTopicSquare(visible: boolean) {
  const [result] = useQuery<{ topicSquare: TopicSuggestion[] }>({ query: TopicSquareDocument, pause: !visible, requestPolicy: 'cache-and-network' });
  return { topics: result.data?.topicSquare, fetching: result.fetching };
}

/** 近 7 天比平时多起来的话题，postCount 是这 7 天的帖子数（2026-12-22） */
export function useTrendingTopics() {
  const requestPolicy = useFreshPolicy('trendingTopics');
  const [result, reexecute] = useQuery<{ trendingTopics: TopicSuggestion[] }>({ query: TrendingTopicsDocument, requestPolicy });
  useMarkFetched('trendingTopics', requestPolicy, result);
  const refresh = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return { topics: result.data?.trendingTopics, fetching: result.fetching, error: result.error, refresh };
}

const EMPTY_PINNED: string[] = [];

type TopicTranslationsData = { topicSquareTranslations: { available: boolean; items: { name: string; text: string }[] } };

/**
 * 热门关键词翻成 lang 的译文（话题名 → 译文；没翻出来的不在表里，显示原文）。enabled 为 false 时不拉。
 * pinned（2026-12-15）：顺带要译文的话题名（首页我的频道里的话题，不在热门池子里的也翻）。
 * available：服务端配了翻译引擎（拉到之前为 undefined）。
 * 增删置顶话题时 pinned 变了是新查询，结果回来前先沿用同一语言上一次的译文（不闪回原文）
 */
export function useTopicSquareTranslations(lang: string, enabled: boolean, pinned: string[] = EMPTY_PINNED) {
  const variables = useMemo(() => ({ lang, pinned }), [lang, pinned]);
  const [result] = useQuery<TopicTranslationsData>({ query: TopicSquareTranslationsDocument, variables, pause: !enabled, requestPolicy: 'cache-and-network' });
  const fresh = result.data?.topicSquareTranslations;
  const [kept, setKept] = useState<{ lang: string; data: TopicTranslationsData['topicSquareTranslations'] } | null>(null);
  if (fresh != null && (kept?.data !== fresh || kept.lang !== lang)) setKept({ lang, data: fresh });
  const data = fresh ?? (kept?.lang === lang ? kept.data : undefined);
  const translations = useMemo(() => new Map((data?.items ?? []).map((x) => [x.name, x.text])), [data]);
  return { translations, available: data?.available, fetching: result.fetching, failed: result.error != null && data == null };
}
