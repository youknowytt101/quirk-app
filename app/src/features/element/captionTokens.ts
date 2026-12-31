/**
 * 元素描述（AI 生成说明）的分段、切词与两行折叠推进（纯函数，便于 node 单测）。
 *
 * m2683 ElementDescription：
 * - parseCaptionSegments：/<n>(.*?)<\/n>/g 把 `<n>…</n>` 标出的词当标签段，其余是普通段（空段丢掉）；
 *   标签段只在里面的文字非空时才算，段带 start / end（在原文里的下标）
 *   【本版 2026-12-05】普通段里的 #话题（规则同服务端 content/posts.ts parseTopics：# 后到空白 / # / @ 为止，去掉末尾标点）
 *   也切成标签段，文字带 #（用户要求话题标签统一成这个样式）；参考版文案是 AI 生成的，没有 #话题
 * - createCaptionTokens：普通段按 /(\s+)/ 切开（空白也是一个 token），key `text-<start>-<end>`；
 *   标签段整段一个 token，key `tag-<start>-<end>`，text 是标签文字
 * m2684 useCollapsedCaptionTokens：
 * - 最多 2 行（maxLines 缺省 2），同一行判定容差 2（下一个 token 的 top ≤ 当前行 bottom + 2 算同一行）
 * - 阶段 measure-full：量全部 token；行数 ≤ 2 → done、不溢出；否则进 measure-collapsed，
 *   candidate = floor(n / 2)、fitting 0、overflowing n
 * - measure-collapsed：量前 candidate 个 token + 后缀；放得下 → fitting = candidate，否则 overflowing = candidate；
 *   overflowing − fitting ≤ 1 时 done，collapsedCount = 去掉末尾空白 token 后的 fitting；否则 candidate = floor((fitting + overflowing) / 2)
 * - 只有非空白的 token（以及后缀）参与测量
 */

export type CaptionSegment = { text: string; isTag: boolean; start: number; end: number };
export type CaptionToken = {
  key: string;
  text: string;
  isTag: boolean;
  /** 含换行的空白（本版）：强制换行；连续几个换行也只换一次行，不留空行（行距统一） */
  isBreak?: true;
};

/** m2684 模块常量 2 */
export const CAPTION_MAX_LINES = 2;
/** m2684：同一行判定容差 */
const ROW_TOLERANCE = 2;
/** m2684 MEASURE_SUFFIX_KEY */
export const MEASURE_SUFFIX_KEY = '__suffix__';

/** #话题（同服务端 parseTopics）：# 后 1–64 个不是空白 / # / @ 的字符 */
const TOPIC_RE = /#[^\s#@]{1,64}/gu;
/** 话题末尾的标点不算话题（同服务端） */
const TOPIC_TRAILING_PUNCT = /[.,!?;:。，！？；：、)）\]」』]+$/u;

/** 普通段里再切出 #话题 标签段（本版） */
function pushPlain(segments: CaptionSegment[], text: string, offset: number) {
  let last = 0;
  for (const m of text.matchAll(TOPIC_RE)) {
    const raw = m[0];
    const topic = raw.replace(TOPIC_TRAILING_PUNCT, '');
    if (topic.length < 2) continue;
    const at = m.index ?? 0;
    if (at > last) segments.push({ text: text.slice(last, at), isTag: false, start: offset + last, end: offset + at });
    segments.push({ text: topic, isTag: true, start: offset + at, end: offset + at + topic.length });
    last = at + topic.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), isTag: false, start: offset + last, end: offset + text.length });
}

/** m2683 parseCaptionSegments（本版：普通段里的 #话题 也是标签段） */
export function parseCaptionSegments(text: string): CaptionSegment[] {
  const segments: CaptionSegment[] = [];
  const re = /<n>(.*?)<\/n>/g;
  let last = 0;
  let match = re.exec(text);
  while (match != null) {
    if (match.index > last) pushPlain(segments, text.slice(last, match.index), last);
    if (match[1] != null && match[1].length > 0) {
      segments.push({ text: match[1], isTag: true, start: match.index, end: match.index + match[0].length });
    }
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) pushPlain(segments, text.slice(last), last);
  return segments.filter((s) => s.text.length > 0);
}

/**
 * 中日韩字符（含全角标点）：没有空格分词，按单字切开逐字换行。
 * 【本版 2026-11-26】参考版文案是 AI 生成的英文单段话；本版文案多是 X 帖子原文（中文、带换行），
 * 整句一个 token 时在一个 Text 里自己折行，行距和按 token 换行的 rowGap 对不上
 */
