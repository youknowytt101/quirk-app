/**
 * m1753 useReattachMediaUploads（挂在 App 根部，m539）：登录后（换账号后）对一遍上传队列——
 * 找回原生后台任务、继续收尾、开始排队的（upload/uploadQueue reattachExistingMediaUploads）。
 */
import { useEffect } from 'react';

import { reattachExistingMediaUploads, resetUploadReattach } from '../../upload/uploadQueue';
import { reportDeviceError } from '../../observability/reportDeviceError';
import { useSessionStore } from '@quirk/data/state/session';

export function useReattachMediaUploads(enabled: boolean) {
  const userId = useSessionStore((s) => s.user?.id ?? null);
  useEffect(() => {
    if (!enabled) return;
    if (userId == null) {
      resetUploadReattach();
      return;
    }
    reattachExistingMediaUploads(userId).catch((e: unknown) => reportDeviceError(e, 'upload-reattach'));
  }, [enabled, userId]);
}
