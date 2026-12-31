/**
 * 【本版新增，2026-12-21】AI 回答匀速出字：接口的文字一阵一阵到，直接显示会一段一段蹦。这里把已经收到的字按平稳的速度放出来，
 * 最前面 FADE_CHARS 个字由淡到实（AssistantMarkdown 的 fade）。单测 scripts/test/assistantMarkdown.test.mjs。
 *
 * head 是「出字头」：前 head 个字已经露出来；它会走到全文后面 FADE_CHARS 个字的位置，好让最后几个字也变实。
 * 速度跟着积压走（约 LAG_MS 放完），平滑变化；回答结束后加快放完。
 */
export const FADE_CHARS = 8;
/** 正常 / 回答已结束时，积压多久放完 */
const LAG_MS = 500;
const DONE_LAG_MS = 250;
/** 每秒最少放几个字 */
const MIN_SPEED = 40;
/** 速度每次向目标靠多少 */
const EASE = 0.2;
/** 一次最多按多久算（App 切后台回来不一口气跳太多） */
const MAX_STEP_MS = 100;

export type Reveal = { head: number; speed: number };

/** 往前走 dt 毫秒；total 是已收到的字数，live = 回答还在收 */
export function stepReveal(r: Reveal, total: number, dt: number, live: boolean): Reveal {
  const backlog = Math.max(0, total - r.head);
  const target = Math.max(MIN_SPEED, (backlog * 1000) / (live ? LAG_MS : DONE_LAG_MS));
  const speed = r.speed + (target - r.speed) * EASE;
  return { head: Math.min(total + FADE_CHARS, r.head + (Math.max(MIN_SPEED, speed) * Math.min(dt, MAX_STEP_MS)) / 1000), speed };
}

export const revealDone = (r: Reveal, total: number) => r.head >= total + FADE_CHARS;

/** 露出来的那一段；不从一个 emoji 中间切开 */
export function revealedText(text: string, head: number): string {
  let end = Math.min(text.length, Math.floor(head));
  const code = text.charCodeAt(end - 1);
  if (end > 0 && end < text.length && code >= 0xd800 && code <= 0xdbff) end -= 1;
  return text.slice(0, end);
}
