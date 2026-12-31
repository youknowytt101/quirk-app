/**
 * 【本版新增，2026-12-17】AI 回答的轻量 Markdown 显示（不引第三方库，热更新能带）。解析在 markdownBlocks.ts。
 * 2026-12-21 重排：正文用 typography.reading、段距加大；加表格（列太多时横滑）、分隔线、链接（系统浏览器打开）、嵌套列表、代码块的语言名和复制。
 * 联网回答的引用标记 [n]：显示成小号码块，点了打开对应来源；号码对不上的按原文显示（正文里可能本来就有 arr[0] 这类写法）。图片按原文显示。
 * 文字可以长按选中复制（selectable）。
 *
 * 出字中（live）：末尾的半截语法按已闭合的显示，最后几个字由淡到实（settled = 末尾已经变实的字数，见 reveal.ts）。
 * 每个块单独 memo，出字时只重画最后一块。
 */
import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import i18n from '@quirk/i18n';
import { typography } from '@quirk/tokens/tokens';
import type { AssistantSource } from '@quirk/data/queries/assistantQueries';
import { CustomPressable } from '../../components/CustomPressable';
import { CheckIcon, CopyIcon } from '../../components/icons';
import { useToastStore } from '../../state/toastStore';
import { closeOpenMarks, columnWidths, inlineTokens, parseBlocks, type Block } from './markdownBlocks';
import { FADE_CHARS } from './reveal';

const COPIED_MS = 1500;
const NBSP = String.fromCharCode(160);
/** 淡入时几个字一组（少拆几段文字） */
const FADE_GROUP = 2;
const TABLE_CELL_PADDING = 24;
const TABLE_COLUMN_MIN = 72;
const TABLE_COLUMN_MAX = 220;

type Citations = { sources: AssistantSource[]; onOpen: (source: AssistantSource) => void } | null;
/** 末尾淡入：color 是这段文字的颜色（#RRGGBB），settled 见文件头 */
type Fade = { color: string; settled: number } | null;

export function openWebUrl(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  Linking.openURL(url).catch(() => useToastStore.getState().showError({ text: i18n.t('errors.unableToOpenLink') }));
}

/** 最后 FADE_CHARS 个字按离末尾的远近给透明度 */
function fadeTail(text: string, key: string, fade: NonNullable<Fade>): ReactNode[] {
  const chars = Array.from(text);
  const start = Math.max(0, chars.length - (FADE_CHARS - fade.settled));
  const out: ReactNode[] = [chars.slice(0, start).join('')];
  for (let i = start; i < chars.length; i += FADE_GROUP) {
    const fromEnd = chars.length - Math.min(chars.length, i + FADE_GROUP);
    const alpha = Math.min(1, (fromEnd + fade.settled + 1) / (FADE_CHARS + 1));
    const hex = Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0');
    out.push(
      <Text key={`${key}-f${i}`} style={{ color: `${fade.color}${hex}` }}>
        {chars.slice(i, i + FADE_GROUP).join('')}
      </Text>,
    );
  }
  return out;
}

/** 行内：粗体、斜体、代码、链接、引用标记 */
function inline(text: string, keyPrefix: string, cite: Citations, fade: Fade = null): ReactNode[] {
  const tokens = inlineTokens(text);
  return tokens.map((token, i) => {
    const key = `${keyPrefix}-${i}`;
    const tail = i === tokens.length - 1 ? fade : null;
    switch (token.kind) {
      case 'cite': {
        if (!cite) return token.text;
        const source = cite.sources.find((s) => s.n === token.n);
        return source ? (
          <Text key={key} accessibilityRole="link" accessibilityLabel={source.title} onPress={() => cite.onOpen(source)} style={styles.citation}>
            {`${NBSP}${source.n}${NBSP}`}
          </Text>
        ) : (
          token.text
        );
      }
      case 'link':
        return (
          <Text key={key} accessibilityRole="link" onPress={() => openWebUrl(token.url)} style={styles.link}>
            {token.text}
          </Text>
        );
      case 'bold':
        return (
          <Text key={key} style={styles.bold}>
            {inline(token.text, key, cite, tail)}
          </Text>
        );
      case 'italic':
        return (
          <Text key={key} style={styles.italic}>
            {inline(token.text, key, cite, tail)}
          </Text>
        );
      case 'code':
        return (
          <Text key={key} style={styles.inlineCode}>
            {token.text}
          </Text>
        );
      default:
        return tail && tail.settled < FADE_CHARS ? <Text key={key}>{fadeTail(token.text, key, tail)}</Text> : token.text;
    }
  });
}

