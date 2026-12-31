/** 删一个历史对话前先问（历史面板的垃圾桶、AI 侧边栏最近列表的长按共用） */
import type { TFunction } from 'i18next';

import { appAlert } from '../../components/AppAlert';
import type { AssistantConversation } from '@quirk/data/queries/assistantQueries';
import { useToastStore } from '../../state/toastStore';

export function confirmRemoveConversation(c: AssistantConversation, remove: (id: string) => Promise<void>, onRemoved: (id: string) => void, t: TFunction) {
  appAlert(t('assistant.deleteConfirm'), c.title, [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('assistant.delete'),
      style: 'destructive',
      onPress: () => {
        remove(c.id).then(
          () => onRemoved(c.id),
          () => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }),
        );
      },
    },
  ]);
}
