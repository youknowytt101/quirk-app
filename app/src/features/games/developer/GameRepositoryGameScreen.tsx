/**
 * 游戏仓库里的一款游戏（2026-12-27；本版自有，参考版没有）：看资料、试玩、审。路由 GameRepositoryGame { gameId }，网页版 /game-repository/<id>。
 * 排版照应用商店的产品页：图标 + 名字 + 作者 + 试玩、上架；下面一条关键信息；再往下简介和封面（封面上架后显示在游廊里，要一起审）。
 * - 能不能公开、上不上架全由审的人定，这里不做自动判断、不提示（用户 2026-12-27 定）
 * - 等审：上架 / 退回（要写原因）；已上架：下架（原因可不写）；已下架：重新上架。退回的改了要重新提交
 * - 上过架的，以后提交的新版本不用再审，素材扫完自动换上（server/src/modules/games/repository.ts）
 * 素材还在扫时不能上架，每 5 秒刷新一次。
 */
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { gameSiteHost } from '@quirk/core/links';
import { reviewRepositoryGame, useGameRepository, type RepositoryGame, type RepositoryOp } from '@quirk/data/queries/superAdminQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { appAlert } from '../../../components/AppAlert';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { SettingsNote } from '../../../components/SettingsGroup';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { SettingsInput } from '../../../components/SettingsInput';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { useToastStore } from '../../../state/toastStore';
import { GameIcon } from './GameIcon';
import { formatBytes, gameErrorText, genreText } from './gameDevText';

type Nav = { goBack: () => void; navigate: (route: string, params?: object) => void };

const POLL_MS = 5000;

export function GameRepositoryGameScreen({ navigation, route }: { navigation: Nav; route: { params: { gameId: string } } }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const { games, loading, error, refetch } = useGameRepository(signedIn);
  const game = games.find((g) => g.id === route.params.gameId);

  const scanning = game?.version?.scanning ?? false;
  useEffect(() => {
    if (!scanning) return;
    const timer = setInterval(refetch, POLL_MS);
    return () => clearInterval(timer);
  }, [scanning, refetch]);

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader onBack={navigation.goBack} />
      {game ? (
        <GameReview game={game} navigation={navigation} refetch={refetch} />
      ) : loading ? (
        <View style={styles.center}>
          <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
        </View>
      ) : (
        <SettingsNote>{error ? t('errors.pleaseTryAgain') : t('games.detail.missing')}</SettingsNote>
      )}
    </SafeAreaView>
  );
}

