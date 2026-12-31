/**
 * 一条帖子的 AI 面板（PostAiSheet）开没开、解析到哪了；帖子页和时间线「…」弹窗共用（2026-12-23 从 PostScreen 抽出来）。
 * open() 打开并自动解析；open(问题) 直接答，不占解析次数（游客先登录）。
 * 时间线上同一个弹窗换着帖子用：解析按帖子记，换了帖子不会跟着自动解析。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { requireSignIn } from '../../../navigation/requireSignIn';
import { usePostAnalysisState } from './PostAnalysis';
import { askAboutPost } from './PostAiSheet';

/** postKey：认是不是同一条帖子用。帖子页的 elementId 等详情到了会换成组里第一张，那里传路由上的 id，免得换了以后解析停掉 */
export function usePostAi(elementId: string, postKey: string = elementId) {
  const { i18n } = useTranslation();
  const lang = i18n.language.split('-')[0]!;
  const [visible, setVisible] = useState(false);
  /** 点「问 AI」/ AI 按钮打开过的那条才解析 */
  const [analyzeKey, setAnalyzeKey] = useState<string | null>(null);
  const analysis = usePostAnalysisState(elementId, lang, visible && elementId !== '' && analyzeKey === postKey);
  const open = (question?: string) => {
    if (question == null) {
      setAnalyzeKey(postKey);
      setVisible(true);
      return;
    }
    // 游客先点过「问 AI」再来提问：登录后不能顺带解析
    setAnalyzeKey(null);
    requireSignIn(() => {
      setVisible(true);
      askAboutPost(elementId, lang, question);
    });
  };
  return { visible, open, close: () => setVisible(false), lang, analysis };
}
