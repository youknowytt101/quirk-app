/**
 * 玩家游戏详情页（2026-12-19 用户定，docs/GAME_PUBLISHING.md 第 10 节；本版自有，参考版没有）。路由 GameDetail（主栈），params { gameId?, slug? }，
 * 网页版地址 /games/<slug>（游戏站点没有启动票据时也 302 到这里）。
 * 第三方游戏先让玩家知道是谁做的、是什么内容，再点「开始」进游戏页（GamePlay）：封面、标题、作者（点了进主页）、类型和游玩次数、简介、截图。
 * 不在架、和作者互相拉黑、slug 不存在：显示「游戏不存在或已下架」。
 * 2026-12-20：工具（category tool）共用这一页：标签「第三方工具」、类型按工具的文案、按钮「打开」；
 * 右上角「更多」→ 举报（GAME_PUBLISHING 8.4，ReportSheet 的游戏理由；游客先登录）。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../components/LogoSpinner';
import { ScreenHeader } from '../../components/ScreenHeader';
import { AppImage } from '../../components/AppImage';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { SafeAreaView } from '../../components/SafeAreaView';
import { SheetMenuModal } from '../../components/SheetMenu';
import { FlagIcon } from '../../components/icons';
import { MoreIcon } from '../../components/icons/SvgIcons';
import { requireSignIn } from '../../navigation/requireSignIn';
import { reportPage } from '../shared/ReportSheet';
import { genreText } from './developer/gameDevText';
import { setGameLike, formatGameScore, fetchGameLeaderboard, type GameLeaderboard, pickLocalized, useGameDetail } from '@quirk/data/queries/gamesQueries';
import { useHideDynamicBar } from '../../state/tabBarStore';

type Nav = { goBack: () => void; navigate: (route: string, params?: object) => void };

const SHOT_HEIGHT = 220;

export function GameDetailScreen({ navigation, route }: { navigation: Nav; route: { params?: { gameId?: string; slug?: string } } }) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  useHideDynamicBar();
  const { detail, loading, missing, error, refetch } = useGameDetail({ id: route.params?.gameId, slug: route.params?.slug });
  const [menuOpen, setMenuOpen] = useState(false);
  const [list, setList] = useState<{ id: string; data: GameLeaderboard | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const tool = detail?.category === 'tool';

  const start = () => {
    if (detail) navigation.navigate('GamePlay', { gameId: detail.id, slug: detail.slug });
  };
  const openAuthor = () => {
    if (detail?.author) navigation.navigate('Explore', { screen: 'Profile', params: { userId: detail.author.id } });
  };

  const contentWidth = Math.min(width, 480) - theme.spacing.md * 2;
  const description = detail ? pickLocalized(detail.description, i18n.language) : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader
        embedded
        title={detail?.title ?? ''}
        onBack={navigation.goBack}
        actions={
          detail ? (
            <HeaderIconButton
              Icon={<MoreIcon size={24} color={theme.colors.textPrimary} />}
              accessibilityLabel={t('games.player.more')}
              onPress={() => setMenuOpen(true)}
            />
          ) : undefined
        }
      />
      {loading ? (
        <View style={styles.center}>
          <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
        </View>
      ) : missing || !detail ? (
        <View style={styles.center}>
          <Text style={styles.note}>{error ? t('errors.pleaseTryAgain') : t('games.detail.missing')}</Text>
          {error ? <Button text={t('games.player.retry')} size="small" variant="secondary" fitContent onPress={refetch} /> : null}
        </View>
      ) : (
        <>
          <ScrollView style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {detail.cover ? (
              <AppImage
                source={detail.cover.source}
                style={[styles.cover, { width: contentWidth, height: (contentWidth * detail.cover.height) / Math.max(1, detail.cover.width) }]}
                contentFit="cover"
              />
            ) : null}
            <Text style={styles.title}>{detail.title}</Text>
            <View style={styles.badges}>
              <Text style={styles.badge}>{tool ? t('games.detail.thirdPartyTool') : t('games.detail.thirdParty')}</Text>
              <Text style={styles.meta}>
                {genreText(detail.category, detail.genre)} ·{' '}
                {tool ? t('games.detail.uses', { count: detail.playCount }) : t('games.detail.plays', { count: detail.playCount })}
              </Text>
            </View>
            {detail.author ? (
              <CustomPressable accessibilityRole="button" onPress={openAuthor} style={styles.author}>
                <Avatar source={detail.author.avatarUrl ? { uri: detail.author.avatarUrl } : null} size="smallPlus" seed={detail.author.id} />
                <Text style={styles.authorName} numberOfLines={1}>
                  {detail.author.name || detail.author.username || ''}
                </Text>
              </CustomPressable>
            ) : null}
            <Button
              size="small"
              variant="secondary"
              fitContent
              disabled={saving}
              text={(detail.liked ? '♥ ' : '♡ ') + detail.likes + ' · ' + t('games.actions.like')}
              onPress={() =>
                requireSignIn(() => {
                  setSaving(true);
                  setFailed(false);
                  void setGameLike(detail.id, !detail.liked)
                    .then(refetch)
                    .catch(() => setFailed(true))
                    .finally(() => setSaving(false));
                })
              }
            />
            {detail.releaseNotes ? (
              <Text style={styles.description}>
                {t('games.actions.notes')} · {detail.releaseNotes}
              </Text>
            ) : null}
            {detail.leaderboards.map((b) => (
              <View key={b.id}>
                <Button
                  text={t('games.player.leaderboard') + ' · ' + b.id}
                  size="small"
                  variant="secondary"
                  fitContent
                  onPress={() => {
                    if (list?.id === b.id) {
                      setList(null);
                      return;
                    }
                    setList({ id: b.id, data: null });
                    setFailed(false);
                    void fetchGameLeaderboard({ gameId: detail.id, board: b.id })
                      .then((data) => {
                        if (!data) throw Error();
                        setList((prev) => (prev?.id === b.id ? { id: b.id, data } : prev));
                      })
                      .catch(() => {
                        setList(null);
                        setFailed(true);
                      });
                  }}
                />
                {list?.id === b.id ? (
                  !list.data ? (
                    <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
                  ) : list.data.entries.length ? (
                    list.data.entries.map((r) => (
                      <Text key={r.playerId} style={styles.description}>
                        {r.rank}. {r.nickname ?? r.guestTag} · {formatGameScore(r.value, b.format)}
                      </Text>
                    ))
                  ) : (
                    <Text style={styles.note}>{t('games.player.emptyBoard')}</Text>
                  )
                ) : null}
              </View>
            ))}
            {failed ? <Text style={styles.note}>{t('errors.pleaseTryAgain')}</Text> : null}
            {description ? <Text style={styles.description}>{description}</Text> : null}
            {detail.screenshots.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shots}>
                {detail.screenshots.map((s) => (
                  <AppImage
                    key={s.url}
                    source={{ uri: s.url }}
                    style={[styles.shot, { width: (SHOT_HEIGHT * s.width) / Math.max(1, s.height) }]}
                    contentFit="cover"
                  />
                ))}
              </ScrollView>
            ) : null}
          </ScrollView>
          <View style={styles.footer}>
            <Button text={tool ? t('games.detail.open') : t('games.detail.start')} fullWidth onPress={start} />
          </View>
          <SheetMenuModal
            visible={menuOpen}
            onClose={() => setMenuOpen(false)}
            awaitDismiss
            groups={[
              [
                {
                  key: 'report',
                  label: t('report.reportButton'),
                  icon: <FlagIcon size={24} color={theme.colors.textPrimary} />,
                  onPress: () => undefined,
                  page: reportPage({ kind: 'game', id: detail.id }),
                },
              ],
            ]}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  // 写成 paddingLeft / paddingRight：SafeAreaView 按安全区给的是 paddingLeft / Right，原生上具体方向优先于 paddingHorizontal，会把它盖成 0
  container: { flex: 1, backgroundColor: theme.colors.surfacePage, paddingLeft: theme.spacing.md, paddingRight: theme.spacing.md },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md },
  content: { gap: theme.spacing.sm, paddingBottom: theme.spacing.xl },
  cover: { borderRadius: theme.borderRadius.lg, backgroundColor: theme.colors.surfaceCard },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, marginTop: theme.spacing.xs },
  badges: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, flexWrap: 'wrap' },
  badge: {
    ...theme.typography.subtext2,
    color: theme.colors.textSecondary,
    backgroundColor: theme.colors.surfaceCard,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxxs,
    borderRadius: theme.borderRadius.sm,
    overflow: 'hidden',
  },
  meta: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  author: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, alignSelf: 'flex-start' },
  authorName: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary, maxWidth: 260 },
  description: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  shots: { gap: theme.spacing.xs },
  shot: { height: SHOT_HEIGHT, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard },
  note: { ...theme.typography.subtext1, color: theme.colors.textTertiary, textAlign: 'center' },
  footer: { paddingVertical: theme.spacing.sm },
}));
