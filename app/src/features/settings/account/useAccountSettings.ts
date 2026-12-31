/**
 * 账户设置的数据 hook：
 * - useAccountDetails（m2882）：读资料、保存；保存成功弹 toast.accountDetailsUpdated
 * - useUpdatePassword（m3025）：改密码；成功弹 toast.passwordUpdated
 * 注销账号（m2779 的位置）2026-12-06 起改成输密码当场删，钩子在 data/queries/useDeleteOwnProfile.ts
 * - useEditProfile（m2965）：读写资料；成功弹 toast.profileUpdated
 * 失败时只把 error 交回页面，由页面决定提示文案（参考版就是这样分工的）。
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { repositories } from '@quirk/data';
import type { AccountDetails, AccountDetailsInput, EditableProfile, SaveProfileResult, SaveResult, UpdatePasswordInput } from '@quirk/data/models/account';
import { useToastStore } from '../../../state/toastStore';

export function useAccountDetails() {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<AccountDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    repositories.account
      .getAccountDetails()
      .then((details) => {
        if (!cancelled) setProfile(details);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveAccountDetails = useCallback(
    async (input: AccountDetailsInput): Promise<SaveResult> => {
      setSaving(true);
      try {
        const result = await repositories.account.saveAccountDetails(input);
        if (result.didSave) {
          useToastStore.getState().showSuccess({ text: t('toast.accountDetailsUpdated') });
        }
        return result;
      } catch (error) {
        return { didSave: false, error: error instanceof Error ? error.message : null };
      } finally {
        setSaving(false);
      }
    },
    [t],
  );

  return { profile, loading, saving, saveAccountDetails };
}

export function useUpdatePassword() {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);

  const updatePassword = useCallback(
    async (input: UpdatePasswordInput): Promise<SaveResult> => {
      setSaving(true);
      try {
        const result = await repositories.account.updatePassword(input);
        if (result.didSave) {
          useToastStore.getState().showSuccess({ text: t('toast.passwordUpdated') });
        }
        return result;
      } catch (error) {
        return { didSave: false, error: error instanceof Error ? error.message : null };
      } finally {
        setSaving(false);
      }
    },
    [t],
  );

  return { saving, updatePassword };
}

export function useEditProfile() {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<EditableProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    repositories.account
      .getEditableProfile()
      .then((value) => {
        if (!cancelled) setProfile(value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveProfile = useCallback(
    async (input: EditableProfile): Promise<SaveProfileResult> => {
      setSaving(true);
      try {
        const result = await repositories.account.saveProfile(input);
        if (result.success) {
          useToastStore.getState().showSuccess({ text: t('toast.profileUpdated') });
        }
        return result;
      } catch {
        return { success: false };
      } finally {
        setSaving(false);
      }
    },
    [t],
  );

  return { profile, loading, saving, saveProfile };
}
