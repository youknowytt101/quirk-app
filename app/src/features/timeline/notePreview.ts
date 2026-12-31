/** 本版时间线纯文字帖（无对应参考版模块）：九行包含行尾的「…显示更多」。 */
export const NOTE_LINES = 9;
/** 图文帖的文案少几行，让图露出来。 */
export const CAPTION_LINES = 6;

/** 搜索区间以字素为单位，避免把表情拆开。旧运行时至少保留完整码点。 */
export function noteCharacters(text: string): string[] {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (item) => item.segment);
  }
  return Array.from(text);
}

export type NoteRange = { low: number; high: number };

/** 每轮实测正文和后缀排在一起的行数，最后保留能放下的最长前缀。 */
export function noteProbe({ low, high }: NoteRange) {
  return Math.ceil((low + high) / 2);
}

export function narrowNote(range: NoteRange, fits: boolean): NoteRange {
  const at = noteProbe(range);
  return fits ? { low: at, high: range.high } : { low: range.low, high: at - 1 };
}
