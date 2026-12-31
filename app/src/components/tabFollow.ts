/**
 * 顶部标签行跟着页面横滑的位置计算（ScrollableTopTabBar，2026-12-22 用户要求照 X 重做）。纯函数，UI 线程调用。
 * 选中的标签尽量在行正中；靠两头的标签不为居中留空白，行停在边上。两页之间按横滑进度直线走，全程同步、没有延迟。
 */

export type TabRow = {
  /** 各标签文字宽 */
  textWidths: readonly number[];
  /** 标签左右内距（一侧） */
  tabPad: number;
  rowWidth: number;
};

/** 标签行的总宽 */
function contentWidth(row: TabRow): number {
  'worklet';
  let width = 0;
  for (const w of row.textWidths) width += w + row.tabPad * 2;
  return width;
}

/** 停在第 page 页时的滚动偏移 */
function restOffset(row: TabRow, page: number): number {
  'worklet';
  let left = 0;
  for (let i = 0; i < page; i += 1) left += row.textWidths[i]! + row.tabPad * 2;
  const tab = row.textWidths[page]! + row.tabPad * 2;
  const max = Math.max(0, contentWidth(row) - row.rowWidth);
  return Math.min(Math.max(left + tab / 2 - row.rowWidth / 2, 0), max);
}

/** 横滑到 page（可以是小数）时的滚动偏移 */
export function tabRowOffset(row: TabRow, page: number): number {
  'worklet';
  const last = row.textWidths.length - 1;
  if (last < 0) return 0;
  const p = Math.min(Math.max(page, 0), last);
  const from = Math.floor(p);
  const to = Math.min(from + 1, last);
  const a = restOffset(row, from);
  return a + (restOffset(row, to) - a) * (p - from);
}

/**
 * 手指把标签行拖开以后页面又横滑：拖开的那段距离（gap）随这次横滑补回来，不会一下子跳过去。
 * 返回还剩几成：start 是接管时的页，滑到下一个整页时为 0；没滑成又退回来就回到拖开的位置。
 */
export function gapLeft(start: number, page: number): number {
  'worklet';
  if (page === start) return 1;
  const end = page > start ? Math.floor(start) + 1 : Math.ceil(start) - 1;
  return Math.max(0, 1 - (page - start) / (end - start));
}
