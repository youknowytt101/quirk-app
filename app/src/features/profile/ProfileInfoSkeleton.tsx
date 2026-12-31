/**
 * 对应m3316 ProfileInfoSkeleton（结构与样式表逐项取自参考版，骨架块带 m2466 闪光）：
 * - container：左右 16
 * - nameAndAvatar：row、居中、gap 16、marginTop 8 —— 头像 circular 80；名字列（gap 1）：150×26（marginBottom 1）、90×20
 * - followInfo：row、marginTop 16 —— 100×14
 * - actionButtonsContainer：marginTop 16 —— skeletonButtonsContainer（row、居中、gap 8）：
 *   40 高胶囊（圆角 20、flex 0.8）+ 两个 circular 40（row、gap spacing.xs、flex 0.25）
 * 2026-12-22 起头像压在背景图上、名字列在头像下面（同 ProfileInfo）。
 * 参考版自己 / 别人主页用同一套骨架，isMyProfile 不参与。
 */
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Skeleton } from '../../components/Skeleton';

export function ProfileInfoSkeleton(_props: { isMyProfile: boolean }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.container} pointerEvents="none">
      <View style={styles.nameAndAvatar}>
        <Skeleton width={80} height={80} variant="circular" />
        <View style={styles.nameContainer}>
          <Skeleton width={150} height={26} style={styles.nameBar} />
          <Skeleton width={90} height={20} />
        </View>
      </View>
      <View style={styles.followInfo}>
        <Skeleton width={100} height={14} />
      </View>
      <View style={styles.actionButtonsContainer}>
        <View style={styles.skeletonButtonsContainer}>
          <Skeleton width="100%" height={40} borderRadius={theme.borderRadius.full} style={styles.mainButton} />
          <View style={styles.iconButtons}>
            <Skeleton width={40} height={40} variant="circular" />
            <Skeleton width={40} height={40} variant="circular" />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { paddingHorizontal: theme.spacing.md, position: 'relative' },
  nameAndAvatar: { alignItems: 'flex-start', gap: theme.spacing.xs },
  nameContainer: { flexDirection: 'column', alignItems: 'flex-start', gap: theme.spacing.xxxs },
  nameBar: { marginBottom: theme.spacing.xxxs },
  followInfo: { flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.md },
  actionButtonsContainer: { marginTop: theme.spacing.md },
  skeletonButtonsContainer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  mainButton: { flex: 0.8 },
  iconButtons: { flexDirection: 'row', gap: theme.spacing.xs, flex: 0.25 },
}));
