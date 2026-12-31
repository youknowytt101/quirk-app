/**
 * 元素的内容过滤处理（m2375 ElementMediaWithViewerState + m1743 toTreatment）。
 * 返回 'Show' / 'Blur'（Hide 的元素服务端已经不返回）；本次会话揭开过的按 Show。
 */
import { ageOf } from '@quirk/core/dob';
import { treatmentFor, type FilterableContent } from '@quirk/data/models/contentFiltering';
import { useContentFilterStore } from '@quirk/data/state/contentFilterStore';

export function useContentTreatment(id: string, content: FilterableContent) {
  const settings = useContentFilterStore((s) => s.settings);
  const revealed = useContentFilterStore((s) => s.revealed.has(id));
  const treatment = treatmentFor(content, settings);
  return revealed && treatment === 'Blur' ? 'Show' : treatment;
}

/** 模糊半径：参考版用的模糊方式没逆出（待确认），按截图观感取 expo-image blurRadius 40 */
export const CONTENT_BLUR_RADIUS = 40;

/** 18 岁以下不能揭开 explicit 内容（m1743 getIsExplicitContentDisabled / getExplicitAgeGateState） */
export function isAdult(birthday: string | null | undefined, now = new Date()) {
  return (ageOf(birthday, now) ?? 0) >= 18;
}
