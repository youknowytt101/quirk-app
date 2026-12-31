/**
 * 元素举报面板（m2166 ReportSheet，确认步用 m2168 SheetConfirmation，成功步用 m2169 SheetSuccess）。
 * 步骤：reasons → (caption 原因先填说明 →) confirm → 提交 → success；关闭面板时回到 reasons、清空说明。
 * 样式（m2166 StyleSheet）：
 * - reasonsContainer / captionContainer：padding md、paddingTop 0
 * - title：largePlus primary 居中、marginBottom md；list paddingLeft 4
 * - reasonRow：横排、两端对齐、paddingVertical xs；reasonContent flex 1、gap 2；右侧 ChevronRight 14
 * - reasonTitle：typography.body primary；reasonDescription：caption tertiary
 * - input：typography.subtext1、底 elevated、圆角 md、paddingHorizontal lg、paddingVertical md、minHeight 132
 * - buttons：横排 gap xs、marginTop md、各 flex 1；左 Cancel outline，右 Report primary（说明为空时禁用）
 * - nudity 确认说明末尾「adjust your Settings」可点，跳 Content filtering
 * SheetConfirmation：居中、padding md、paddingTop 0；标题 largePlus marginBottom xxs；说明 regular lh18 tertiary；
 *   按钮行 gap xs、marginTop lg；Cancel secondary large，Report primary large（提交中 loading）
 * SheetSuccess：padding md；40 圆 primary 底 + Check 20；标题 / 说明同上；Done primary large 整宽，marginTop xl
 *
 * 2026-12-20 也用来举报玩家游戏 / 工具（target.kind = 'game'，docs/GAME_PUBLISHING.md 8.4）：同一套步骤和样式，
 * 理由换成游戏那一套（文案 report.game.*），「其他」要先写说明（同元素的「说明不准确」），露骨的确认步不带「调整设置」链接（游戏不允许露骨内容）。
 *
 * 2026-12-30 起也用来举报 AI 的回答（answer，AI 页和帖子页面板里的）和帖子页的 AI 解析（analysis）：理由是 report.ai.*，
 * 五种理由共用一句确认说明。从回答下面的小旗打开（openReport），游客也能举报；盖在 AI 面板上面，面板不收。
 *
 * 步骤本身是 ReportSteps：这里放进底部面板；时间线「…」弹窗（2026-12-23）直接画在毛玻璃弹窗里，给了 onExit 就在左上角画返回键、不再要取消按钮。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { useGlassSheetMorph } from '../../components/GlassSheet';
import { GlassSheetPage } from '../../components/GlassSheetPage';
import { SheetFrame } from '../../components/SheetMenu';
import { ChevronRightIcon } from '../../components/icons/AppIcons';
import { CheckIcon } from '../../components/icons/SvgIcons';
import { repositories } from '@quirk/data';
import { ANSWER_REPORT_REASONS, reportAssistantAnswer, reportPostAnalysis, type AnswerReportReason } from '@quirk/data/queries/assistantQueries';
import { GAME_REPORT_REASONS, reportGame, type GameReportReason } from '@quirk/data/queries/gamesQueries';
import { AppTextInput } from '../../components/AppTextInput';
import { createStore } from '@quirk/core/createStore';
import { navigationRef } from '../../navigation/navigationRef';
import { ensureSignedIn } from '../../navigation/requireSignIn';
import { useToastStore } from '../../state/toastStore';

export type ReportReason = 'caption' | 'offensive' | 'spam' | 'violence' | 'nudity';
type Step = 'reasons' | 'caption' | 'confirm' | 'success';
const REASONS: ReportReason[] = ['caption', 'offensive', 'spam', 'violence', 'nudity'];

/** answer 的 id 是消息 id；analysis 的 id 是元素 id，lang 是看的那份解析的语言 */
export type ReportTarget = { kind: 'element' | 'game' | 'answer'; id: string } | { kind: 'analysis'; id: string; lang: string };

const AI = {
  prefix: 'report.ai',
  reasons: ANSWER_REPORT_REASONS as readonly string[],
  commentReason: 'other',
  /** 各理由共用一句确认说明 */
  sharedConfirm: true,
};

type TargetConfig = {
  prefix: string;
  reasons: readonly string[];
  commentReason: string;
  sharedConfirm?: boolean;
  submit: (target: ReportTarget, reason: string, comment?: string) => Promise<unknown>;
};

