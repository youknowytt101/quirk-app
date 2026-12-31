/**
 * 首页 Following 顶部「寻找你的朋友」卡片的状态与动作（m3448 useContactsSyncCard / withSyncCompletion）。
 *
 * 返回 { cardState, contactsDataDisclosure, hideCard, isSyncing, syncContacts }（参考版返回对象字段原样）：
 * - cardState：'hidden' | 'notSynced' | 'synced'。没有登录用户或已隐藏 → hidden；同步过 → synced；否则 notSynced。
 *   参考版 hidden 判断有三个条件，这里能对上的是 userId、hasHiddenCard 两个，第三个变量没逆出来 —— 待确认。
 * - syncContacts（原 t11）：没有 userId 或正在同步 → false；没同意过数据披露 → 打开披露弹窗、返回 false；
 *   否则走 runSync。
 * - runSync（原 t8）：requestContactsPermission；'denied' / 'unavailable' → 权限提示框（原 t5）；
 *   否则 isSyncing = true、loading toast「contactsSync.syncing」，再 syncDeviceContactsForUser：
 *   permission_denied → 权限提示框；failed → 错误 toast「contactsSync.syncFailed」（原 t6）；
 *   totalCount ≠ 0 且 syncedCount 不大于 0 → 同样按失败；其余 → 记已同步、成功 toast「contactsSync.syncComplete」。
 *   结束（不论成败）isSyncing = false（原 withSyncCompletion：try / finally 式收尾）。
 * - 权限提示框（原 t5）：Alert.alert(permissionTitle, permissionMessage,
 *   [{ common.cancel, style cancel }, { contactsSync.settingsButton → Linking.openSettings() }])。
 *   本版改用应用内 appAlert（components/AppAlert），参数相同。
 * - 披露弹窗同意（原 t9）：记设备级同意 → 关弹窗 → 有 userId 就 runSync。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';

import { appAlert } from '../../components/AppAlert';
import {
  getHasAcceptedContactsDataDisclosure,
  getHasHiddenContactsSyncCard,
  getHasSyncedContacts,
  setHasAcceptedContactsDataDisclosure,
  setHasHiddenContactsSyncCard,
  setHasSyncedContacts as persistHasSyncedContacts,
} from '@quirk/data/state/contactsSyncStorage';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';
import { requestContactsPermission, syncDeviceContactsForUser } from '../shared/contactsSync';

export type ContactsSyncCardState = 'hidden' | 'notSynced' | 'synced';

/** m3448 withSyncCompletion：等任务结束（成功或抛错）后调 onComplete */
export async function withSyncCompletion<T>(task: Promise<T>, onComplete: () => void): Promise<T> {
  try {
    return await task;
  } finally {
    onComplete();
  }
}

export function useContactsSyncCard() {
  const { t } = useTranslation();
  const userId = useSessionStore((s) => s.user?.id ?? null);

  const [hasSyncedContacts, setHasSyncedContacts] = useState(() => getHasSyncedContacts(userId));
  const [hasHiddenCard, setHasHiddenCard] = useState(() => getHasHiddenContactsSyncCard(userId));
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDisclosureOpen, setIsDisclosureOpen] = useState(false);
  const isSyncingRef = useRef(false);

  // 换账号时按新 userId 重读本地标记（参考版两个 useState 的初值按 userId 读 m3449）
  useEffect(() => {
    setHasSyncedContacts(getHasSyncedContacts(userId));
    setHasHiddenCard(getHasHiddenContactsSyncCard(userId));
  }, [userId]);

  const markSynced = useCallback(
    (value: boolean) => {
      persistHasSyncedContacts(userId, value);
      setHasSyncedContacts(value);
    },
    [userId],
  );

  const hideCard = useCallback(() => {
    setHasHiddenContactsSyncCard(userId, true);
    setHasHiddenCard(true);
  }, [userId]);

  const showPermissionAlert = useCallback(() => {
    appAlert(t('contactsSync.permissionTitle'), t('contactsSync.permissionMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('contactsSync.settingsButton'), onPress: () => void Linking.openSettings().catch(() => undefined) },
    ]);
  }, [t]);

  const showSyncFailed = useCallback(() => {
    useToastStore.getState().showError({ text: t('contactsSync.syncFailed') });
  }, [t]);

  const runSync = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    const permission = await requestContactsPermission();
    if (permission === 'denied' || permission === 'unavailable') {
      showPermissionAlert();
      return false;
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    useToastStore.getState().showToast({ text: t('contactsSync.syncing'), variant: 'loading' });
    const task = (async () => {
      const result = await syncDeviceContactsForUser({ userId, permission });
      if (result.status === 'permission_denied') {
        useToastStore.getState().hideToast();
        showPermissionAlert();
        return false;
      }
      if (result.status === 'failed' || (result.totalCount !== 0 && !(result.syncedCount > 0))) {
        showSyncFailed();
        return false;
      }
      markSynced(true);
      useToastStore.getState().showSuccess({ text: t('contactsSync.syncComplete') });
      return true;
    })();
    return withSyncCompletion(task, () => {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }).catch(() => {
      showSyncFailed();
      return false;
    });
  }, [markSynced, showPermissionAlert, showSyncFailed, t, userId]);

  const syncContacts = useCallback(async (): Promise<boolean> => {
    if (!userId || isSyncingRef.current) return false;
    if (!getHasAcceptedContactsDataDisclosure()) {
      setIsDisclosureOpen(true);
      return false;
    }
    return runSync();
  }, [runSync, userId]);

  const onAgree = useCallback(() => {
    setHasAcceptedContactsDataDisclosure(true);
    setIsDisclosureOpen(false);
    if (userId) void runSync();
  }, [runSync, userId]);

  // 本版 2026-12-10：网页版读不到通讯录（浏览器没有这个能力），卡片不出
  const cardState: ContactsSyncCardState = !userId || hasHiddenCard || Platform.OS === 'web' ? 'hidden' : hasSyncedContacts ? 'synced' : 'notSynced';

  return {
    cardState,
    contactsDataDisclosure: { open: isDisclosureOpen, onOpenChange: setIsDisclosureOpen, onAgree },
    hideCard,
    isSyncing,
    syncContacts,
  };
}
