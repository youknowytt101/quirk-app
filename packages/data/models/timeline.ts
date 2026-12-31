/**
 * 首页信息流布局和时间线卡片（本版新增，参考版没有对应模块；2026-12-17，用户要求做两种首页结构、侧边栏切换）。
 * - masonry：两列瀑布流（原来的样子）
 * - timeline：单列时间线，左边头像，右边一列名字、@用户名、发布时间和帖子菜单、文案、圆角媒体（一条帖子的多张图 / 视频横滑轮播）
 */
import type { ImageSource } from './content';
import type { FeedElement } from './feed';

export type HomeFeedLayout = 'masonry' | 'timeline';
/** 没选过的人（第一次打开）看时间线（2026-12-24 用户定，之前是瀑布流） */
export const DEFAULT_HOME_FEED_LAYOUT: HomeFeedLayout = 'timeline';

/** 看主页「帖子」用的样式（2026-12-22，用户定三种）：timeline 同首页时间线、masonry3 三列瀑布流、masonry2 两列瀑布流 */
export const PROFILE_FEED_LAYOUTS = ['timeline', 'masonry3', 'masonry2'] as const;
export type ProfileFeedLayout = (typeof PROFILE_FEED_LAYOUTS)[number];
export const DEFAULT_PROFILE_FEED_LAYOUT: ProfileFeedLayout = 'masonry2';

/** 我对这个作者：NONE = 没有；SNOOZED = 隐藏 30 天；MUTED = 屏蔽（同服务端 UserMuteState） */
export type AuthorMute = 'NONE' | 'SNOOZED' | 'MUTED';

/** 时间线卡片除了格子已有的字段（图、比例、视频地址）之外要补的那些，按元素 id 成批取（queries/timelineCards） */
export type TimelineCard = {
  id: string;
  /** 这份数据的请求是什么时候发出的 */
  requestedAt: number;
  /** ISO 时间（导入的是原帖发布时间） */
  createdAt: string;
  author: {
    id: string;
    /** 显示名，没有就用用户名 */
    name: string;
    username: string | null;
    avatar: ImageSource | null;
    isPro: boolean;
    /** 取这份数据时关注了没有；之后自己改过的以 state/relationships 为准，界面用 useIsAuthorFollowed */
    isFollowed: boolean;
    /** 取这份数据时隐藏 / 屏蔽了没有；同上，界面用 useMuteState */
    mute: AuthorMute;
  };
  /** 文案：发布页填的标题 + 正文；没有就用原帖文案（X 导入）；都没有为 null */
  text: string | null;
  /** text 的译文（界面语言）和原文语言（认不出为 null）；不用翻、还没翻好为 null（2026-12-22，显示哪份由 PostTranslation 定） */
  translation: { text: string; sourceLang: string | null } | null;
  /** 译文还在翻：画在屏幕上的由 useAwaitTranslation 等着要 */
  translationPending: boolean;
  /** 文章才有：标题和封面（组里哪一张）；text 是标题 + 全文 */
  article: { title: string; coverElementId: string | null } | null;
  /** 正文里 @ 到的本站用户（服务端解析的） */
  mentions: { userId: string; username: string | null }[];
  commentCount: number;
  saveCount: number;
  /** 自己的合集 / 主页里有它（游客恒为 false） */
  saved: boolean;
  /** 同组的几张（一条多图帖子，按组内顺序，含这一张）；不在组里为空数组 */
  groupMembers: FeedElement[];
};
