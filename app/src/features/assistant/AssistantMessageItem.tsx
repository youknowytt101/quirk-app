/**
 * 【本版新增，2026-12-17】AI 页的一条消息（排版参考同类产品的 AI 对话）：
 * - 我的：靠右的圆角气泡（elevated 底），长按复制；附图（识图 / 改图的原图）在气泡上面一排靠右的小方图，点开看大图
 * - 助手：整宽正文（AssistantMarkdown）。还没出字时一行等待状态（AssistantWorking：绕圈的三点标记 + 「思考中 18秒」，
 *   有思考过程时可以点开看，2026-12-21 起默认收起）；出字后思考过程收在正文上面的「已深度思考」里；
 *   匀速出字（useRevealedText，2026-12-21），出字过程中正文后面跟一个小标记，放完了才出来源和下面的操作；停止 / 失败在下面一行说明，失败带「重试」；
 *   答完下面一排操作（2026-12-18 用户要求）：复制（点了短暂变对勾）/ 赞 / 踩（再点取消，存服务端）/
 *   举报（小旗，2026-12-30 用户要求，图片回答也有）/ 重新回答（只在最新一条回答下面）
 * - 生图 / 改图的回答（kind image）：生成中是一块方形占位（等待标记 +「正在生成图片…」），出图后按原比例显示、点开看大图，
 *   下面 保存到相册 / 编辑这张图 两个按钮
 * - 联网回答（2026-12-21）：搜 / 读网页时显示「正在搜索网页…」；正文里的引用号和答完后横滑的来源卡（AssistantSources）点了用系统浏览器打开
 * - AI 做的操作（2026-12-17，docs/ASSISTANT_PLAN.md 第 9 节）：正文下面一张张操作卡片（AssistantActionCard）
 */
import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppImage } from '../../components/AppImage';
import { CustomPressable } from '../../components/CustomPressable';
import { BrushIcon, CheckIcon, ChevronDownIcon, CopyIcon, DownloadIcon, FlagIcon, RotateCcwIcon, ThumbsDownIcon, ThumbsUpIcon } from '../../components/icons';
import type { AssistantImage, AssistantMessage } from '@quirk/data/queries/assistantQueries';
import { rateAssistantAnswer } from '@quirk/data/state/assistantStore';
import { useToastStore } from '../../state/toastStore';
import { saveToCameraRoll } from '../../utils/saveToCameraRoll';
import { openReport } from '../shared/ReportSheet';
import { AssistantActionCard } from './AssistantActionCard';
import { AssistantMarkdown } from './AssistantMarkdown';
import { AssistantSources, openAssistantSource, shownSources } from './AssistantSources';
import { AssistantWorking, ReasoningText, WorkingGlyph } from './AssistantWorking';
import { ExpandDown } from './ExpandDown';
import { useRevealedText } from './useRevealedText';

/** 用户附图的小方图边长 */
const THUMB_SIZE = 96;
/** 生成的图最宽多少（再窄按列表宽） */
const GENERATED_MAX_WIDTH = 300;
/** 生成的图高度限在宽的 0.5 ~ 1.6 倍之间（极端比例不撑满一屏） */
const clampRatio = (img: AssistantImage) => Math.min(1.6, Math.max(0.5, img.height / Math.max(1, img.width)));

/** 错误代码 → 文案 key */
export function assistantErrorKey(code: string | null | undefined): string {
  switch (code) {
    case 'NETWORK':
      return 'assistant.errorNetwork';
    case 'UPSTREAM_AUTH':
      return 'assistant.errorUpstreamAuth';
    case 'UPSTREAM_RATE_LIMIT':
      return 'assistant.errorUpstreamBusy';
    case 'UPSTREAM_TIMEOUT':
      return 'assistant.errorTimeout';
    case 'UPLOAD_FAILED':
      return 'assistant.errorUpload';
    default:
      return 'assistant.errorUpstream';
  }
}

const copy = (text: string, done: string) => {
  void Clipboard.setStringAsync(text).then(() => useToastStore.getState().showInfo({ text: done }));
};

/** 回答下面操作按钮的图标尺寸；复制后对勾停多久 */
const ACTION_ICON = 20;
const COPIED_MS = 1500;

