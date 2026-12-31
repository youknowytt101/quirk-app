/**
 * 时间线正文里能点的部分（本版新增，参考版没有对应模块；2026-12-21）：网址、#话题、@用户名。
 * - 网址只认 http(s):// 开头的 ASCII 字符（中文常紧跟在网址后面不留空格），显示时去掉协议和 www.、过长截短（照 X），点开用完整地址
 * - #话题 的切法同服务端 content/posts.ts parseTopics：末尾标点不算
 * - @用户名 只认服务端解析出来的 mentions（同互动面板 PostText）：外部平台导入的 @ 和本站用户名不是一回事，当普通文字
 */
import { trimUrl } from '../../../components/linkElementRules';

export type NoteMention = { userId: string; username: string | null };
export type NoteLink = { kind: 'url'; url: string } | { kind: 'topic'; topic: string } | { kind: 'mention'; userId: string };
export type NoteSegment = { text: string; link?: NoteLink };

/** 网址最多显示这么多字 */
const URL_DISPLAY_MAX = 30;
const TOKEN = /https?:\/\/[!#-&(-;=?-~]+|#[^\s#@]{1,64}|@[A-Za-z0-9._]{1,30}/giu;
const TRAILING_PUNCTUATION = /[.,!?;:。，！？；：、)）\]」』]+$/u;

function displayUrl(url: string): string {
  const chars = Array.from(url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''));
  return chars.length > URL_DISPLAY_MAX ? chars.slice(0, URL_DISPLAY_MAX).join('') + '…' : chars.join('');
}

export function parseNote(body: string, mentions: readonly NoteMention[] = []): NoteSegment[] {
  const userIds = new Map(mentions.flatMap((m) => (m.username ? [[m.username.toLowerCase(), m.userId] as const] : [])));
  const segments: NoteSegment[] = [];
  let at = 0;
  const push = (start: number, raw: string, text: string, link: NoteLink) => {
    if (start > at) segments.push({ text: body.slice(at, start) });
    segments.push({ text, link });
    at = start + raw.length;
  };
  for (const match of body.matchAll(TOKEN)) {
    const token = match[0];
    const start = match.index;
    if (token.startsWith('#')) {
      const tag = token.replace(TRAILING_PUNCTUATION, '');
      if (tag.length > 1) push(start, tag, tag, { kind: 'topic', topic: tag });
    } else if (token.startsWith('@')) {
      const name = token.replace(/\.+$/, '');
      const userId = userIds.get(name.slice(1).toLowerCase());
      // 前面紧挨着字母数字的是邮箱，不是 @ 人
      if (userId != null && !/[A-Za-z0-9._]/.test(body[start - 1] ?? '')) push(start, name, name, { kind: 'mention', userId });
    } else {
      const url = trimUrl(token);
      if (/^https?:\/\/[^/]/i.test(url)) push(start, url, displayUrl(url), { kind: 'url', url });
    }
  }
  if (at < body.length) segments.push({ text: body.slice(at) });
  return segments;
}

export const noteText = (segments: readonly NoteSegment[]) => segments.map((s) => s.text).join('');

/** 只留显示文字的前 length 个（UTF-16 长度），从中间截断的链接仍能点 */
export function clipNote(segments: readonly NoteSegment[], length: number): NoteSegment[] {
  const out: NoteSegment[] = [];
  let left = length;
  for (const segment of segments) {
    if (left <= 0) break;
    out.push(segment.text.length <= left ? segment : { ...segment, text: segment.text.slice(0, left) });
    left -= segment.text.length;
  }
  return out;
}
