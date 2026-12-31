/**
 * For You 守卫态（m3463 ForYouGuardState）。排版用全站统一的 EmptyState：检查 / 修复时上面是加载标志，出错时下面是「重试」。
 * 文案：checking → home.forYouLoadingTitle / Subtitle；repairing → forYouRepairing*；error → forYouError*。
 * m3455 外面再包一层 guardInset {flex 1, paddingTop: contentTopInset}。
 */
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { LogoSpinner } from '../../components/LogoSpinner';

export type GuardDisplayStatus = 'checking' | 'repairing' | 'error';

const TITLE_KEYS: Record<GuardDisplayStatus, string> = {
  checking: 'home.forYouLoadingTitle',
  repairing: 'home.forYouRepairingTitle',
  error: 'home.forYouErrorTitle',
};
const SUBTITLE_KEYS: Record<GuardDisplayStatus, string> = {
  checking: 'home.forYouLoadingSubtitle',
  repairing: 'home.forYouRepairingSubtitle',
  error: 'home.forYouErrorSubtitle',
};

export function ForYouGuardState({ status, onRetry }: { status: GuardDisplayStatus; onRetry: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <EmptyState
      icon={status !== 'error' ? <LogoSpinner size={24} tintColor={theme.colors.textPrimary} /> : null}
      title={t(TITLE_KEYS[status])}
      description={t(SUBTITLE_KEYS[status])}
      action={status === 'error' ? { text: t('common.retry'), onPress: onRetry, variant: 'secondary' } : undefined}
    />
  );
}