function CodeBlock({ lang, text }: { lang: string; text: string }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const onCopy = () => {
    void Clipboard.setStringAsync(text).then(() => {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    });
  };
  return (
    <View style={styles.codeBlock}>
      <View style={styles.codeHeader}>
        <Text style={styles.codeLang}>{lang}</Text>
        <CustomPressable accessibilityRole="button" accessibilityLabel={t(copied ? 'assistant.copied' : 'assistant.copy')} onPress={onCopy} hitSlop={8}>
          {copied ? <CheckIcon size={16} color={theme.colors.textPrimary} /> : <CopyIcon size={16} color={theme.colors.textTertiary} />}
        </CustomPressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.codeContent}>
        <Text selectable style={styles.code}>
          {text}
        </Text>
      </ScrollView>
    </View>
  );
}

function Table({ block, cite }: { block: Extract<Block, { kind: 'table' }>; cite: Citations }) {
  const widths = columnWidths(block.rows, typography.body.fontSize, TABLE_CELL_PADDING, TABLE_COLUMN_MIN, TABLE_COLUMN_MAX);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tableScroll}>
      <View style={styles.table}>
        {block.rows.map((row, r) => (
          <View key={r} style={styles.tableRow}>
            {row.map((cell, c) => (
              // 列宽按内容估；表格比屏幕窄时各列按比例撑满
              <View key={c} style={[styles.tableCell, { width: widths[c], flexGrow: widths[c] }]}>
                <Text selectable style={[styles.tableText, r === 0 && styles.tableHead, { textAlign: block.align[c] }]}>
                  {inline(cell, `t${r}-${c}`, cite)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

type BlockProps = { block: Block; first: boolean; cite: Citations; settled: number };

const BlockView = memo(
  function BlockView({ block, first, cite, settled }: BlockProps) {
    const { theme } = useUnistyles();
    const fadeIn = (color: string): Fade => (settled < FADE_CHARS && /^#[0-9a-f]{6}$/i.test(color) ? { color, settled } : null);
    switch (block.kind) {
      case 'code':
        return <CodeBlock lang={block.lang} text={block.text} />;
      case 'table':
        return <Table block={block} cite={cite} />;
      case 'rule':
        return <View style={styles.rule} />;
      case 'heading':
        return (
          <Text
            selectable
            accessibilityRole="header"
            style={[styles.text, block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3, !first && styles.headingGap]}
          >
            {inline(block.text, 'h', cite, fadeIn(theme.colors.textPrimary))}
          </Text>
        );
      case 'list':
        return (
          <View style={styles.list}>
            {block.items.map((item, i) => (
              <View key={i} style={[styles.listItem, { paddingLeft: item.level * theme.spacing.lg }]}>
                <Text style={[styles.text, styles.bulletMark]}>{item.marker}</Text>
                <Text selectable style={[styles.text, styles.listText]}>
                  {inline(item.text, `l${i}`, cite, i === block.items.length - 1 ? fadeIn(theme.colors.textPrimary) : null)}
                </Text>
              </View>
            ))}
          </View>
        );
      case 'quote':
        return (
          <View style={styles.quote}>
            <Text selectable style={[styles.text, styles.quoteText]}>
              {inline(block.text, 'q', cite, fadeIn(theme.colors.textSecondary))}
            </Text>
          </View>
        );
      default:
        return (
          <Text selectable style={styles.text}>
            {inline(block.text, 'p', cite, fadeIn(theme.colors.textPrimary))}
          </Text>
        );
    }
  },
  (a, b) =>
    a.first === b.first &&
    a.settled === b.settled &&
    a.cite?.sources === b.cite?.sources &&
    a.cite?.onOpen === b.cite?.onOpen &&
    JSON.stringify(a.block) === JSON.stringify(b.block),
);

/** 出字中最后一块的文字：没闭合的符号补上 */
function closeLast(block: Block): Block {
  if (block.kind === 'paragraph' || block.kind === 'heading' || block.kind === 'quote') return { ...block, text: closeOpenMarks(block.text) };
  if (block.kind === 'list')
    return { ...block, items: block.items.map((item, i) => (i === block.items.length - 1 ? { ...item, text: closeOpenMarks(item.text) } : item)) };
  return block;
}

export const AssistantMarkdown = memo(function AssistantMarkdown({
  text,
  live = false,
  settled = FADE_CHARS,
  sources,
  onOpenSource,
}: {
  text: string;
  /** 还在出字 */
  live?: boolean;
  settled?: number;
  sources?: AssistantSource[];
  onOpenSource?: (source: AssistantSource) => void;
}) {
  const cite: Citations = sources && sources.length > 0 && onOpenSource ? { sources, onOpen: onOpenSource } : null;
  const blocks = parseBlocks(text, live);
  return (
    <View style={styles.root}>
      {blocks.map((block, i) => {
        const last = i === blocks.length - 1;
        return <BlockView key={i} block={live && last ? closeLast(block) : block} first={i === 0} cite={cite} settled={last ? settled : FADE_CHARS} />;
      })}
    </View>
  );
});

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.md },
  text: { ...theme.typography.reading, color: theme.colors.textPrimary },
  bold: { ...theme.typography.bold },
  italic: { fontStyle: 'italic' },
  link: { textDecorationLine: 'underline' },
  inlineCode: {
    fontFamily: theme.typography.code.fontFamily,
    fontSize: theme.typography.body.fontSize,
    backgroundColor: theme.colors.surfaceCard,
    color: theme.colors.textPrimary,
  },
  citation: {
    ...theme.typography.medium,
    fontSize: theme.typography.subtext2.fontSize,
    color: theme.colors.textSecondary,
    backgroundColor: theme.colors.surfaceCard,
  },
  h1: { ...theme.typography.title4 },
  h2: { ...theme.typography.headline1 },
  h3: { ...theme.typography.headline2 },
  headingGap: { marginTop: theme.spacing.xs },
  list: { gap: theme.spacing.xs },
  listItem: { flexDirection: 'row', gap: theme.spacing.xs },
  bulletMark: { minWidth: 18, color: theme.colors.textSecondary },
  listText: { flex: 1 },
  quote: { borderLeftWidth: 3, borderLeftColor: theme.colors.border, paddingLeft: theme.spacing.sm },
  quoteText: { color: theme.colors.textSecondary },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border, marginVertical: theme.spacing.xxs },
  tableScroll: { flexGrow: 1 },
  table: { flexGrow: 1 },
  tableRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  tableCell: { flexShrink: 0, paddingVertical: theme.spacing.xs, paddingRight: theme.spacing.sm },
  tableText: { ...theme.typography.body, color: theme.colors.textPrimary },
  tableHead: { color: theme.colors.textSecondary, ...theme.typography.medium },
  codeBlock: { borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard, paddingVertical: theme.spacing.sm, gap: theme.spacing.xs },
  codeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.md },
  codeLang: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  codeContent: { paddingHorizontal: theme.spacing.md },
  code: { ...theme.typography.code, color: theme.colors.textPrimary },
}));
