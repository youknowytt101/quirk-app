/**
 * 无限画布的曝光（本版 2026-11-25，docs/integration/RECOMMENDATION_V2_PLAN.md 第三批）：画布不是列表，没有 onViewableItemsChanged，
 * 这里每 SAMPLE_MS 在 JS 线程读一次镜头（camX / camY / scale 共享值），按格子在屏幕上露出的面积比例算：
 * - 露出 ≥ 1% → 记一次 impression（同列表的参考版门槛）；
 * - 露出 ≥ 50% 连续满 1 秒 → 记一次 viewable（有效曝光）。
 * 同一个元素在无限画布里会重复出现（重复份），按元素 id 去重：任何一份可见就算可见；离开视口再回来再记（同列表）。
 * 名次 = 格子显示的元素在数据集里的下标（renderElementIndex），上下文 = 当前种子。
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import type { ImpressionInput } from '@quirk/data/models/interactions';
import { queueImpressions } from './impressionTracking';

const SAMPLE_MS = 500;
const IMPRESSION_FRACTION = 0.01;
const VIEWABLE_FRACTION = 0.5;
const VIEWABLE_MS = 1000;

type Instance = { element: { id: string }; renderElementIndex: number; worldX: number; worldY: number; width: number; height: number };

export function useCanvasImpressionTracking({
  enabled,
  instances,
  camX,
  camY,
  scale,
  viewportWidth,
  viewportHeight,
  userInteractionSource,
  contextId,
}: {
  enabled: boolean;
  instances: readonly Instance[];
  camX: SharedValue<number>;
  camY: SharedValue<number>;
  scale: SharedValue<number>;
  viewportWidth: number;
  viewportHeight: number;
  userInteractionSource: string;
  contextId: string | null;
}) {
  const instancesRef = useRef(instances);
  instancesRef.current = instances;

  useEffect(() => {
    if (!enabled) return;
    /** 当前露出 ≥ 1% 的元素 */
    let impressed = new Set<string>();
    /** 露出 ≥ 50% 的元素 → 从什么时候开始；已经记过 viewable 的标 -1 */
    let viewableSince = new Map<string, number>();
    const reset = () => {
      impressed = new Set();
      viewableSince = new Map();
    };
    const sample = () => {
      const s = scale.value;
      const left = camX.value - viewportWidth / 2 / s;
      const top = camY.value - viewportHeight / 2 / s;
      const right = left + viewportWidth / s;
      const bottom = top + viewportHeight / s;
      // 每个元素取露出最多的那一份
      const best = new Map<string, { fraction: number; position: number }>();
      for (const it of instancesRef.current) {
        const w = Math.max(0, Math.min(right, it.worldX + it.width) - Math.max(left, it.worldX));
        const h = Math.max(0, Math.min(bottom, it.worldY + it.height) - Math.max(top, it.worldY));
        const area = it.width * it.height;
        const fraction = area > 0 ? (w * h) / area : 0;
        if (fraction <= 0) continue;
        const prev = best.get(it.element.id);
        if (!prev || fraction > prev.fraction) best.set(it.element.id, { fraction, position: it.renderElementIndex });
      }
      const now = Date.now();
      const out: ImpressionInput[] = [];
      const base = { targetType: 'ELEMENT' as const, userInteractionSource, contextId };
      const nextImpressed = new Set<string>();
      const nextViewable = new Map<string, number>();
      for (const [id, { fraction, position }] of best) {
        if (fraction >= IMPRESSION_FRACTION) {
          nextImpressed.add(id);
          if (!impressed.has(id)) out.push({ ...base, targetId: id, position });
        }
        if (fraction >= VIEWABLE_FRACTION) {
          const since = viewableSince.get(id) ?? now;
          if (since >= 0 && now - since >= VIEWABLE_MS) {
            out.push({ ...base, targetId: id, position, viewable: true });
            nextViewable.set(id, -1);
          } else nextViewable.set(id, since);
        }
      }
      impressed = nextImpressed;
      viewableSince = nextViewable;
      queueImpressions(out);
    };
    const timer = setInterval(sample, SAMPLE_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') reset();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [enabled, camX, camY, scale, viewportWidth, viewportHeight, userInteractionSource, contextId]);
}
