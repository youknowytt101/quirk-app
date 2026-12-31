/**
 * 底部动态栏常量和布局函数。
 * - 常量原样取自m1747（work/data/constants.json 的 "1747"）
 * - 布局函数对应m2206 dynamicBarLayout（getDefaultBarWidth 等）
 * - 页面通用常量取自m1748
 */
import { borderRadius, MOTION_DURATION, MOTION_SPRING, shadows } from '@quirk/tokens/tokens';

export const TAB_BAR_DEFAULT_WIDTH = 210;
export const TAB_BAR_DEFAULT_TAB_STACK_PADDING = 9;
export const TAB_BAR_DEFAULT_ICON_SIZE = 28;
export const TAB_BAR_HOME_HEIGHT = 62;
/**
 * 栏左右缩进（m1747 GLOBAL_SEARCH_HORIZONTAL_INSET 20）。本版 2026-11-29 起没有全局搜索态，
 * 默认态长胶囊和合集操作栏的最大宽度都按它缩进
 */
export const BAR_HORIZONTAL_INSET = 20;
export const TAB_BAR_TABLET_BREAKPOINT = 768;
export const TAB_BAR_ACTION_GAP = 10;
export const TAB_BAR_HEIGHT_DEFAULT = 62;
export const TAB_BAR_HEIGHT_TALL = 60;
export const TAB_BAR_CLUSTER_USER_WIDTH = 280;
export const TAB_BAR_ELEMENT_ACTION_BAR_WIDTH = 162;
export const TAB_BAR_ELEMENT_ACTION_BAR_BUTTON_SIZE = 60;
export const TAB_BAR_ELEMENT_SCROLL_TO_TOP_SIZE = 62;
export const TAB_BAR_CLUSTER_ORGANIZE_WIDTH = 250;
/** m1747 TAB_BAR_PROFILE_ELEMENTS_WIDTH（合集整理态的 inline 操作栏实测也是这个宽度） */
export const TAB_BAR_PROFILE_ELEMENTS_WIDTH = 210;
export const TAB_BAR_CLUSTER_ORGANIZE_COMPACT_WIDTH = 280;
export const TAB_BAR_CLUSTER_SEE_SIMILAR_WIDTH = 156;
export const TAB_BAR_CLUSTER_SEE_SIMILAR_HEIGHT = 54;
export const BAR_PILL_RADIUS = borderRadius.full;
export const BAR_SHADOW = shadows.floating;
/** 非搜索态之间栏尺寸 / 位移的弹簧（m2056 syncAnimatedState 用；m1747） */
export const TAB_BAR_SIZE_SPRING_CONFIG = MOTION_SPRING.settle;
/** 内容态切换：activeContentIndex withTiming 时长；内容层最小缩放 / accessory 最小缩放（m1747） */
export const BAR_CONTENT_SHOW_DURATION = MOTION_DURATION.base;
export const BAR_CONTENT_MIN_SCALE = 0.92;
export const BAR_ACCESSORY_MIN_SCALE = 0.9;
/** 栏收起时下移的距离（m2056 DynamicBarTsx1：translateY interpolate(visibility, [0,1], [10,0])） */
export const BAR_ENTER_TRANSLATE_Y = 10;
export const BAR_HIDE_DURATION = MOTION_DURATION.fast;
export const BAR_SHOW_DURATION = MOTION_DURATION.base;
export const BAR_BOTTOM_OFFSET = 16;
export const BAR_GRADIENT_HEIGHT = 150;

