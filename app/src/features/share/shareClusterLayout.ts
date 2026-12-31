/**
 * 分享合集卡片的常量和布局（m3144 shareClusterLayout.ts + m3147 CLUSTER_SHARE_TEMPLATES；
 * 字号取 m3162 / m3164）。函数体逐条对应 m3144 的 worklet 源码（__initData.code）：
 * - Ts1 getAspectFillRect / Ts2 getAspectFitRect：图片 cover / contain 进 rect
 * - Ts3 seededRandom：sin 哈希伪随机
 * - Ts4 generateClusterShareLayouts：叠卡模板每个槽位的偏移和缩放（相互距离至少 350，最多试 50 次）
 * - Ts5 getClusterShareLoopFrame：翻页模板当前显示第几张
 * - Ts7 isSeededSlotVisible：叠卡模板某个槽位当前是否可见（一帧多一张，最多叠 SEEDED_MAX_STACK 张）
 * - Ts8 getCenteredTemplateRects：居中模板的 Found on 基线 / 方图 / 归属行位置
 * 叠卡层位置在 m3140（SeededPreviewCardLayer）里按导出画布 1080×1920 算再缩放到卡片尺寸，见 getSeededCardRect。
 */
/** m3147：轮播 4 页的顺序 */
export const CLUSTER_SHARE_TEMPLATES = ['branded_fullscreen', 'branded_seeded', 'branded_centered', 'unbranded_fullscreen'] as const;
export type ClusterShareTemplate = (typeof CLUSTER_SHARE_TEMPLATES)[number];

export const SHARE_CLUSTER_EXPORT_WIDTH = 1080;
export const SHARE_CLUSTER_EXPORT_HEIGHT = 1920;
export const FLIPBOOK_FPS = 6;
export const IMAGE_RADIUS = 4;
export const OVERLAY_TEXT_COLOR = '#FFFFFF';
export const FOUND_ON_TEXT_COLOR = 'rgba(255,255,255,0.6)';
/** 参考版 12；本版 2026-11-26 用户要求「Found on QUIRK」整体放大，并加和归属行药丸一样的毛玻璃底 */
export const FOUND_ON_FONT_SIZE = 16;
/** Found on 药丸底边到卡片底边的距离（参考版是文字基线距底 32；加药丸后改按药丸算） */
export const FOUND_ON_BOTTOM_OFFSET = 20;
/** 原 LOGO_TEXT_HEIGHT：字标基线以上的高度（字标图顶到基线）。参考版 12，随 Found on 一起放大 */
export const LOGO_TEXT_HEIGHT = 16;
/** 字标图整体高度：2026-11-25 改名 Quirk 后字标 QUIRK 的 Q 尾巴在基线下，图是字形单位 -91 ~ 715（基线以上 715） */
export const LOGO_IMAGE_HEIGHT = (LOGO_TEXT_HEIGHT * 806) / 715;
/** 参考版 5.866666666666666（QUIRK 字标）；QUIRK 字标图 432×108 */
export const LOGO_TEXT_ASPECT_RATIO = 4;
export const FOUND_ON_LOGO_GAP = 6;
/** 本版 2026-11-26：Found on 药丸左右内边距（药丸本身同归属行 PILL） */
export const FOUND_ON_PILL_PADDING = 14;
export const TEXT_SHADOW_COLOR = 'rgba(0,0,0,0.3)';
export const WORDMARK_SHADOW_COLOR = 'rgba(0,0,0,0.2)';
export const TEXT_SHADOW_RADIUS = 2;
export const WORDMARK_SHADOW_RADIUS = 4;
export const TEXT_SHADOW_OFFSET_Y = 1;
export const PILL = { height: 40, borderRadius: 10, horizontalPadding: 10, avatarSize: 24, gap: 6, rowGap: 10, blur: 14 } as const;
/** m3140：药丸底色按背景亮度切换 */
export const PILL_COLOR_ON_LIGHT = 'rgba(0,0,0,0.1)';
export const PILL_COLOR_ON_DARK = 'rgba(255,255,255,0.1)';
/** m3162 PILL_FALLBACK_AVATAR_COLOR：头像没加载出来时的底色 */
export const PILL_FALLBACK_AVATAR_COLOR = '#F0A0C9';
export const SEEDED_INITIAL_COUNT = 5;
export const SEEDED_MIN_ITERATIONS = 30;
export const SEEDED_MAX_STACK = 5;
/** m3140 SeededPreviewCardLayer：卡片阴影（导出坐标，dy 4、blur 8，按卡片高度缩放） */
export const SEEDED_SHADOW = { dy: 4, blur: 8, color: 'rgba(0,0,0,0.3)' } as const;
/** m3164：字重 / 字号 */
export const SHARE_CARD_FONTS = {
  foundOn: { weight: '400', size: FOUND_ON_FONT_SIZE },
  label: { weight: '500', size: 16 },
  username: { weight: '500', size: 15 },
} as const;
/** m3146：预览最多取 30 张 */
export const SHARE_PREVIEW_IMAGE_LIMIT = 30;

