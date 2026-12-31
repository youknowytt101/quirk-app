/** 本版时间线正文（无对应参考版模块）：纯文字帖的正文和图文帖的文案共用（2026-12-21），超过 lines 行原地展开；网址、#话题、@用户名高亮可点（noteLinks）。测量层不占高度，展开由 FlashList 重新排后面的帖子。 */
import { useLayoutState } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { typography } from '@quirk/tokens/tokens';
import { clipNote, noteText, parseNote, type NoteLink, type NoteMention } from '../shared/timeline/noteLinks';
import { narrowNote, noteCharacters, noteProbe, type NoteRange } from './notePreview';

type Props = {
  id: string;
  body: string;
  /** 正文里 @ 到的本站用户；卡片数据晚到时后补，只影响高亮、不影响排版 */
  mentions?: readonly NoteMention[];
  onOpenLink: (link: NoteLink) => void;
  /** 收起时最多几行 */
  lines: number;
  expandedNotes: Set<string>;
  /**
   * 按在「显示更多」或正文里的链接上，把动作交给卡片：安卓由卡片的手势库 Pressable 在点按时执行。
   * 正文里不挂 RN 自带的 Text onPress：它和外层手势库各认各的，连续快滑时会误触发、点完「显示更多」后下一次点按会丢
   * （2026-12-21 模拟器实测）。网页版不受影响，仍由文字自己处理
   */
  onTouchAction: (action: () => void) => void;
  /**
   * 按在还没展开的长文上（2026-12-22 用户要求：第一次点原地展开，全文都露出来以后再点进帖子页）：把「展开」交给卡片，
   * 两端都由卡片在点按时执行。短的、已经展开的不调，按卡片其余地方处理（进帖子页）。展开后不再收起，没有「收起」按钮
   */
  onTouchBody: (action: () => void) => void;
};

export function TimelineNote(props: Props) {
  const { width, fontScale } = useWindowDimensions();
  const { t } = useTranslation();
  const more = '…' + t('home.showMore');
  return <MeasuredNote key={`${width}:${fontScale}:${more}:${props.lines}:${props.body}`} {...props} more={more} />;
}

const LINE_HEIGHT = typography.body.lineHeight;
const WEB = Platform.OS === 'web';

function MeasuredNote({ id, body: source, mentions, lines, expandedNotes, onTouchAction, onTouchBody, onOpenLink, more }: Props & { more: string }) {
  const { t } = useTranslation();
  const segments = useMemo(() => parseNote(source, mentions), [source, mentions]);
  // 显示的文字（网址截短过），测量和截断都按它
  const body = noteText(segments);
  const [expanded, setExpanded] = useLayoutState(() => expandedNotes.has(id));
  // undefined 正在测全文，null 不超过 lines 行。只给长帖做后续测量。
  const [range, setRange] = useState<(NoteRange & { chars: string[] }) | null>();
  const ready = range != null && range.low === range.high;
  const prefix = range ? range.chars.slice(0, noteProbe(range)).join('').trimEnd() : '';
  const measure = (fits: boolean) => {
    if (range === undefined) {
      if (fits) return setRange(null);
      const chars = noteCharacters(body);
      setRange({ chars, low: 0, high: chars.length - 1 });
    } else if (range && !ready) setRange({ chars: range.chars, ...narrowNote(range, fits) });
  };
  const clipped = ready && !expanded;
  const expand = () => {
    expandedNotes.add(id);
    setExpanded(true);
  };
  const markBody = () => {
    if (clipped) onTouchBody(expand);
  };
  /** 行内能点的文字：安卓把动作交给卡片，网页版自己处理 */
  const touchable = (action: () => void) => ({
    ...({ onTouchStart: () => onTouchAction(action) } as object),
    ...(WEB
      ? {
          suppressHighlighting: true,
          onMouseDown: () => onTouchAction(action),
          onPress: (e: GestureResponderEvent) => {
            e.stopPropagation();
            action();
          },
        }
      : // 行内文字要「可按」安卓才按它分派触摸；返回 false 不接管，点按仍归外层手势库
        { onStartShouldSetResponder: () => false }),
  });
  const shown = clipped ? clipNote(segments, prefix.length) : segments;
  return (
    <View style={styles.wrapper} onTouchStart={markBody} {...(WEB ? ({ onMouseDown: markBody } as object) : null)}>
      {range !== null && !ready ? (
        <Text
          key={range ? noteProbe(range) : 'full'}
          accessible={false}
          aria-hidden
          pointerEvents="none"
          style={[styles.text, styles.measure]}
          onTextLayout={WEB ? undefined : (event) => measure(event.nativeEvent.lines.length <= lines)}
          // react-native-web 没有 onTextLayout，行高由下方样式固定。
          onLayout={WEB ? (event) => measure(event.nativeEvent.layout.height <= LINE_HEIGHT * lines) : undefined}
        >
          {range ? prefix + more : body}
        </Text>
      ) : null}
      <Text
        style={styles.text}
        numberOfLines={expanded ? undefined : lines}
        testID="timeline.note"
        // 读屏点不到行内的「显示更多」，给成正文上的操作
        {...(clipped && !WEB ? { accessibilityActions: [{ name: 'expand', label: t('home.showMore') }], onAccessibilityAction: expand } : null)}
      >
        {shown.map(({ text, link }, i) =>
          link ? (
            <Text key={i} testID="timeline.note.link" accessibilityRole="link" {...touchable(() => onOpenLink(link))} style={styles.link}>
              {text}
            </Text>
          ) : (
            text
          ),
        )}
        {clipped ? (
          <Text testID="timeline.note.more" accessibilityRole="button" {...touchable(expand)} style={styles.link}>
            {more}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  wrapper: { marginTop: theme.spacing.xxxs },
  text: { ...theme.typography.body, color: theme.colors.textPrimary },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  // 只换颜色不加粗：测量层是同一段普通文字，加粗会让换行对不上
  link: { color: theme.colors.textLink },
}));
