/** 游戏图标（方图，每款游戏自带，docs/GAME_PUBLISHING.md 第 2 节）：row 列表里的，page 详情页顶上的。没有图标的老游戏画类别图标 */
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { GameCategory } from '@quirk/data/queries/gamesQueries';
import { AppImage } from '../../../components/AppImage';
import { Gamepad2Icon, WrenchIcon } from '../../../components/icons';

export type GameIconSize = 'row' | 'page';
const EDGE: Record<GameIconSize, number> = { row: 64, page: 112 };

export function GameIcon({ url, category, size }: { url: string | null | undefined; category: GameCategory; size: GameIconSize }) {
  const { theme } = useUnistyles();
  const Fallback = category === 'tool' ? WrenchIcon : Gamepad2Icon;
  return (
    <View style={[styles.box, styles[size]]}>
      {url ? (
        <AppImage source={{ uri: url }} style={styles[size]} contentFit="cover" />
      ) : (
        <Fallback size={EDGE[size] * 0.45} color={theme.colors.textTertiary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  box: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceCard },
  // 圆角约是边长的四分之一，两档看着一样圆
  row: { width: EDGE.row, height: EDGE.row, borderRadius: theme.borderRadius.md },
  page: { width: EDGE.page, height: EDGE.page, borderRadius: theme.borderRadius.xl },
}));
