/**
 * 内容过滤（m1743 toContentFilteringOptions / toTreatment、m1742 useContentFilterStore、
 * m2959 useContentFiltering，接口 UserContentFilteringSettings { explicit, suggestive, aiGenerated }）。
 *
 * - 三档 Show / Blur / Hide（接口枚举 SHOW / BLUR / HIDE）
 * - 默认值照 m1743：aiGenerated Show、suggestive Blur、explicit Blur
 * - Hide：过滤选项随请求发给服务端，列表里直接不出现；Blur：媒体模糊，点「View explicit content」揭开
 * - 元素的 notSafeForWorkStatus：SAFE / SUGGESTIVE / EXPLICIT；aiGenerated 布尔
 */
export type ContentFilterLevel = 'Show' | 'Blur' | 'Hide';

export type ContentFilteringSettings = {
  aiGenerated: ContentFilterLevel;
  suggestive: ContentFilterLevel;
  explicit: ContentFilterLevel;
};

export const DEFAULT_CONTENT_FILTERING: ContentFilteringSettings = {
  aiGenerated: 'Show',
  suggestive: 'Blur',
  explicit: 'Blur',
};

/** m1743 areContentFilteringOptionsEqual */
export function areContentFilteringOptionsEqual(a: ContentFilteringSettings, b: ContentFilteringSettings): boolean {
  return a.aiGenerated === b.aiGenerated && a.suggestive === b.suggestive && a.explicit === b.explicit;
}

export type NsfwStatus = 'SAFE' | 'SUGGESTIVE' | 'EXPLICIT';

/** 带过滤标记的内容（元素卡片 / 详情都有） */
export type FilterableContent = { nsfw?: NsfwStatus; aiGenerated?: boolean };

const RANK: Record<ContentFilterLevel, number> = { Show: 0, Blur: 1, Hide: 2 };

/** 一个元素最终的处理方式：命中的几类里取最严的 */
export function treatmentFor(content: FilterableContent, settings: ContentFilteringSettings): ContentFilterLevel {
  const hits: ContentFilterLevel[] = ['Show'];
  if (content.nsfw === 'EXPLICIT') hits.push(settings.explicit);
  if (content.nsfw === 'SUGGESTIVE') hits.push(settings.suggestive);
  if (content.aiGenerated) hits.push(settings.aiGenerated);
  return hits.reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
}

export const toApiLevel = (l: ContentFilterLevel) => l.toUpperCase();
export const fromApiLevel = (v: string | null | undefined): ContentFilterLevel => (v === 'BLUR' ? 'Blur' : v === 'HIDE' ? 'Hide' : 'Show');