export type Rect = { x: number; y: number; width: number; height: number };
export type SeededLayout = { offsetX: number; offsetY: number; scale: number };

/** 原 Ts1 getAspectFillRect（cover） */
export function getAspectFillRect(imageWidth: number, imageHeight: number, rect: Rect): Rect {
  'worklet';
  const scale = Math.max(rect.width / imageWidth, rect.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

/** 原 Ts2 getAspectFitRect（contain） */
export function getAspectFitRect(imageWidth: number, imageHeight: number, rect: Rect): Rect {
  'worklet';
  const scale = Math.min(rect.width / imageWidth, rect.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

/** 原 Ts3 seededRandom */
export function seededRandom(seed: number): number {
  'worklet';
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

/** 原 Ts4 generateClusterShareLayouts */
export function generateClusterShareLayouts(count: number): SeededLayout[] {
  const layouts: SeededLayout[] = [];
  const minDistance = 350;
  for (let index = 0; index < count; index += 1) {
    let candidate: SeededLayout = { offsetX: 0, offsetY: 0, scale: 0.65 };
    let attempts = 0;
    do {
      const seed = index * 53 + attempts * 17 + 42;
      candidate = {
        offsetX: -180 + seededRandom(seed) * 360,
        offsetY: -300 + seededRandom(seed + 1) * 600,
        scale: 0.55 + seededRandom(seed + 3) * 0.25,
      };
      attempts += 1;
    } while (attempts < 50 && layouts.some((layout) => Math.hypot(candidate.offsetX - layout.offsetX, candidate.offsetY - layout.offsetY) < minDistance));
    layouts.push(candidate);
  }
  return layouts;
}

/** 原 Ts5 getClusterShareLoopFrame */
export function getClusterShareLoopFrame(frame: number, imageCount: number): number {
  'worklet';
  if (imageCount <= 1) return 0;
  return Math.floor(frame) % imageCount;
}

/** m3140：叠卡模板的槽位数 = max(图片数, SEEDED_MIN_ITERATIONS) */
export function getSeededSlotCount(imageCount: number): number {
  return Math.max(imageCount, SEEDED_MIN_ITERATIONS);
}

/** 原 Ts7 isSeededSlotVisible */
export function isSeededSlotVisible(frame: number, totalSlots: number, slot: number): boolean {
  'worklet';
  const loopFrame = Math.floor(frame) % totalSlots;
  const visibleCount = Math.min(SEEDED_INITIAL_COUNT + loopFrame, totalSlots);
  const startIndex = Math.max(0, visibleCount - SEEDED_MAX_STACK);
  return slot >= startIndex && slot < visibleCount;
}

/** 原 Ts8 getCenteredTemplateRects */
export function getCenteredTemplateRects(width: number, height: number) {
  const imageInset = 56;
  const imageSize = width - imageInset * 2;
  // 本版 2026-11-26：顶部 Found on 从 12 号文字改成药丸（高 PILL.height），药丸到方图间距 44（参考版文字基线到方图 56）
  const foundOnGap = 44;
  const contentHeight = PILL.height + foundOnGap + imageSize + 56 + PILL.height;
  const top = (height - contentHeight) / 2;
  return {
    foundOnY: top,
    image: { x: imageInset, y: top + PILL.height + foundOnGap, width: imageSize, height: imageSize },
    ownerY: top + PILL.height + foundOnGap + imageSize + 56,
  };
}

/**
 * m3140 SeededPreviewCardLayer：在导出画布（1080×1920）里，卡片框 = (1080−40, 1920−40) × layout.scale，
 * 图片 contain 进框，中心放在画布中心 + (offsetX, offsetY)，再按卡片尺寸 / 导出尺寸缩放。
 * 阴影 dy / blur 也乘纵向缩放。
 */
export function getSeededCardRect(layout: SeededLayout, imageWidth: number, imageHeight: number, size: { width: number; height: number }) {
  const scaleX = size.width / SHARE_CLUSTER_EXPORT_WIDTH;
  const scaleY = size.height / SHARE_CLUSTER_EXPORT_HEIGHT;
  const box = {
    x: 0,
    y: 0,
    width: (SHARE_CLUSTER_EXPORT_WIDTH - 40) * layout.scale,
    height: (SHARE_CLUSTER_EXPORT_HEIGHT - 40) * layout.scale,
  };
  const fit = getAspectFitRect(imageWidth, imageHeight, box);
  return {
    rect: {
      x: (SHARE_CLUSTER_EXPORT_WIDTH / 2 + layout.offsetX - fit.width / 2) * scaleX,
      y: (SHARE_CLUSTER_EXPORT_HEIGHT / 2 + layout.offsetY - fit.height / 2) * scaleY,
      width: fit.width * scaleX,
      height: fit.height * scaleY,
    },
    shadowDy: SEEDED_SHADOW.dy * scaleY,
    shadowBlur: SEEDED_SHADOW.blur * scaleY,
  };
}
