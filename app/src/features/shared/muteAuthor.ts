/**
 * 隐藏 30 天 / 屏蔽 / 取消一个作者，带提示（2026-12-23，时间线「…」弹窗和主页菜单共用）。
 * 隐藏、屏蔽后他的帖子马上从信息流里消失，「…」也跟着没了，所以提示多停一会儿、点一下能撤销。
 */
import i18n from '@quirk/i18n';
import type { AuthorMute } from '@quirk/data/models/timeline';
import { setAuthorMute } from '@quirk/data/queries/authorMute';
import { currentViewerId } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';

const UNDO_TOAST_MS = 4000;

/** before：改之前是什么，撤销时放回去（撤回到隐藏的，从现在起重新算 30 天） */
export async function muteAuthor(userId: string, mute: AuthorMute, before: AuthorMute = 'NONE'): Promise<void> {
  const toast = useToastStore.getState();
  const viewerId = currentViewerId();
  try {
    await setAuthorMute(userId, mute);
  } catch {
    toast.showError({ text: i18n.t('postMenu.failedToast') });
    return;
  }
  if (mute === 'NONE') return toast.showSuccess({ text: i18n.t('postMenu.restoredToast') });
  toast.showSuccess({
    text: i18n.t(mute === 'MUTED' ? 'postMenu.mutedToast' : 'postMenu.hiddenToast'),
    duration: UNDO_TOAST_MS,
    onPress: () => {
      // 提示还在时换了账号：别改到新账号头上
      if (currentViewerId() === viewerId) void muteAuthor(userId, before, mute);
    },
  });
}
