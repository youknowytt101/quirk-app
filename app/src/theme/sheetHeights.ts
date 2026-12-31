/**
 * 弹层高度只有三种（2026-12-23 用户要求统一，DESIGN.md 3.6）：
 * - 跟内容：菜单、单选、小面板（SheetFrame 缺省），最高到 SHEET_HALF，再多就在里面滚
 * - SHEET_HALF：列表、评论这类长内容，打开都停在同一个高度，能往上拉到全屏
 * - SHEET_FULL：要整屏的（频道管理、分享预览图），只露状态栏
 */
export const SHEET_HALF = 0.7;
export const SHEET_HALF_DETENTS = [SHEET_HALF, 1];
export const SHEET_FULL_DETENTS = [1];
