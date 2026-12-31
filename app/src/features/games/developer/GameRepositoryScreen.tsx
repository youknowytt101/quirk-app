/**
 * 游戏仓库（2026-12-27 用户要求；本版自有，参考版没有）：创作者交上来的游戏都在这里，超级管理员审过才上架游廊。
 * 入口在侧边栏「设置」下面，开发者页也有一个，都只有超级管理员看得到；能不能看、能不能审由服务端判（server/src/modules/moderation/superAdmin.ts）。
 * 路由 GameRepository，网页版地址 /game-repository。
 * 排版照应用商店（用户 2026-12-27 定）：分区大标题，每款一行——图标、名字、类型和作者，右边「试玩」。只画图标，不放封面。
 * - 分四组：待审核 / 已上架 / 已下架 / 已退回；点一行进 GameRepositoryGameScreen 审
 */
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useGameRepository, type RepositoryGame, type RepositoryState } from '@quirk/data/queries/superAdminQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { Divider } from '../../../components/Divider';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { openSignIn } from '../../../navigation/requireSignIn';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { GameIcon } from './GameIcon';
import { genreText } from './gameDevText';

type Nav = { goBack: () => void; navigate: (route: string, params?: object) => void };

const GROUPS: { key: string; state: RepositoryState }[] = [
  { key: 'pending', state: 'pending' },
  { key: 'listed', state: 'listed' },
  { key: 'takenDown', state: 'taken_down' },
  { key: 'returned', state: 'returned' },
];

export function GameRepositoryScreen({ navigation }: { navigation: Nav }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const { games, loading, error, refetch } = useGameRepository(signedIn);

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader title={t('games.repository.title')} onBack={navigation.goBack} />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!signedIn ? (
          <View style={styles.center}>
            <Button text={t('games.player.login')} fitContent onPress={() => openSignIn()} />
          </View>
        ) : loading ? (
          <View style={styles.center}>
            <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Button text={t('games.player.retry')} variant="secondary" fitContent onPress={refetch} />
          </View>
        ) : games.length === 0 ? (
          <Text style={[styles.subtitle, styles.center]}>{t('games.repository.empty')}</Text>
        ) : (
          GROUPS.map(({ key, state }) => {
            const some = games.filter((g) => g.state === state);
            if (some.length === 0) return null;
            return (
              <View key={key} style={styles.section}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {t(`games.repository.groups.${key}`)}
                </Text>
                {some.map((g, i) => (
                  <View key={g.id}>
                    {i > 0 ? <Divider start={ROW_TEXT_START} /> : null}
                    <GameRow game={g} navigation={navigation} />
                  </View>
                ))}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function GameRow({ game, navigation }: { game: RepositoryGame; navigation: Nav }) {
  const { t } = useTranslation();
  const { version } = game;
  return (
    <View style={styles.row}>
      <CustomPressable
        accessibilityRole="button"
        accessibilityLabel={game.title}
        onPress={() => navigation.navigate('GameRepositoryGame', { gameId: game.id })}
        style={styles.rowMain}
      >
        <GameIcon url={game.icon?.url} category={game.category} size="row" />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {game.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {[genreText(game.category, game.genre), game.owner ? `@${game.owner}` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </CustomPressable>
      {version ? (
        <Button
          text={t('games.repository.tryIt')}
          variant="secondary"
          size="small"
          fitContent
          onPress={() => navigation.navigate('GamePlay', { gameId: game.id, slug: game.slug, preview: '1', v: version.id })}
        />
      ) : null}
    </View>
  );
}

/** 分割线从文字左边开始：左边距 + 图标 + 间距 */
const ROW_TEXT_START = 92;

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  fill: { flex: 1 },
  content: { paddingBottom: theme.spacing.xxxxl },
  center: { paddingTop: theme.spacing.xxxl, alignItems: 'center', textAlign: 'center' },
  section: { marginTop: theme.spacing.xl },
  sectionTitle: { ...theme.typography.headline1, color: theme.colors.textPrimary, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  subtitle: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