/** m1748（参考版还有 LARGE_TAB_BAR_HEIGHT = 50，只给商城 large 标签栏用，本版已不用，2026-11-18 删） */
/** 参考版 m1748 为 64；按用户要求全站改成 48（偏离参考版；11-29 先是 42，控件上下只剩 1dp 太贴边，同日加到 48 = 上下各 4dp） */
export const HEADER_CONTENT_HEIGHT = 48;
export const HEADER_HORIZONTAL_INSET = 16;
export const HEADER_CONTROL_SIZE = 40;
export const HEADER_ICON_SIZE = 24;
export const HEADER_CONTROL_HIT_SLOP = 4;
export const HEADER_CENTER_CLEARANCE = 72;
export const DEFAULT_NUM_COLUMNS = 2;
/** 参考版 m1748 为 12；按用户要求统一改成 8（偏离参考版；11-17 定 2，12-16 依次改 4、6、8） */
export const DEFAULT_GRID_GAP = 8;

/** m2206 isTabletBar */
export function isTabletBar(windowWidth: number) {
  return windowWidth >= TAB_BAR_TABLET_BREAKPOINT;
}

/** 默认态的格数：首页 / 搜索 / + / 消息 / 我的（本版 2026-11-29） */
export const TAB_BAR_DEFAULT_SLOT_COUNT = 5;

/**
 * 默认态栏宽（m2206 getDefaultBarWidth：手机 = 屏宽 - 2*20 - 10 - 62，右边留给放大镜圆钮；平板固定 TAB_BAR_DEFAULT_WIDTH）。
 * 本版 2026-11-29 放大镜并进胶囊：手机 = 屏宽 - 2*20；平板按参考版 4 格的每格宽度（(210 - 2*9) / 4 = 48）放 5 格
 */
export function getDefaultBarWidth(windowWidth: number) {
  if (isTabletBar(windowWidth)) {
    const slotWidth = (TAB_BAR_DEFAULT_WIDTH - 2 * TAB_BAR_DEFAULT_TAB_STACK_PADDING) / 4;
    return 2 * TAB_BAR_DEFAULT_TAB_STACK_PADDING + TAB_BAR_DEFAULT_SLOT_COUNT * slotWidth;
  }
  return Math.max(TAB_BAR_HOME_HEIGHT, windowWidth - 2 * BAR_HORIZONTAL_INSET);
}

/** 栏底部距离：BAR_BOTTOM_OFFSET + 底部安全区 */
export function getBarBottom(bottomInset: number) {
  return BAR_BOTTOM_OFFSET + bottomInset;
}

/** 列表底部要给栏留的空白（栏高 + 栏底距） */
export function getBarReservedSpace(bottomInset: number) {
  return TAB_BAR_HOME_HEIGHT + getBarBottom(bottomInset);
}

/**
 * m2063 BAR_CONTENT_INDEX：动态栏的内容态。内容层切换按这个序号插值
 * （useContentAnimationTs1 getContentTransitionProgress）。
 */
export const BAR_CONTENT_INDEX = {
  default: 0,
  message: 2,
  element: 3,
  cluster: 4,
  organize: 5,
  'profile-elements': 6,
  'scroll-to-top': 7,
  'cluster-see-similar': 8,
} as const;

export type BarContentKey = keyof typeof BAR_CONTENT_INDEX;

/* ---- m3522 searchFooterMetrics（本版 2026-11-29 搜索框挪到顶部，底部只给默认态底栏留位） ---- */

/** 搜索页内容底部留白：底栏占位 + 一个 spacing.md 的间隙（SEARCH_BAR_CONTENT_GAP） */
export const SEARCH_BAR_CONTENT_GAP = 16;

export function getSearchScreenBottomContentInset(safeAreaBottom: number) {
  return getBarReservedSpace(safeAreaBottom) + SEARCH_BAR_CONTENT_GAP;
}

/** 底栏、评论胶囊、AI 输入框的 GlassBackdrop blurReduction：比缺省糊一倍，背后的字糊不开会和上面的图标、文字叠在一起 */
export const BAR_BLUR_REDUCTION = 2;

/** #RRGGBB → rgba，渐变和半透明底色用。底栏这类毛玻璃上叠的底色是现成的 token：surfaceGlass / surfaceGlassCard */
export function glassFill(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
