/**
 * 揭开被内容过滤模糊的元素（m1743 getExplicitAgeGateState + contentFilterStore.reveal）。
 * 看图页「查看露骨内容」胶囊和瀑布流格子上的同一个胶囊（本版 2026-12-13 用户要求格子里也显示）共用：
 * - 游客先登录（2026-12-13 用户定：游客默认模糊，揭开要登录），登录后接着揭开
 * - explicit 要满 18 岁，未满提示 toast.explicitContentUnavailable
 * - 揭开只在本次会话有效（contentFilterStore.revealed），看图页和格子同一份状态
 */
import { repositories } from '@quirk/data';
import type { NsfwStatus } from '@quirk/data/models/contentFiltering';
import { useContentFilterStore } from '@quirk/data/state/contentFilterStore';
import i18n from '@quirk/i18n';

import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { isAdult } from './useContentTreatment';

export async function revealBlurredContent(elementId: string, nsfw: NsfwStatus | undefined): Promise<void> {
  if (!ensureSignedIn(() => void revealBlurredContent(elementId, nsfw))) return;
  if (nsfw === 'EXPLICIT') {
    const details = await repositories.account.getAccountDetails().catch(() => null);
    if (!isAdult(details?.birthday)) {
      useToastStore.getState().showError({ text: i18n.t('toast.explicitContentUnavailable') });
      return;
    }
  }
  useContentFilterStore.getState().reveal(elementId);
}
