/**
 * 描述两行折叠（m2684 useCollapsedCaptionTokens）：在透明测量层里把 token 排一遍，按 onLayout 的 y / height 数行，
 * 超过 maxLines（缺省 2）就二分找「前 N 个 token + 后缀」能放进两行的最大 N。推进规则见 captionTokens.ts。
 *
 * - 每轮测量有一个 signature（阶段 : candidate : 后缀 : token 签名），onLayout 只收本轮、要测的 key（非空白 token + 后缀）
 * - 本轮所有 key 都报到后算行数推进状态；tokens / 后缀 / maxLines 变了从 measure-full 重来
 * - measurementRenderKey：measure-full 时 'full'，否则 'collapsed-<candidate>'（测量层每轮换 key 重挂，保证 onLayout 重新触发）
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import {
  CAPTION_MAX_LINES,
  MEASURE_SUFFIX_KEY,
  advanceCollapseState,
  getRowCount,
  initialCollapseState,
  isWhitespaceToken,
  measurementTokensFor,
  type CaptionToken,
} from './captionTokens';

type MeasurePass = {
  signature: string;
  rowFrames: Record<string, { top: number; bottom: number }>;
  isComplete: boolean;
  remainingCount: number;
};

export function useCollapsedCaptionTokens({
  tokens,
  suffix,
  maxLines = CAPTION_MAX_LINES,
}: {
  tokens: readonly CaptionToken[];
  suffix: string;
  maxLines?: number;
}) {
  // 原 _temp：token 签名 key:text 用 | 连
  const tokenSignature = useMemo(() => tokens.map((t) => `${t.key}:${t.text}`).join('|'), [tokens]);
  // 原 _temp2：有没有非空白 token
  const hasMeasurableTokens = useMemo(() => tokens.some((t) => !isWhitespaceToken(t)), [tokens]);
  const [state, setState] = useState(() => initialCollapseState(tokens.length, hasMeasurableTokens));

  // 原 t10：tokens / 后缀 / maxLines 变了重来（首次挂载时 useState 已是初值，跳过，免得测到一半被重置）
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setState(initialCollapseState(tokens.length, hasMeasurableTokens));
  }, [hasMeasurableTokens, tokens.length, tokenSignature, suffix, maxLines]);

  const measurementTokens = measurementTokensFor(state, tokens);
  const measurementIncludesSuffix = state.phase === 'measure-collapsed';
  // 原 _temp3：只测非空白 token；测折叠时再加后缀
  const measuredKeys = useMemo(() => {
    const keys = measurementTokens.flatMap((t) => (isWhitespaceToken(t) ? [] : [t.key]));
    if (measurementIncludesSuffix) keys.push(MEASURE_SUFFIX_KEY);
    return new Set(keys);
  }, [measurementTokens, measurementIncludesSuffix]);

  const passSignature = `${state.phase}:${state.candidateCount}:${suffix}:${tokenSignature}`;
  const pass = useRef<MeasurePass>({ signature: passSignature, rowFrames: {}, isComplete: false, remainingCount: measuredKeys.size });
  // 原 t8：每轮开始重置
  useLayoutEffect(() => {
    pass.current = { signature: passSignature, rowFrames: {}, isComplete: false, remainingCount: measuredKeys.size };
  }, [passSignature, measuredKeys.size]);
  // 原 t12：done 后不再收
  useEffect(() => {
    if (state.phase === 'done') pass.current.isComplete = true;
  }, [state.phase]);

  // 原 t14
  const onMeasureItemLayout = useCallback(
    (key: string, event: LayoutChangeEvent) => {
      if (state.phase === 'done') return;
      const current = pass.current;
      if (current.signature !== passSignature || current.isComplete || !measuredKeys.has(key)) return;
      const { y, height } = event.nativeEvent.layout;
      if (current.rowFrames[key] == null) current.remainingCount -= 1;
      current.rowFrames[key] = { top: y, bottom: y + height };
      if (current.remainingCount > 0) return;
      current.isComplete = true;
      const rows = getRowCount(Object.values(current.rowFrames));
      setState((prev) => advanceCollapseState(prev, tokens, rows, maxLines));
    },
    [state.phase, passSignature, measuredKeys, tokens, maxLines],
  );

  const collapsedTokens = useMemo(() => (state.collapsedCount != null ? tokens.slice(0, state.collapsedCount) : []), [tokens, state.collapsedCount]);

  return {
    collapsedTokens,
    isOverflowing: state.isOverflowing,
    isMeasurementReady: state.phase === 'done',
    measurementTokens,
    measurementIncludesSuffix,
    measurementRenderKey: state.phase === 'measure-full' ? 'full' : `collapsed-${state.candidateCount}`,
    onMeasureItemLayout,
  };
}
