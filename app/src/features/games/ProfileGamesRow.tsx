/**
 * 作者主页「游戏和工具」一栏（2026-12-20，docs/GAME_PUBLISHING.md 第 10 节；本版自有，参考版没有）：
 * 主页「帖子」栏网格上面一行横滑封面（位置和样式沿用 12-15 收藏栏顶部的漫画行），列这个人上架的游戏和工具，新上架的在前；没有就整行不画。
 * 点了同游廊卡片（GamesPage openGame）：直接进游戏页（12-21 起）。游客也能看；和看的人互相拉黑的服务端不给。
 */
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { gridThumbnailSource } from '@quirk/core/imageUrl';
import { useUserGames, type GameSummary } from '@quirk/data/queries/gamesQueries';
import { CustomPressable } from '../../components/CustomPressable';
import { Gamepad2Icon, WrenchIcon } from '../../components/icons';
import { MOTION_DURATION } from '../../theme/motion';
import { openGame } from './GamesPage';
import { genreText } from './developer/gameDevText';

/** 封面宽（高按 4:3，游戏封面多是横图） */
const COVER_WIDTH = 144;
const COVER_HEIGHT = (COVER_WIDTH * 3) / 4;

export function ProfileGamesRow({ userId }: { userId: string | null }) {
  const { t } = useTranslation();
  const { games, refetch } = useUserGames(userId);
  // 第一次聚焦时刚发过请求，不重复拉；之后每次回到前台都拉（刚上架 / 下架的）
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current && userId) refetch();
      focusedOnce.current = true;
    }, [userId, refetch]),
  );

  if (userId == null || games.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.title}>{t('profile.gamesAndTools')}</Text>
      <FlatList
        horizontal
        data={games}
        keyExtractor={(g) => g.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => <GameCard game={item} />}
      />
    </View>
  );
}

function GameCard({ game }: { game: GameSummary }) {
  const { theme } = useUnistyles();
  const Icon = game.category === 'tool' ? WrenchIcon : Gamepad2Icon;
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={game.title} onPress={() => openGame(game)} style={styles.card}>
      <View style={styles.cover}>
        {game.cover ? (
          <Image source={gridThumbnailSource(game.cover.source)} style={styles.coverImage} contentFit="cover" transition={MOTION_DURATION.base} />
        ) : (
          <Icon size={28} color={theme.colors.textTertiary} />
        )}
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {game.title}
      </Text>
      <Text style={styles.cardMeta} numberOfLines={1}>
        {genreText(game.category, game.genre)}
      </Text>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  section: { paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, paddingHorizontal: theme.spacing.xxs, marginBottom: theme.spacing.xs },
  row: { gap: theme.spacing.xs, paddingHorizontal: theme.spacing.xxs },
  card: { width: COVER_WIDTH },
  cover: {
    width: COVER_WIDTH,
    height: COVER_HEIGHT,
    borderRadius: theme.borderRadius.element,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSheetCard,
  },
  coverImage: { width: '100%', height: '100%' },
  cardTitle: { ...theme.typography.subtext2, color: theme.colors.textPrimary, marginTop: theme.spacing.xxs },
  cardMeta: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