const CJK_CHAR =
  /[\u2E80-\u2FDF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u3130-\u318F\u3190-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;
const CJK_SPLIT =
  /([\u2E80-\u2FDF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u3130-\u318F\u3190-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF])/;

/**
 * m2683 createCaptionTokens：普通段按 /(\s+)/ 切开。本版补两条（参考版文案没有这两种情况）：
 * - 含换行的空白 → 换行 token（isBreak，渲染成占满一行的空 View 强制换行；空行不保留，2026-11-26 用户要每行间隔一致）
 * - 含中日韩字符的词 → 中日韩字符逐字成 token，其余连续字符保持一段
 */
export function createCaptionTokens(segments: CaptionSegment[]): CaptionToken[] {
  const tokens: CaptionToken[] = [];
  for (const segment of segments) {
    if (segment.isTag) {
      tokens.push({ key: `tag-${segment.start}-${segment.end}`, text: segment.text, isTag: true });
      continue;
    }
    let offset = segment.start;
    for (const part of segment.text.split(/(\s+)/)) {
      const start = offset;
      offset += part.length;
      if (part.length === 0) continue;
      if (part.includes('\n')) {
        tokens.push({ key: `text-${start}-${offset}`, text: part, isTag: false, isBreak: true });
        continue;
      }
      if (!CJK_CHAR.test(part)) {
        tokens.push({ key: `text-${start}-${offset}`, text: part, isTag: false });
        continue;
      }
      let at = start;
      for (const piece of part.split(CJK_SPLIT)) {
        if (piece.length === 0) continue;
        tokens.push({ key: `text-${at}-${at + piece.length}`, text: piece, isTag: false });
        at += piece.length;
      }
    }
  }
  return tokens;
}

/** m2683 / m2684 isWhitespaceToken */
export function isWhitespaceToken(token: CaptionToken | undefined): boolean {
  return token != null && !token.isTag && token.text.trim().length === 0;
}

/** m2684 trimTrailingWhitespaceCount：从 count 往前去掉末尾的空白 token */
export function trimTrailingWhitespaceCount(tokens: readonly CaptionToken[], count: number): number {
  let n = Math.max(0, count);
  while (n > 0 && isWhitespaceToken(tokens[n - 1])) n -= 1;
  return n;
}

/** m2684 getRowCount：按 top 排序，top ≤ 当前行 bottom + 2 归同一行（行 bottom 取最大），否则新起一行 */
export function getRowCount(frames: readonly { top: number; bottom: number }[]): number {
  if (frames.length === 0) return 0;
  const sorted = [...frames].sort((a, b) => a.top - b.top);
  let rows = 1;
  let bottom = sorted[0].bottom;
  for (let i = 1; i < sorted.length; i += 1) {
    const frame = sorted[i];
    if (frame.top <= bottom + ROW_TOLERANCE) {
      bottom = Math.max(bottom, frame.bottom);
    } else {
      rows += 1;
      bottom = frame.bottom;
    }
  }
  return rows;
}

export type CollapsePhase = 'measure-full' | 'measure-collapsed' | 'done';
export type CollapseState = {
  candidateCount: number;
  fittingCount: number;
  overflowingCount: number;
  collapsedCount: number | null;
  isOverflowing: boolean;
  phase: CollapsePhase;
};

/** m2684 初始状态（有可测 token 时从 measure-full 开始，否则直接 done） */
export function initialCollapseState(tokenCount: number, hasMeasurableTokens = true): CollapseState {
  return {
    candidateCount: tokenCount,
    fittingCount: 0,
    overflowingCount: tokenCount,
    collapsedCount: null,
    isOverflowing: false,
    phase: hasMeasurableTokens ? 'measure-full' : 'done',
  };
}

/** m2684 t14：一轮测量完成后按行数推进 */
export function advanceCollapseState(state: CollapseState, tokens: readonly CaptionToken[], rowCount: number, maxLines = CAPTION_MAX_LINES): CollapseState {
  const fits = rowCount <= maxLines;
  if (state.phase === 'measure-full') {
    if (fits) return { ...state, collapsedCount: null, isOverflowing: false, phase: 'done' };
    return {
      candidateCount: Math.floor(tokens.length / 2),
      fittingCount: 0,
      overflowingCount: tokens.length,
      collapsedCount: null,
      isOverflowing: true,
      phase: 'measure-collapsed',
    };
  }
  if (state.phase !== 'measure-collapsed') return state;
  const fitting = fits ? state.candidateCount : state.fittingCount;
  const overflowing = fits ? state.overflowingCount : state.candidateCount;
  if (overflowing - fitting <= 1) {
    return { ...state, collapsedCount: trimTrailingWhitespaceCount(tokens, Math.max(0, fitting)), phase: 'done' };
  }
  return { ...state, candidateCount: Math.floor((fitting + overflowing) / 2), fittingCount: fitting, overflowingCount: overflowing };
}

/** 本轮要测量的 token：measure-full 全部，measure-collapsed 前 candidate 个，done 不测 */
export function measurementTokensFor(state: CollapseState, tokens: readonly CaptionToken[]): readonly CaptionToken[] {
  if (state.phase === 'measure-full') return tokens;
  if (state.phase === 'measure-collapsed') return tokens.slice(0, state.candidateCount);
  return [];
}