/** 每种举报对象：理由、文案前缀、哪个理由要先写说明、怎么提交 */
const TARGETS: Record<ReportTarget['kind'], TargetConfig> = {
  element: {
    prefix: 'report',
    reasons: REASONS as readonly string[],
    commentReason: 'caption',
    submit: ({ id }, reason, comment) => repositories.element.report(id, reason as ReportReason, comment),
  },
  game: {
    prefix: 'report.game',
    reasons: GAME_REPORT_REASONS as readonly string[],
    commentReason: 'other',
    submit: ({ id }, reason, comment) => reportGame(id, reason as GameReportReason, comment),
  },
  answer: { ...AI, submit: ({ id }, reason, comment) => reportAssistantAnswer(id, reason as AnswerReportReason, comment) },
  analysis: {
    ...AI,
    submit: async (target, reason, comment) => {
      if (target.kind === 'analysis') await reportPostAnalysis(target.id, target.lang, reason as AnswerReportReason, comment);
    },
  },
};

type StepsProps = {
  target: ReportTarget;
  onClose: () => void;
  onOpenContentFiltering?: () => void;
  /** 第一步的返回键做什么（时间线「…」弹窗里回菜单）；不给第一步就没有返回键 */
  onExit?: () => void;
};

export function ReportSheet({
  visible,
  target,
  onClose,
  onOpenContentFiltering,
  overlay,
}: {
  visible: boolean;
  /** 盖在另一个面板上面时给，面板不收 */
  overlay?: boolean;
  target: ReportTarget;
  onClose: () => void;
  onOpenContentFiltering?: () => void;
}) {
  // 参考版 onDismiss 后重置：换 key 从第一步重来
  const [round, setRound] = useState(0);
  const close = () => {
    onClose();
    setRound((n) => n + 1);
  };
  return (
    <SheetFrame visible={visible} onClose={close} overlay={overlay}>
      <ReportSteps key={round} target={target} onClose={close} onOpenContentFiltering={onOpenContentFiltering} />
    </SheetFrame>
  );
}

const useReportHost = createStore<{ target: ReportTarget; visible: boolean; overlay: boolean }>(() => ({
  target: { kind: 'element', id: '' },
  visible: false,
  overlay: false,
}));

/** 单独弹出举报；overlay = 下面还开着别的面板（帖子页的 AI 面板），盖在它上面 */
export const openReport = (target: ReportTarget, overlay = false) => useReportHost.setState({ target, visible: true, overlay });

/** 单独弹出来的举报：AI 回答下面的小旗；游客点菜单里的举报，登录回来时原来的菜单已经收了，也在这里接着做。挂在 App 根部 */
export function ReportSheetHost() {
  const target = useReportHost((s) => s.target);
  const visible = useReportHost((s) => s.visible);
  const overlay = useReportHost((s) => s.overlay);
  return (
    <ReportSheet
      visible={visible}
      overlay={overlay}
      target={target}
      onClose={() => useReportHost.setState({ visible: false })}
      onOpenContentFiltering={() => (navigationRef.navigate as (route: string) => void)('ContentFiltering')}
    />
  );
}

/** 菜单里的「举报」那一页（SheetMenuItem.page）：在同一个弹层里换成举报步骤 */
export const reportPage = (target: ReportTarget, onOpenContentFiltering?: () => void) => ({
  allow: () => ensureSignedIn(() => openReport(target)),
  render: (back: () => void, close: () => void) => (
    <ReportSteps
      target={target}
      onExit={back}
      onClose={close}
      onOpenContentFiltering={() => {
        close();
        onOpenContentFiltering?.();
      }}
    />
  ),
});

