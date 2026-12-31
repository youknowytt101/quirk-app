/**
 * 这一轮还没开始就被拒的提示（AI 页和帖子页的 AI 面板共用，2026-12-22 从 AssistantScreen 拆出来）：
 * 积分用完（游客弹登录、登录用户弹积分用完的弹层）、平台接口没配（即将上线）、自带接口用不了、网络问题、图传不上去。
 */
import type { TFunction } from 'i18next';

import { useAssistantStore, type AssistantFailureState } from '@quirk/data/state/assistantStore';
import { useSessionStore } from '@quirk/data/state/session';
import { appAlert } from '../../components/AppAlert';
import { requireSignIn } from '../../navigation/requireSignIn';
import { useToastStore } from '../../state/toastStore';
import { openCreditsEmpty } from '../credits/CreditsEmptySheet';
import { openPlans } from '../shared/pro/proGate';
import { assistantErrorKey } from './AssistantMessageItem';

export function showAssistantFailure(failure: AssistantFailureState, t: TFunction) {
  const toast = useToastStore.getState();
  // 还没开始就停了：字已经放回输入框，不用提示
  if (failure.code === 'STOPPED') return;
  if (failure.detail === 'ASSISTANT_QUOTA_REACHED') {
    const guest = useAssistantStore.getState().status?.isGuest !== false && useSessionStore.getState().status !== 'signedIn';
    if (!guest) return openCreditsEmpty();
    appAlert(t('assistant.quotaReachedTitle'), t('assistant.quotaReachedGuest'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('auth.signIn'), onPress: () => requireSignIn() },
    ]);
    return;
  }
  // 选的模型要 Pro（store 已退回默认模型）：去套餐页
  if (failure.detail === 'ASSISTANT_PRO_REQUIRED') return openPlans();
  if (failure.detail === 'ASSISTANT_LOGIN_REQUIRED') {
    requireSignIn();
    return;
  }
  if (failure.detail === 'ASSISTANT_UNAVAILABLE') return toast.showInfo({ text: t('assistant.comingSoon') });
  if (failure.detail === 'ASSISTANT_IMAGE_UNAVAILABLE') return toast.showInfo({ text: t('assistant.imageUnavailable') });
  if (failure.detail === 'ASSISTANT_KEYS_UNAVAILABLE' || failure.detail === 'ASSISTANT_URL_NOT_ALLOWED')
    return toast.showError({ text: t('assistant.errorOwnBroken') });
  if (failure.detail === 'ASSISTANT_BUSY' || failure.code === 'RATE_LIMITED') return toast.showError({ text: t('assistant.errorBusy') });
  if (failure.code === 'LOAD_FAILED' || failure.code === 'NETWORK' || failure.code === 'UNAUTHENTICATED')
    return toast.showError({ text: t('assistant.errorNetwork') });
  if (failure.code === 'BAD_USER_INPUT') return toast.showError({ text: t('errors.pleaseTryAgain') });
  return toast.showError({ text: t(assistantErrorKey(failure.code)) });
}
