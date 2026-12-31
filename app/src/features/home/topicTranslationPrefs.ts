/**
 * 热门关键词翻译的本机偏好（2026-12-06 用户要求：开关和语言都记在本机）。
 * - 实例 `topic-translation`：`enabled`（显示译文；没存过 = 原文）、`lang`（齿轮里选的目标语言；没选过 = 跟 App 界面语言）
 * - 目标语言就是 App 的 11 种界面语言（settings/LanguageScreen LANGUAGES），服务端只认这些
 * - 2026-12-15：开关改成全局 store（用户要求热门关键词的译文在首页分类栏和已置顶也保持）：面板里切了，分类栏、已置顶跟着变
 *
 * useTopicLabels：话题名 → 显示用的词（开着译文且有译文时用译文）。译文查询顺带传我的频道里的话题（不在热门池子里的也翻），
 * 分类栏、已置顶、热门关键词三处传同一份变量，共用一次请求。
 */
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { createStore } from '@quirk/core/createStore';
import { getStorage } from '@quirk/core/storage';
import { useTopicSquareTranslations } from '@quirk/data/queries/smallQueries';
import { LANGUAGES } from '../settings/LanguageScreen';
import { isTopicChannel, topicOfChannel } from './channels';

const storage = getStorage('topic-translation');
const KEY_ENABLED = 'enabled';
const KEY_LANG = 'lang';

const isSupported = (code: string | undefined): code is string => code != null && LANGUAGES.some((l) => l.code === code);

type PrefsState = {
  enabled: boolean;
  picked: string | undefined;
  setEnabled: (next: boolean) => void;
  setLang: (code: string) => void;
};

const usePrefsStore = createStore<PrefsState>((api) => ({
  enabled: storage.getBoolean(KEY_ENABLED) === true,
  picked: storage.getString(KEY_LANG),
  setEnabled: (next) => {
    storage.set(KEY_ENABLED, next);
    api.setState({ enabled: next });
  },
  setLang: (code) => {
    storage.set(KEY_LANG, code);
    api.setState({ picked: code });
  },
}));

export function useTopicTranslationPrefs() {
  const { i18n } = useTranslation();
  const enabled = usePrefsStore((s) => s.enabled);
  const picked = usePrefsStore((s) => s.picked);
  const setEnabled = usePrefsStore((s) => s.setEnabled);
  const setLang = usePrefsStore((s) => s.setLang);
  const uiLang = i18n.language?.split('-')[0];
  const lang = isSupported(picked) ? picked : isSupported(uiLang) ? uiLang : 'zh';
  return { enabled, setEnabled, lang, setLang };
}

/**
 * mine：我的频道（频道 key）；active 为假时不拉（面板关着等）。
 * 返回 prefs、查询结果 tr，和 label(话题名)：开着译文且翻出来了用译文，否则原文
 */
export function useTopicLabels(mine: string[], active: boolean) {
  const prefs = useTopicTranslationPrefs();
  // 排序：几处传进来的 mine 顺序一样，排一下更稳，变量相同 urql 只发一次
  const pinnedKey = JSON.stringify(mine.filter(isTopicChannel).map(topicOfChannel).sort());
  const pinned = useMemo(() => JSON.parse(pinnedKey) as string[], [pinnedKey]);
  const tr = useTopicSquareTranslations(prefs.lang, active && prefs.enabled, pinned);
  const { enabled } = prefs;
  const { translations } = tr;
  const label = useCallback((name: string) => (enabled ? (translations.get(name) ?? name) : name), [enabled, translations]);
  return { prefs, tr, label };
}
