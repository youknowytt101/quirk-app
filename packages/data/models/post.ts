/**
 * 帖子（服务端 content/posts.ts，GraphQL PostInput / ElementPost）。
 * 发布页（标题 / 正文 / 可见范围）2026-12-05 删了：App 现在只在后台链接时带空 post（不建帖子）；
 * ElementPostInfo 留着给元素页互动面板显示帖子正文（链接导入的原帖正文、以前发的帖子）。
 */
export type PostVisibility = 'PUBLIC' | 'PRIVATE' | 'MUTUAL' | 'CUSTOM';

/** 建元素时带给服务端的 post 输入 */
export type PostPayload = {
  title?: string | null;
  body?: string | null;
  visibility?: PostVisibility | null;
  /** visibility = CUSTOM 时必填 */
  audienceUserIds?: string[] | null;
};

export type PostArticleBlockType = 'HEADING' | 'PARAGRAPH' | 'QUOTE' | 'BULLET' | 'NUMBER' | 'CODE' | 'MEDIA';
/** MEDIA 段只有 elementId（帖子里的一张图 / 一个视频），其余只有 text */
export type PostArticleBlock = { type: PostArticleBlockType; text: string | null; elementId: string | null };
/** 文章（X 长文）的排版（服务端 content/article.ts） */
export type PostArticle = { title: string; coverElementId: string | null; blocks: PostArticleBlock[] };

/** 元素页互动面板显示的帖子（ElementTile.post） */
export type ElementPostInfo = {
  title: string | null;
  body: string | null;
  visibility: PostVisibility;
  topics: string[];
  mentions: { userId: string; username: string | null }[];
  /** 帖子 id */
  id?: string;
  /** 文章才有；body 仍是标题 + 全文 */
  article?: PostArticle | null;
};
