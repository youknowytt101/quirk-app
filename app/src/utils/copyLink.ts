/**
 * 复制链接并提示（m2114 useCopyElementShareLink：写剪贴板后 toast.linkCopied）。
 * 合集菜单、邀请协作者、元素更多菜单、品牌页 More 共用。
 */
import * as Clipboard from 'expo-clipboard';

import i18n from '@quirk/i18n';
import { useToastStore } from '../state/toastStore';

export async function copyLink(url: string, toastKey: string = 'toast.linkCopied') {
  await Clipboard.setStringAsync(url);
  useToastStore.getState().showSuccess({ text: i18n.t(toastKey) });
}