export function ReportSteps({ target, onClose: close, onOpenContentFiltering, onExit }: StepsProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const cfg = TARGETS[target.kind];
  const p = cfg.prefix;
  const [step, setStepNow] = useState<Step>('reasons');
  // 毛玻璃弹窗里换步骤时高度平滑过渡；底部面板里就是直接换
  const morph = useGlassSheetMorph();
  const setStep = (next: Step) => morph(() => setStepNow(next));
  const [reason, setReason] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!reason) return;
    setSubmitting(true);
    try {
      await cfg.submit(target, reason, reason === cfg.commentReason ? caption.trim() : undefined);
      // 成功后一直算提交中：毛玻璃弹窗里换页要晚一两帧，这时不能再点一次
      setStep('success');
    } catch {
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
      setSubmitting(false);
    }
  };

  const confirmText = (r: string | null) => {
    if (r == null) return { title: t('report.confirm.default.title'), description: t('report.confirm.default.description') };
    if (cfg.sharedConfirm) return { title: t(`${p}.confirm.title`), description: t(`${p}.confirm.description`) };
    if (r === 'nudity' && target.kind === 'element') return { title: t('report.confirm.nudity.title'), description: null };
    return { title: t(`${p}.confirm.${r}.title`), description: t(`${p}.confirm.${r}.description`) };
  };
  const nudityLink = reason === 'nudity' && target.kind === 'element' && onOpenContentFiltering != null;

  const stepBack = () => setStepNow(step === 'confirm' && reason === cfg.commentReason ? 'caption' : 'reasons');

  let body;
  if (step === 'reasons') {
    body = (
      <View>
        {cfg.reasons.map((r) => (
          <CustomPressable
            key={r}
            style={styles.reasonRow}
            accessibilityRole="button"
            accessibilityLabel={t(`${p}.reasons.${r}.title`)}
            onPress={() => {
              setReason(r);
              setStep(r === cfg.commentReason ? 'caption' : 'confirm');
            }}
          >
            <View style={styles.reasonContent}>
              <Text style={styles.reasonTitle}>{t(`${p}.reasons.${r}.title`)}</Text>
              <Text style={styles.reasonDescription}>{t(`${p}.reasons.${r}.description`)}</Text>
            </View>
            <ChevronRightIcon size={16} color={theme.colors.textTertiary} />
          </CustomPressable>
        ))}
      </View>
    );
  } else if (step === 'caption') {
    body = (
      <View>
        <AppTextInput
          style={styles.input}
          placeholder={t(`${p}.captionPlaceholder`)}
          placeholderTextColor={theme.colors.textTertiary}
          cursorColor={theme.colors.textPrimary}
          selectionColor={theme.colors.textPrimary}
          value={caption}
          onChangeText={setCaption}
          multiline
          textAlignVertical="top"
          autoFocus
        />
        <View style={styles.buttons}>
          <Button
            variant="primary"
            size="regular"
            style={styles.button}
            text={t('report.reportButton')}
            disabled={caption.trim().length === 0}
            onPress={() => setStep('confirm')}
          />
        </View>
      </View>
    );
  } else if (step === 'confirm') {
    const c = confirmText(reason);
    body = (
      <View style={styles.centered}>
        <Text style={styles.confirmTitle}>{c.title}</Text>
        {nudityLink ? (
          <Text style={styles.description}>
            {t('report.confirm.nudity.descriptionPrefix')}{' '}
            <Text
              style={styles.link}
              onPress={() => {
                close();
                onOpenContentFiltering?.();
              }}
            >
              {t('report.confirm.nudity.descriptionLink')}
            </Text>
          </Text>
        ) : (
          <Text style={styles.description}>{c.description}</Text>
        )}
        <View style={styles.confirmButtons}>
          <Button
            variant="primary"
            size="large"
            style={styles.button}
            text={t('report.reportButton')}
            disabled={submitting}
            loading={submitting}
            onPress={submit}
          />
        </View>
      </View>
    );
  } else {
    body = (
      <View style={styles.success}>
        <View style={styles.successIcon}>
          <CheckIcon size={20} color={theme.colors.onAction} />
        </View>
        <Text style={styles.confirmTitle}>{t('report.success.title')}</Text>
        <Text style={styles.description}>{t('report.success.description')}</Text>
        <Button variant="primary" size="large" fullWidth text={t('common.done')} style={styles.doneButton} onPress={close} />
      </View>
    );
  }

  // 提交中不退：回来的是成功页
  const back = step === 'reasons' ? onExit : submitting ? () => {} : stepBack;
  const title = step === 'reasons' ? t(`${p}.title`) : step === 'caption' ? t(`${p}.captionTitle`) : undefined;
  return (
    <GlassSheetPage key={step} title={title} onBack={step === 'success' ? undefined : back} testID="post.menu.reportPage">
      {body}
    </GlassSheetPage>
  );
}

const styles = StyleSheet.create((theme) => ({
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.xs,
  },
  reasonContent: { flex: 1, gap: theme.spacing.xxxs },
  reasonTitle: { ...theme.typography.body, color: theme.colors.textPrimary },
  reasonDescription: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  input: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surfaceControl,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    minHeight: 132,
  },
  buttons: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: theme.spacing.md },
  button: { flex: 1 },
  centered: { alignItems: 'center' },
  confirmTitle: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: theme.spacing.xxs,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    textAlign: 'center',
  },
  link: { color: theme.colors.textPrimary },
  confirmButtons: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: theme.spacing.lg, width: '100%' },
  success: { alignItems: 'center' },
  successIcon: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.xl,
  },
  doneButton: { marginTop: theme.spacing.xl },
}));
