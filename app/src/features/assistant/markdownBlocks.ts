/**
 * 【本版新增，2026-12-21】AI 回答的 Markdown 解析（纯函数，显示在 AssistantMarkdown.tsx；单测 scripts/test/assistantMarkdown.test.mjs）：
 * 段落、标题、可嵌套的有序 / 无序列表、引用、代码块（带语言名）、表格、分隔线；行内 粗体 / 斜体 / 代码 / 链接 / 网址 / 引用标记 [n]。
 *
 * live = 回答还在出字：末尾常是半截语法，按「马上会补全」处理，不让符号先闪出来再变样式：
 * - 最后一行只有 `-`、`1.`、`##`、``` 这类还看不出是什么的，先不显示；表格只到了表头也按表格画
 * - 没闭合的粗体 / 代码 / 链接先当闭合的显示（closeOpenMarks）
 */
export type ListItem = { level: number; marker: string; text: string };
export type TableAlign = 'left' | 'center' | 'right';
export type Block =
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; items: ListItem[] }
  | { kind: 'quote'; text: string }
  | { kind: 'table'; align: TableAlign[]; rows: string[][] }
  | { kind: 'rule' }
  | { kind: 'paragraph'; text: string };

const FENCE = /^\s*(`{3,})\s*([^\s`]*)[^`]*$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** 出字中最后一行还看不出是什么的半截符号 */
const UNDECIDED_LINE = /^\s*(?:[-*_+>`]{1,3}|#{1,6}|\d{1,2}[.)]?)\s*$/;
/** 列表最多缩进几层（手机屏幕窄） */
const MAX_LEVEL = 3;

/** 拆一行表格；\| 是格子里的竖线（不用后行断言：旧 Safari 不认，整个文件会加载失败） */
export function splitRow(line: string): string[] {
  const cells = [''];
  const row = line.trim();
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '\\' && row[i + 1] === '|') {
      cells[cells.length - 1] += '|';
      i++;
    } else if (row[i] === '|') cells.push('');
    else cells[cells.length - 1] += row[i];
  }
  if (row.startsWith('|')) cells.shift();
  if (cells.length > 1 && row.endsWith('|') && !row.endsWith('\\|')) cells.pop();
  return cells.map((c) => c.trim());
}

const alignOf = (cell: string): TableAlign => (/^:.*:$/.test(cell) ? 'center' : /:$/.test(cell) ? 'right' : 'left');

export function parseBlocks(source: string, live = false): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  if (live && UNDECIDED_LINE.test(lines[lines.length - 1]!)) lines.pop();
  const blocks: Block[] = [];
  let para: string[] = [];
  /** 当前列表各层的缩进和下一个编号 */
  let levels: { indent: number; next: number | null }[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'paragraph', text: para.join('\n') });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE.exec(line);
    if (fence) {
      flushPara();
      const code: string[] = [];
      i++;
      // 结束行的反引号不能比开头少（四个反引号里面可以再放三个的代码块）
      const closes = (l: string) => /^\s*`{3,}\s*$/.test(l) && l.trim().length >= fence[1]!.length;
      while (i < lines.length && !closes(lines[i]!)) code.push(lines[i++]!);
      blocks.push({ kind: 'code', lang: fence[2]!, text: code.join('\n') });
      continue;
    }

    const next = lines[i + 1];
    const headerOnly = live && /^\s*\|/.test(line) && (next === undefined || (i + 2 === lines.length && /^[\s|:-]*$/.test(next)));
    if (para.length === 0 && line.includes('|') && ((next !== undefined && next.includes('-') && TABLE_SEPARATOR.test(next)) || headerOnly)) {
      const header = splitRow(line);
      const align = next !== undefined ? splitRow(next).map(alignOf) : [];
      const rows = [header];
      i++;
      while (i + 1 < lines.length && lines[i + 1]!.includes('|')) {
        const cells = splitRow(lines[++i]!);
        rows.push(header.map((_, c) => cells[c] ?? ''));
      }
      blocks.push({ kind: 'table', align: header.map((_, c) => align[c] ?? 'left'), rows });
      continue;
    }

    if (RULE.test(line)) {
      flushPara();
      blocks.push({ kind: 'rule' });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flushPara();
      blocks.push({ kind: 'heading', level: Math.min(heading[1]!.length, 3), text: heading[2]! });
      continue;
    }

    const bullet = BULLET.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      flushPara();
      const indent = bullet[1]!.replaceAll('\t', '    ').length;
      let list = blocks[blocks.length - 1];
      if (list?.kind !== 'list') {
        list = { kind: 'list', items: [] };
        blocks.push(list);
        levels = [];
      }
      // 比上一层多缩进两格以上算下一层；退回来时去掉更深的层
      while (levels.length > 1 && indent < levels[levels.length - 1]!.indent) levels.pop();
      if (levels.length === 0 || indent >= levels[levels.length - 1]!.indent + 2) levels.push({ indent, next: null });
      const level = levels[levels.length - 1]!;
      const ordered = /\d/.test(bullet[2]!);
      // 有序列表从原文第一个数接着数（模型常常每项都写 1.）
      const number = ordered ? (level.next ?? Number.parseInt(bullet[2]!, 10)) : null;
      level.next = number == null ? null : number + 1;
      list.items.push({ level: Math.min(levels.length - 1, MAX_LEVEL), marker: number == null ? '•' : `${number}.`, text: bullet[3]! });
      continue;
    }
    // 列表项下面缩进的续行：并进上一项，不打断列表
    if (para.length === 0 && last?.kind === 'list' && /^\s{2,}\S/.test(line)) {
      last.items[last.items.length - 1]!.text += `\n${line.trim()}`;
      continue;
    }
    if (/^\s*>/.test(line)) {
      flushPara();
      const text = line.replace(/^\s*>\s?/, '');
      const quote = blocks[blocks.length - 1];
      if (quote?.kind === 'quote') quote.text += `\n${text}`;
      else blocks.push({ kind: 'quote', text });
      continue;
    }
    if (!line.trim()) {
      flushPara();
      continue;
    }
    para.push(line);
  }
  flushPara();
  return blocks;
}

export type InlineToken =
  { kind: 'text' | 'bold' | 'italic' | 'code'; text: string } | { kind: 'link'; text: string; url: string } | { kind: 'cite'; n: number; text: string };

const INLINE =
  /`([^`]+)`|\[([^\]\n]+)\]\(\s*([^)\s]+)[^)\n]*\)|\[(\d{1,3})\]|\*\*(?=\S)([\s\S]+?)\*\*|\*(?=[^\s*])([^*\n]+)\*|(https?:\/\/[^\s<>"'`*，。；、！？）】」』]+)/g;

/** 去掉网址后面紧跟的标点；括号成对的（维基百科条目常见）留着 */
function trimUrl(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url[url.length - 1]!;
    const unpaired = last === ')' && url.split(')').length > url.split('(').length;
    if (!unpaired && !/[.,;:!?\]]/.test(last)) return url;
    url = url.slice(0, -1);
  }
}

