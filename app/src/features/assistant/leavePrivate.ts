/** 离开私密对话前先问（2026-12-22）：聊过东西的，离开就删掉找不回来；没聊过、不在私密里直接走 */
import type { TFunction } from 'i18next';

import { appAlert } from '../../components/AppAlert';
import { useAssistantStore } from '@quirk/data/state/assistantStore';

export function leavePrivate(then: () => void, t: TFunction) {
  const { space, chats } = useAssistantStore.getState();
  if (space !== 'private' || chats.private.messages.length === 0) return then();
  appAlert(t('assistant.leavePrivateTitle'), t('assistant.leavePrivateMessage'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('assistant.leavePrivate'), style: 'destructive', onPress: then },
  ]);
}
