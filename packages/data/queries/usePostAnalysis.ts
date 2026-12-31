/**
 * 【本版新增，2026-12-22】帖子页「AI 解析」（服务端 server/src/http/postAnalysisStream.ts）。
 * active 第一次为真时自动开始，边收边显示；同一条帖子收完就不再请求。出错后 retry() 重来（积分用完的，升级后再来）。第一次看按用量扣积分，看过的不再扣（2026-12-23）。
 * 没登录不请求（signedOut）；换了登录的人、换了语言重新来。
 * 智能联网（同日）：该不该查网页由服务端的模型定；activity = 正在搜 / 正在读网页，正文里的 [n] 对应 sources。
 * 离开标签页不停：服务端照样会做完存下来，回来接着看。
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { startEventStream } from '../api/eventStream';
import type { AssistantSource } from './assistantQueries';
import { refreshCredits } from './creditQueries';
import { useIsSignedIn, useViewerId } from '../state/session';

/** limit = 积分用完 */
export type PostAnalysisError = 'limit' | 'failed';
export type PostAnalysis = {
  status: 'idle' | 'signedOut' | 'loading' | 'done' | PostAnalysisError;
  text: string;
  /** 联网查到的网页；没联网是空的 */
  sources: AssistantSource[];
  /** 正在搜索 / 正在读网页；出字以后清掉 */
  activity: 'search' | 'read' | null;
};

const IDLE: PostAnalysis = { status: 'idle', text: '', sources: [], activity: null };

export function usePostAnalysis(elementId: string, lang: string, active: boolean): PostAnalysis & { retry: () => void } {
  const signedIn = useIsSignedIn();
  const viewerId = useViewerId();
  const key = `${elementId}:${lang}:${viewerId}`;
  const [state, setState] = useState<PostAnalysis & { key: string }>({ ...IDLE, key });
  const stream = useRef<{ key: string; stop: () => void } | null>(null);

  const start = useCallback(() => {
    stream.current?.stop();
    const update = (patch: (s: PostAnalysis) => Partial<PostAnalysis>) => setState((s) => (s.key === key ? { ...s, ...patch(s) } : s));
    setState({ ...IDLE, status: 'loading', key });
    stream.current = {
      key,
      ...startEventStream({
        path: '/posts/analysis/stream',
        body: { elementId, lang, webSearch: true },
        events: ['delta', 'activity', 'reset', 'sources', 'done'],
        doneEvent: 'done',
        onEvent: (name, data) => {
          if (name === 'delta') update((s) => ({ text: s.text + String(data.text ?? ''), activity: null }));
          else if (name === 'activity') update(() => ({ activity: data.kind === 'read' ? 'read' : 'search' }));
          else if (name === 'reset') update(() => ({ text: '' }));
          else if (name === 'sources') update(() => ({ sources: Array.isArray(data.sources) ? (data.sources as AssistantSource[]) : [] }));
          else {
            update(() => ({ status: 'done', activity: null }));
            void refreshCredits();
          }
        },
        onFail: (e) => {
          const limit = e.detail === 'POST_ANALYSIS_LIMIT_REACHED';
          update(() => ({ status: limit ? 'limit' : 'failed', text: '' }));
          if (limit) void refreshCredits();
        },
      }),
    };
  }, [elementId, key, lang]);

  useEffect(() => {
    if (active && signedIn && stream.current?.key !== key) start();
  }, [active, signedIn, key, start]);
  useEffect(() => () => stream.current?.stop(), []);

  if (!signedIn) return { ...IDLE, status: 'signedOut', retry: start };
  return { ...(state.key === key ? state : IDLE), retry: start };
}