export const AssistantMessageItem = memo(function AssistantMessageItem({
  message,
  onRetry,
  onOpenImage,
  onEditImage,
  isLatest = false,
}: {
  message: AssistantMessage;
  /** 是不是列表里最新的一条（只有最新的回答下面有「重新回答」） */
  isLatest?: boolean;
  onRetry: (id: string) => void;
  onOpenImage: (uri: string) => void;
  /** 「编辑这张图」：沿用这条消息的图进改图模式 */
  onEditImage: (message: AssistantMessage) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();

  if (message.role === 'user') {
    return (
      <View style={styles.userColumn}>
        {message.images.length > 0 ? (
          <View style={styles.userImages}>
            {message.images.map((img, i) => (
              <CustomPressable
                key={`${img.uri}-${i}`}
                accessibilityRole="imagebutton"
                accessibilityLabel={t('assistant.viewImage')}
                onPress={() => onOpenImage(img.uri)}
              >
                <AppImage source={{ uri: img.uri }} style={styles.thumb} contentFit="cover" />
              </CustomPressable>
            ))}
          </View>
        ) : null}
        {message.content ? <UserBubble text={message.content} /> : null}
      </View>
    );
  }

  const streaming = message.status === 'streaming';
  if (message.kind === 'image') {
    const img = message.images[0];
    return (
      <View style={styles.answer}>
        {img ? (
          <CustomPressable accessibilityRole="imagebutton" accessibilityLabel={t('assistant.viewImage')} onPress={() => onOpenImage(img.uri)}>
            <AppImage source={{ uri: img.uri }} style={[styles.generated, { aspectRatio: 1 / clampRatio(img) }]} contentFit="cover" />
          </CustomPressable>
        ) : streaming ? (
          <View style={[styles.generated, styles.generating]}>
            <AssistantWorking label={t('assistant.generatingImage')} />
          </View>
        ) : null}
        <AnswerStatus message={message} onRetry={onRetry} />
        {img && !streaming ? (
          <View style={styles.actions}>
            <CustomPressable
              accessibilityRole="button"
              accessibilityLabel={t('element.saveToCameraRoll')}
              onPress={() => void saveToCameraRoll({ uri: img.uri }, t).catch(() => undefined)}
              hitSlop={8}
            >
              <DownloadIcon size={20} color={theme.colors.textTertiary} />
            </CustomPressable>
            <CustomPressable accessibilityRole="button" accessibilityLabel={t('assistant.editThisImage')} onPress={() => onEditImage(message)} hitSlop={8}>
              <BrushIcon size={20} color={theme.colors.textTertiary} />
            </CustomPressable>
            <ReportButton message={message} />
          </View>
        ) : null}
      </View>
    );
  }

  return <TextAnswer message={message} isLatest={isLatest} onRetry={onRetry} />;
});

/** 助手的文字回答（见文件头） */
function TextAnswer({ message, isLatest, onRetry }: { message: AssistantMessage; isLatest: boolean; onRetry: (id: string) => void }) {
  const { t } = useTranslation();
  const live = message.status === 'streaming';
  const { text, settled, typing } = useRevealedText(message.content, live, message.status === 'stopped' || message.status === 'failed');
  /** 收完了但字还没放完也算在出字 */
  const streaming = live || typing;
  // 等待状态：还没出字（已经出了操作卡片、又没有思考过程的不显示），或正在搜 / 读网页
  const waiting = live && (message.activity != null || (!message.content && (message.reasoning !== '' || message.actions.length === 0)));
  return (
    <View style={styles.answer}>
      {message.reasoning && (message.content || !streaming) ? <Reasoning text={message.reasoning} /> : null}
      {text ? <AssistantMarkdown text={text} live={streaming} settled={settled} sources={message.sources} onOpenSource={openAssistantSource} /> : null}
      {waiting ? (
        <AssistantWorking
          label={message.activity ? t(message.activity === 'read' ? 'assistant.readingPage' : 'assistant.searchingWeb') : undefined}
          detail={message.content ? undefined : message.reasoning}
        />
      ) : streaming && message.content ? (
        <View style={styles.trailingGlyph}>
          <WorkingGlyph />
        </View>
      ) : null}
      {message.actions.map((a) => (
        <AssistantActionCard key={a.id} messageId={message.id} action={a} />
      ))}
      {!streaming && message.content ? <AssistantSources message={message} /> : null}
      <AnswerStatus message={message} onRetry={onRetry} />
      {!streaming && message.content ? <AnswerActions message={message} isLatest={isLatest} onRetry={onRetry} /> : null}
    </View>
  );
}

/** 举报这条回答；还没拿到服务端 id 的（本地乐观消息）没有 */
function ReportButton({ message }: { message: AssistantMessage }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  if (message.seq == null) return null;
  return (
    <CustomPressable
      testID="assistant.report"
      accessibilityRole="button"
      accessibilityLabel={t('report.reportButton')}
      onPress={() => openReport({ kind: 'answer', id: message.id }, true)}
      hitSlop={8}
    >
      <FlagIcon size={ACTION_ICON} color={theme.colors.textTertiary} />
    </CustomPressable>
  );
}

/** 答完下面一排：复制 / 赞 / 踩 / 举报 / 重新回答（见文件头） */
function AnswerActions({ message, isLatest, onRetry }: { message: AssistantMessage; isLatest: boolean; onRetry: (id: string) => void }) {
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
    // 复制带引用号的回答时把来源网址一起带上，不然 [1] 看不出指什么
    const { cited, list } = shownSources(message);
    const text = cited ? `${message.content}\n\n${list.map((s) => `[${s.n}] ${s.url}`).join('\n')}` : message.content;
    void Clipboard.setStringAsync(text).then(() => {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    });
  };
  // 还没拿到服务端 id 的（本地乐观消息）不能评
  const canRate = message.seq != null;
  const rate = (rating: 1 | -1) => {
    const wasSame = message.rating === rating;
    rateAssistantAnswer(message.id, rating)
      .then(() => {
        if (!wasSame) useToastStore.getState().showInfo({ text: t('assistant.feedbackThanks') });
      })
      .catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }));
  };
  const idle = theme.colors.textTertiary;
  const on = theme.colors.textPrimary;
  return (
    <View style={styles.actions}>
      <CustomPressable accessibilityRole="button" accessibilityLabel={copied ? t('assistant.copied') : t('assistant.copy')} onPress={onCopy} hitSlop={8}>
        {copied ? <CheckIcon size={ACTION_ICON} color={on} /> : <CopyIcon size={ACTION_ICON} color={idle} />}
      </CustomPressable>
      {canRate ? (
        <>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('assistant.goodAnswer')}
            accessibilityState={{ selected: message.rating === 1 }}
            onPress={() => rate(1)}
            hitSlop={8}
          >
            <ThumbsUpIcon size={ACTION_ICON} color={message.rating === 1 ? on : idle} fill={message.rating === 1 ? on : 'none'} />
          </CustomPressable>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('assistant.badAnswer')}
            accessibilityState={{ selected: message.rating === -1 }}
            onPress={() => rate(-1)}
            hitSlop={8}
          >
            <ThumbsDownIcon size={ACTION_ICON} color={message.rating === -1 ? on : idle} fill={message.rating === -1 ? on : 'none'} />
          </CustomPressable>
        </>
      ) : null}
      <ReportButton message={message} />
      {/* 只在正常答完、没做操作的最新回答下面：失败 / 停止的有「重试」；做过操作的重答会把操作再起草一遍 */}
      {isLatest && message.status === 'done' && message.actions.length === 0 ? (
        <CustomPressable accessibilityRole="button" accessibilityLabel={t('assistant.regenerate')} onPress={() => onRetry(message.id)} hitSlop={8}>
          <RotateCcwIcon size={ACTION_ICON} color={idle} />
        </CustomPressable>
      ) : null}
    </View>
  );
}