function GameReview({ game, navigation, refetch }: { game: RepositoryGame; navigation: Nav; refetch: () => void }) {
  const { t, i18n } = useTranslation();
  const { version, state } = game;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<RepositoryOp | null>(null);
  const lang = i18n.language.split('-')[0];
  const about = game.description.find((d) => d.lang.split('-')[0] === lang) ?? game.description.find((d) => d.lang === 'en') ?? game.description[0];
  const waitingScan = state === 'pending' && (version?.scanning ?? false);

  const run = async (op: RepositoryOp) => {
    setBusy(op);
    try {
      await reviewRepositoryGame(game.id, op, reason.trim() || null);
      setReason('');
      useToastStore.getState().showSuccess({ text: t(`games.repository.done.${op}`) });
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setBusy(null);
      refetch();
    }
  };

  const ask = (op: RepositoryOp) => {
    if (op === 'RETURN' && !reason.trim()) {
      useToastStore.getState().showError({ text: t('games.developer.errors.GAME_REPOSITORY_REASON') });
      return;
    }
    appAlert(t(`games.repository.confirm.${op}`, { title: game.title }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t(`games.repository.actions.${op}`), style: op === 'PUBLISH' ? 'default' : 'destructive', onPress: () => void run(op) },
    ]);
  };

  const facts = [
    { label: t('games.developer.statusLabel'), value: t(`games.repository.state.${state}`) },
    ...(version ? [{ label: t('games.repository.version'), value: `#${version.seq}` }] : []),
    ...(game.liveSeq != null ? [{ label: t('games.developer.live'), value: `#${game.liveSeq}` }] : []),
    ...(version ? [{ label: t('games.repository.size'), value: formatBytes(version.sizeBytes) }] : []),
    { label: t('games.developer.genreLabel'), value: genreText(game.category, game.genre) },
  ];

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <GameIcon url={game.icon?.url} category={game.category} size="page" />
        <View style={styles.headText}>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={2}>
            {game.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {game.owner ? `@${game.owner}` : '—'}
          </Text>
          <View style={styles.headActions}>
            {version ? (
              <Button
                text={t('games.repository.tryIt')}
                variant="secondary"
                size="small"
                fitContent
                onPress={() => navigation.navigate('GamePlay', { gameId: game.id, slug: game.slug, preview: '1', v: version.id })}
              />
            ) : null}
            {state === 'pending' || state === 'taken_down' ? (
              <Button
                text={t('games.repository.actions.PUBLISH')}
                size="small"
                fitContent
                loading={busy === 'PUBLISH'}
                disabled={busy != null || waitingScan}
                onPress={() => ask('PUBLISH')}
              />
            ) : null}
          </View>
        </View>
      </View>
      {waitingScan ? <Text style={[styles.subtitle, styles.inset]}>{t('games.repository.scanning')}</Text> : null}
      {game.reason ? <Text style={[styles.subtitle, styles.inset, styles.alert]}>{game.reason}</Text> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.factsRow} contentContainerStyle={styles.facts}>
        {facts.map((f, i) => (
          <Fragment key={f.label}>
            {i > 0 ? <View style={styles.factLine} /> : null}
            <View style={styles.fact}>
              <Text style={styles.subtitle}>{f.label}</Text>
              <Text style={styles.factValue}>{f.value}</Text>
            </View>
          </Fragment>
        ))}
      </ScrollView>

      {about ? <Text style={[styles.about, styles.inset]}>{about.text}</Text> : null}
      {game.cover ? (
        <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('games.developer.coverLabel')}
          </Text>
          <View style={styles.cover}>
            <AppImage source={{ uri: game.cover.url }} style={styles.coverImage} contentFit="cover" />
          </View>
        </>
      ) : null}
      <Text style={[styles.subtitle, styles.inset]}>{[gameSiteHost(game.slug), version?.notes].filter(Boolean).join('\n')}</Text>

      {/* 原因紧挨着用得上它的那个按钮 */}
      {state === 'pending' || state === 'listed' ? (
        <View style={styles.actions}>
          <SettingsInput
            label={t(state === 'pending' ? 'games.repository.returnReason' : 'games.repository.takeDownReason')}
            value={reason}
            maxLength={500}
            multiline
            onChangeText={setReason}
          />
          <Button
            text={t(`games.repository.actions.${state === 'pending' ? 'RETURN' : 'TAKE_DOWN'}`)}
            variant="destructive"
            loading={busy === 'RETURN' || busy === 'TAKE_DOWN'}
            disabled={busy != null}
            onPress={() => ask(state === 'pending' ? 'RETURN' : 'TAKE_DOWN')}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  fill: { flex: 1 },
  content: { paddingBottom: theme.spacing.xxxxl },
  center: { paddingTop: theme.spacing.xl, alignItems: 'center' },
  inset: { marginHorizontal: theme.spacing.md, marginTop: theme.spacing.md },
  head: { flexDirection: 'row', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs },
  headText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  headActions: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: 'auto' },
  title: { ...theme.typography.headline1, color: theme.colors.textPrimary },
  subtitle: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  alert: { color: theme.colors.danger },
  factsRow: { marginTop: theme.spacing.xl, flexGrow: 0 },
  facts: { paddingHorizontal: theme.spacing.md, gap: theme.spacing.md, alignItems: 'center' },
  fact: { alignItems: 'center', gap: theme.spacing.xxs, minWidth: 64 },
  factValue: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  factLine: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: theme.colors.border },
  about: { ...theme.typography.body, color: theme.colors.textPrimary, marginTop: theme.spacing.xl },
  sectionTitle: { ...theme.typography.headline2, color: theme.colors.textPrimary, marginHorizontal: theme.spacing.md, marginTop: theme.spacing.xl },
  cover: {
    aspectRatio: 16 / 9,
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.xs,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceCard,
  },
  coverImage: { width: '100%', height: '100%' },
  actions: { marginTop: theme.spacing.xl, marginHorizontal: theme.spacing.md, gap: theme.spacing.sm },
}));