/** 一段文字拆成行内片段（粗体里面还可以有别的，由显示那边再拆一次） */
export function inlineTokens(text: string): InlineToken[] {
  const out: InlineToken[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    let end = m.index + m[0].length;
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    if (m[1] != null) out.push({ kind: 'code', text: m[1] });
    else if (m[2] != null) out.push(/^https?:\/\//i.test(m[3]!) ? { kind: 'link', text: m[2], url: m[3]! } : { kind: 'text', text: m[2] });
    else if (m[4] != null) out.push({ kind: 'cite', n: Number(m[4]), text: m[0] });
    else if (m[5] != null) out.push({ kind: 'bold', text: m[5] });
    else if (m[6] != null) out.push({ kind: 'italic', text: m[6] });
    else {
      // 网址后面紧跟的标点不算网址
      const url = trimUrl(m[7]!);
      end = m.index + url.length;
      out.push({ kind: 'link', text: url, url });
    }
    last = end;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

/** 出字中最后一段：没闭合的符号先补上或藏起来 */
export function closeOpenMarks(text: string): string {
  let s = text
    .replace(/\[\d{0,3}$/, '')
    .replace(/\[([^\]\n]+)\]\([^)\n]*$/, '$1')
    .replace(/\[([^\]\n]+)$/, '$1');
  if ((s.match(/`/g)?.length ?? 0) % 2 === 1) return s.endsWith('`') ? s.slice(0, -1) : `${s}\``;
  if ((s.match(/\*\*/g)?.length ?? 0) % 2 === 1) {
    if (s.endsWith('**')) s = s.slice(0, -2);
    else s += s.endsWith('*') ? '*' : '**';
  } else if (/(^|[^*])\*$/.test(s)) s = s.slice(0, -1);
  else if (/(^|[\s(（])\*[^\s*][^*\n]*$/.test(s)) s += '*';
  return s;
}

/** 一格文字大约多宽（中日韩字算 1，其余算 0.55，单位是字号） */
const textUnits = (text: string) => Array.from(text.replace(/\*\*|`|\[\d{1,3}\]/g, '')).reduce((sum, c) => sum + (c.codePointAt(0)! >= 0x2e80 ? 1 : 0.55), 0);

/** 表格各列宽度：按最长的一格估，限在 min ~ max 之间（超过的换行） */
export function columnWidths(rows: string[][], fontSize: number, padding: number, min: number, max: number): number[] {
  return (rows[0] ?? []).map((_, c) => {
    const widest = Math.max(...rows.map((r) => textUnits(r[c] ?? '')));
    return Math.round(Math.min(max, Math.max(min, widest * fontSize + padding)));
  });
}