/** 我的文字气泡：长按复制 */
function UserBubble({ text }: { text: string }) {
  // 底色内联：CustomPressable 是动画组件，运行中换主题时样式表里的颜色不会跟着变
  const { theme } = useUnistyles();
  const { t } = useTranslation();
  return (
    <View style={styles.userRow}>
      <CustomPressable
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityHint={t('assistant.copy')}
        onLongPress={() => copy(text, t('assistant.copied'))}
        style={[styles.userBubble, { backgroundColor: theme.colors.surfaceCard }]}
      >
        <Text style={styles.userText}>{text}</Text>
      </CustomPressable>
    </View>
  );
}

/** 停止 / 失败的说明行（失败带重试） */
function AnswerStatus({ message, onRetry }: { message: AssistantMessage; onRetry: (id: string) => void }) {
  const { t } = useTranslation();
  if (message.status === 'stopped') return <Text style={styles.note}>{t('assistant.stopped')}</Text>;
  if (message.status !== 'failed') return null;
  return (
    <View style={styles.failedRow}>
      <Text style={[styles.note, styles.failedText]}>{t(assistantErrorKey(message.errorCode))}</Text>
      <CustomPressable accessibilityRole="button" onPress={() => onRetry(message.id)} hitSlop={8}>
        <Text style={styles.retry}>{t('assistant.retry')}</Text>
      </CustomPressable>
    </View>
  );
}

/** 出字后的思考过程：默认收起，点标题切换；往下展开（ExpandDown） */
function Reasoning({ text }: { text: string }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.reasoning}>
      <CustomPressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.reasoningHeader}>
        <Text style={styles.reasoningTitle}>{t('assistant.reasoningDone')}</Text>
        <View style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}>
          <ChevronDownIcon size={16} color={theme.colors.textSecondary} />
        </View>
      </CustomPressable>
      <ExpandDown open={open}>
        <ReasoningText text={text} />
      </ExpandDown>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  userColumn: { gap: theme.spacing.xs },
  userImages: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: theme.spacing.xs, paddingLeft: 56 },
  thumb: { width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard },
  generated: { width: '100%', maxWidth: GENERATED_MAX_WIDTH, borderRadius: theme.borderRadius.lg, backgroundColor: theme.colors.surfaceCard },
  generating: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingLeft: 56 },
  userBubble: {
    maxWidth: '100%',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.xl,
  },
  userText: { ...theme.typography.body, color: theme.colors.textPrimary },
  answer: { gap: theme.spacing.xs },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  failedRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  failedText: { color: theme.colors.danger },
  retry: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg, paddingTop: theme.spacing.xs },
  reasoning: { gap: theme.spacing.xxs },
  reasoningHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs, alignSelf: 'flex-start' },
  reasoningTitle: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  trailingGlyph: { paddingVertical: theme.spacing.xs },
}));
