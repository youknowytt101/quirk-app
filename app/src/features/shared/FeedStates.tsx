/**
 * Feed 的加载 / 出错 / 空状态。
 * - 加载：两列骨架（m3455 ForYouFeedSkeleton + m2466 Skeleton，底色 colors.surfaceCard、
 *   radius borderRadius.element；闪光照 m2466，全屏骨架共用一个进度）
 * - 出错：m3463 ForYouGuardState（标题 body.xxxl、副标题 regular tertiary、Retry 按钮）
 * - 空：home.feedEmptyStateTitle / Subtitle
 */
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { requireSignIn } from '../../navigation/requireSignIn';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS } from '../../theme/barConstants';

/** 骨架格子的高宽比，交错排列 */
const SKELETON_RATIOS = [
  [1.3, 1.1, 1.4],
  [1.05, 1.45, 1.2],
];

export function MasonrySkeleton({ topInset }: { topInset: number }) {
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;
  return (
    <View style={[styles.skeletonRow, { paddingTop: topInset + DEFAULT_GRID_GAP }]}>
      {SKELETON_RATIOS.map((column, c) => (
        <View key={c} style={styles.skeletonColumn}>
          {column.map((ratio, r) => (
            <Skeleton key={r} height={columnWidth * ratio} borderRadius={theme.borderRadius.element} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * 默认文案是通用的 common.error / errors.pleaseTryAgain：
 * home.forYouErrorTitle 只属于 For You（m3463 ForYouGuardState），其他列表不能借用。
 * 待确认：Following / Explore 参考版出错时的具体文案没逆出来（m3207 把 error 交给子组件），先用通用文案。
 */
export function FeedErrorState({
  topInset,
  onRetry,
  titleKey = 'common.error',
  subtitleKey = 'errors.pleaseTryAgain',
  retryKey = 'common.retry',
  buttonVariant = 'primary',
}: {
  topInset: number;
  onRetry: () => void;
  titleKey?: string;
  subtitleKey?: string;
  retryKey?: string;
  buttonVariant?: 'primary' | 'secondary';
}) {
  const { t } = useTranslation();
  return (
    <EmptyState topInset={topInset} title={t(titleKey)} description={t(subtitleKey)} action={{ text: t(retryKey), onPress: onRetry, variant: buttonVariant }} />
  );
}

export function FeedEmptyState({ topInset, subtitleKey }: { topInset: number; subtitleKey: string }) {
  const { t } = useTranslation();
  return <EmptyState topInset={topInset} title={t('home.feedEmptyStateTitle')} description={t(subtitleKey)} />;
}

/** 游客打开要登录才有内容的页（首页关注等，2026-12-13 游客浏览）：说明 + 登录按钮 */
export function SignInPromptState({ topInset, titleKey, hintKey }: { topInset: number; titleKey: string; hintKey: string }) {
  const { t } = useTranslation();
  return <EmptyState topInset={topInset} title={t(titleKey)} description={t(hintKey)} action={{ text: t('auth.signIn'), onPress: () => requireSignIn() }} />;
}

const styles = StyleSheet.create(() => ({
  skeletonRow: {
    flex: 1,
    flexDirection: 'row',
    gap: DEFAULT_GRID_GAP,
    paddingHorizontal: DEFAULT_GRID_GAP,
    overflow: 'hidden',
  },
  skeletonColumn: { flex: 1, gap: DEFAULT_GRID_GAP },
}));
