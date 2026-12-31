/**
 * 帖子页的 AI 解析（本版自有，2026-12-22 用户要求），画在右上角的 AI 面板里（PostAiSheet）。第一次打开面板就自动解析，边收边出字；
 * 状态由打开面板的那边拿着（usePostAi：帖子页、时间线「…」弹窗），面板收起再打开还在。
 * 智能联网（同日用户要求）：模型觉得要查才查，查的时候写「正在搜索网页」，正文里的 [n] 可点，答完列来源（同 AI 页）。
 * 解析完最下面那行小字右边有举报（小旗，2026-12-30 用户要求，同 AI 对话的回答）。
 * 按用量扣积分（同一条帖子再看不扣，2026-12-23）；积分用完打开积分用完的弹层（同 AI 对话），没登录给登录入口。规则在 server modules/assistant/postAnalysis.ts。
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { usePostAnalysis } from '@quirk/data/queries/usePostAnalysis';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { FlagIcon } from '../../../components/icons';
import { openSignIn } from '../../../navigation/requireSignIn';
import type { AssistantSource } from '@quirk/data/queries/assistantQueries';
import { AssistantMarkdown } from '../../assistant/AssistantMarkdown';
import { AssistantSources, openAssistantSource } from '../../assistant/AssistantSources';
import { AssistantWorking } from '../../assistant/AssistantWorking';
import { useRevealedText } from '../../assistant/useRevealedText';
import { openCreditsEmpty } from '../../credits/CreditsEmptySheet';
import { openReport } from '../../shared/ReportSheet';

/** 出字：收到第一段才挂上，挂上时还在收就慢慢放（useRevealedText）；字放完才出下面那行小字 */
function AnalysisText({ text, sources, live, onReport }: { text: string; sources: AssistantSource[]; live: boolean; onReport: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const revealed = useRevealedText(text, live, false);
  const typing = live || revealed.typing;
  return (
    <>
      <AssistantMarkdown text={revealed.text} live={typing} settled={revealed.settled} sources={sources} onOpenSource={openAssistantSource} />
      {typing ? null : (
        <>
          <AssistantSources message={{ content: text, sources }} />
          <View style={styles.footer}>
            <Text style={styles.footnote}>{t('postAnalysis.disclaimer')}</Text>
            <CustomPressable
              testID="post.analysis.report"
              accessibilityRole="button"
              accessibilityLabel={t('report.reportButton')}
              onPress={onReport}
              hitSlop={8}
            >
              <FlagIcon size={20} color={theme.colors.textTertiary} />
            </CustomPressable>
          </View>
        </>
      )}
    </>
  );
}

function Notice({ text, action, onPress, testID }: { text: string; action: string; onPress: () => void; testID: string }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Button testID={testID} size="small" fitContent text={action} onPress={onPress} />
    </View>
  );
}

/** 这条帖子的解析；active 第一次为真时开始。一页只用一次 */
export function usePostAnalysisState(elementId: string, lang: string, active: boolean) {
  const analysis = usePostAnalysis(elementId, lang, active);
  const { status, retry } = analysis;
  // 升级 / 到了新的一期，有积分了就接着解析
  const empty = useCreditStore((s) => s.account != null && s.account.balance <= 0);
  // 只在从没有变成有的那一刻重来：本地说有、服务端说没有时不会来回重试
  const wasEmpty = useRef(empty);
  useEffect(() => {
    const refilled = !empty && wasEmpty.current;
    wasEmpty.current = empty;
    if (refilled && status === 'limit') retry();
  }, [status, empty, retry]);
  return analysis;
}

export function PostAnalysis({ elementId, lang, analysis }: { elementId: string; lang: string; analysis: ReturnType<typeof usePostAnalysisState> }) {
  const { t } = useTranslation();
  const { status, text, sources, activity, retry } = analysis;
  const topTier = useCreditStore((s) => s.account?.tier === 'MAX');
  // 还没开始（从菜单直接提问进来的面板）：不占地方
  if (status === 'idle') return null;
  if (status === 'signedOut')
    return <Notice testID="post.analysis.signIn" text={t('postAnalysis.signInHint')} action={t('auth.signIn')} onPress={() => openSignIn()} />;
  // 和 AI 对话用完时同一个弹层
  if (status === 'limit') {
    const action = t(topTier ? 'credits.buyPack' : 'credits.upgradePlan');
    return <Notice testID="post.analysis.upgrade" text={t('credits.emptyTitle')} action={action} onPress={openCreditsEmpty} />;
  }
  if (status === 'failed') return <Notice testID="post.analysis.retry" text={t('postAnalysis.failed')} action={t('common.retry')} onPress={retry} />;
  return (
    <View style={styles.root} testID="post.analysis">
      {text ? (
        <AnalysisText text={text} sources={sources} live={status === 'loading'} onReport={() => openReport({ kind: 'analysis', id: elementId, lang }, true)} />
      ) : status === 'loading' ? (
        <AssistantWorking label={activity ? t(activity === 'read' ? 'assistant.readingPage' : 'assistant.searchingWeb') : undefined} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.md, minHeight: 88, padding: theme.spacing.md },
  footer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  footnote: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flex: 1 },
  notice: { alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.xl },
  noticeText: { ...theme.typography.subtext1, color: theme.colors.textSecondary, textAlign: 'center' },
}));
