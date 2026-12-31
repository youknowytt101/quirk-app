/**
 * 游戏页右上角胶囊的三点打开的底部面板（2026-12-21 用户要求；本版自有，参考版没有）。原来右上角「更多」菜单和详情页的内容都收进这里，
 * 分几个能左右划的标签页（ExpandingIconTabBar + HorizontalPager，同动态页）：
 * - 介绍：封面、名字、「第三方游戏 / 工具」、类型和游玩次数、作者（点了进主页）、点赞、简介、截图（横滑）、更新说明。
 *   预览局没有正式详情，只给名字和「预览」
 * - 排行榜：清单里有榜才有这一页；多个榜横排切换，全球 / 关注的人，点人进主页（游客条目点不了）
 * - 更多：静音、分享（正式局）、重新开始、游戏自己放进来的几项（quirk.menu，2026-12-26）、举报（正式局，游客先登录）
 * 游戏调 quirk.leaderboard.show 时面板直接停在排行榜页（useGameHost openBoard）。
 */
import { SHEET_HALF_DETENTS } from '../../../theme/sheetHeights';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { formatGameScore, pickLocalized, setGameLike } from '@quirk/data/queries/gamesQueries';
import type { GameMenuItem } from '@quirk/core/games/protocol';
import { AppSwitch } from '../../../components/AppSwitch';
import { FilterChip } from '../../../components/FilterChip';
import { Button } from '../../../components/Button';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { AppImage } from '../../../components/AppImage';
import { AppSheet } from '../../../components/AppSheet';
import { Avatar } from '../../../components/Avatar';
import { CustomPressable } from '../../../components/CustomPressable';
import { HorizontalPager, type HorizontalPagerHandle } from '../../../components/HorizontalPager';
import { ExpandingIconTabBar, type IconTab } from '../../../components/ExpandingIconTabBar';
import { InfoIcon, TrophyIcon } from '../../../components/icons';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { ChartIcon, FlagIcon, GaugeIcon, LightbulbIcon, RotateCcwIcon } from '../../../components/icons';
import { ShareIcon } from '../../../components/icons/SvgIcons';
import { MuteIcon, UnmuteIcon } from '../../../components/icons/AppIcons';
import { requireSignIn } from '../../../navigation/requireSignIn';
import { genreText } from '../developer/gameDevText';
import type { GameHost, GameSheetTab } from './useGameHost';

const SHOT_HEIGHT = 180;
const ITEM_ICONS: Record<GameMenuItem['id'], typeof GaugeIcon> = { raytracing: LightbulbIcon, stats: ChartIcon, benchmark: GaugeIcon };
const TAB_ICONS: Record<GameSheetTab, IconTab['Icon']> = { info: InfoIcon, board: TrophyIcon, more: MoreIcon };

export function GameInfoSheet({ host, onOpenProfile, onReport }: { host: GameHost; onOpenProfile: (userId: string) => void; onReport: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { session, detail } = host;
  const boards = useMemo(() => session?.manifest.leaderboards ?? detail?.leaderboards ?? [], [session, detail]);
  const live = session?.env === 'live';

  const tabKeys = useMemo<GameSheetTab[]>(() => (boards.length > 0 ? ['info', 'board', 'more'] : ['info', 'more']), [boards.length]);
  const tabs = tabKeys.map((key) => ({
    key,
    title: key === 'info' ? t('games.player.info') : key === 'board' ? t('games.player.leaderboard') : t('games.player.more'),
    Icon: TAB_ICONS[key],
  }));
  const activeIndex = Math.max(0, tabKeys.indexOf(host.sheetTab));

  const pagerX = useSharedValue(activeIndex);
  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  // 外面改了标签页（游戏要看排行榜）：翻过去
  useEffect(() => {
    if (host.menuOpen) pagerRef.current?.goToPage(activeIndex);
  }, [host.menuOpen, activeIndex]);

  // 翻到排行榜页还没选榜：默认第一个
  const { board, openBoard } = host;
  useEffect(() => {
    if (host.menuOpen && host.sheetTab === 'board' && board == null && boards[0]) openBoard(boards[0].id);
  }, [host.menuOpen, host.sheetTab, board, boards, openBoard]);

  const close = () => host.setMenuOpen(false);
  const goProfile = (userId: string) => {
    close();
    onOpenProfile(userId);
  };

  const renderPage = (index: number) => {
    const key = tabKeys[index];
    if (key === 'info') return <InfoPage host={host} onOpenProfile={goProfile} />;
    if (key === 'board') return <BoardPage host={host} onOpenProfile={goProfile} />;
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <ActionRow
          icon={host.muted ? <UnmuteIcon size={24} color={theme.colors.textPrimary} /> : <MuteIcon size={24} color={theme.colors.textPrimary} />}
          label={host.muted ? t('games.actions.unmute') : t('games.actions.mute')}
          onPress={host.toggleMute}
        />
        {live ? <ActionRow icon={<ShareIcon size={24} color={theme.colors.textPrimary} />} label={t('games.actions.share')} onPress={host.shareGame} /> : null}
        <ActionRow icon={<RotateCcwIcon size={24} color={theme.colors.textPrimary} />} label={t('games.player.restart')} onPress={host.restart} />
        {host.menuItems.map((item) => {
          const Icon = ITEM_ICONS[item.id];
          return (
            <ActionRow
              key={item.id}
              icon={<Icon size={24} color={theme.colors.textPrimary} />}
              label={t(`games.menu.${item.id}`)}
              on={item.on}
              onPress={() => host.pickMenuItem(item)}
            />
          );
        })}
        {live && host.gameId ? (
          <ActionRow
            danger
            icon={<FlagIcon size={24} color={theme.colors.danger} />}
            label={t('report.reportButton')}
            // 举报面板叠在上面，这个面板不收
            onPress={() => requireSignIn(onReport)}
          />
        ) : null}
      </ScrollView>
    );
  };

  return (
    <AppSheet visible={host.menuOpen} onClose={close} detents={SHEET_HALF_DETENTS} bottomInset={false}>
      <View style={styles.body} onLayout={onLayout}>
        {width > 0 ? (
          <>
            <ExpandingIconTabBar
              tabs={tabs}
              pagerX={pagerX}
              layoutWidth={width}
              activeIndex={activeIndex}
              onTabPress={(i) => pagerRef.current?.goToPage(i)}
              testIDPrefix="game.tab"
            />
            <View style={styles.pager}>
              <HorizontalPager
                ref={pagerRef}
                pageCount={tabKeys.length}
                initialPage={activeIndex}
                pagerX={pagerX}
                onIndexChange={(i) => host.setSheetTab(tabKeys[i] ?? 'info')}
                renderPage={renderPage}
              />
            </View>
          </>
        ) : null}
      </View>
    </AppSheet>
  );
}

/** 介绍页 */
function InfoPage({ host, onOpenProfile }: { host: GameHost; onOpenProfile: (userId: string) => void }) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const { detail } = host;
  const [saving, setSaving] = useState(false);
  const tool = host.category === 'tool';
  const description = detail ? pickLocalized(detail.description, i18n.language) : null;

  const like = () =>
    requireSignIn(() => {
      if (!detail) return;
      setSaving(true);
      void setGameLike(detail.id, !detail.liked)
        .then(host.refetchDetail)
        .catch(() => {})
        .finally(() => setSaving(false));
    });

  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        {detail?.cover ? <AppImage source={detail.cover.source} style={styles.thumb} contentFit="cover" /> : <View style={styles.thumb} />}
        <View style={styles.headText}>
          <Text style={styles.title} numberOfLines={2}>
            {host.title}
          </Text>
          <View style={styles.badges}>
            <Text style={styles.badge}>{tool ? t('games.detail.thirdPartyTool') : t('games.detail.thirdParty')}</Text>
            {host.session?.env === 'preview' ? <Text style={styles.badge}>{t('games.player.preview')}</Text> : null}
          </View>
          {detail ? (
            <Text style={styles.meta}>
              {genreText(detail.category, detail.genre)} ·{' '}
              {tool ? t('games.detail.uses', { count: detail.playCount }) : t('games.detail.plays', { count: detail.playCount })}
            </Text>
          ) : null}
        </View>
      </View>

      {detail ? (
        <View style={styles.authorRow}>
          {detail.author ? (
            <CustomPressable accessibilityRole="button" onPress={() => onOpenProfile(detail.author!.id)} style={styles.author}>
              <Avatar source={detail.author.avatarUrl ? { uri: detail.author.avatarUrl } : null} size="smallPlus" seed={detail.author.id} />
              <Text style={styles.authorName} numberOfLines={1}>
                {detail.author.name || detail.author.username || ''}
              </Text>
            </CustomPressable>
          ) : (
            <View style={styles.flex} />
          )}
          <Button
            size="small"
            variant={detail.liked ? 'primary' : 'secondary'}
            text={(detail.liked ? '♥ ' : '♡ ') + detail.likes}
            disabled={saving}
            onPress={like}
          />
        </View>
      ) : null}

      {description ? <Text style={styles.text}>{description}</Text> : null}

      {detail && detail.screenshots.length > 0 ? (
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

      {detail?.releaseNotes ? (
        <View style={styles.notes}>
          <Text style={styles.sectionTitle}>{t('games.actions.notes')}</Text>
          <Text style={styles.text}>{detail.releaseNotes}</Text>
        </View>
      ) : null}
      {!detail && host.session?.env !== 'preview' ? <LogoSpinner size={24} tintColor={theme.colors.textTertiary} /> : null}
    </ScrollView>
  );
}

/** 排行榜页 */
function BoardPage({ host, onOpenProfile }: { host: GameHost; onOpenProfile: (userId: string) => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { board, session } = host;
  const boards = session?.manifest.leaderboards ?? [];
  const format = boards.find((b) => b.id === board?.id)?.format;

  return (
    <View style={styles.page}>
      {boards.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {boards.map((b) => (
            <FilterChip key={b.id} label={b.id} selected={board?.id === b.id} onPress={() => host.openBoard(b.id, board?.following ?? false)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.chips}>
        {[false, true].map((following) => (
          <FilterChip
            key={String(following)}
            label={following ? t('games.player.following') : t('games.player.global')}
            selected={(board?.following ?? false) === following}
            onPress={() => board && host.openBoard(board.id, following)}
          />
        ))}
      </View>
      {board == null || board.loading ? (
        <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
      ) : (board.data?.entries.length ?? 0) === 0 ? (
        <Text style={styles.note}>{t('games.player.emptyBoard')}</Text>
      ) : (
        <ScrollView style={styles.flex}>
          {board.data!.entries.map((e) => (
            <CustomPressable
              key={`${e.rank}-${e.playerId}`}
              accessibilityRole="button"
              disabled={!e.userId}
              onPress={() => e.userId && onOpenProfile(e.userId)}
              style={[styles.row, e.me ? styles.rowMe : null]}
            >
              <Text style={styles.rank}>{e.rank}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {e.nickname ?? t('games.player.guest', { tag: e.guestTag ?? '' })}
              </Text>
              <Text style={styles.value}>{formatGameScore(e.value, format)}</Text>
            </CustomPressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** 给了 on 就是开关，只点右边那个 */
function ActionRow({ icon, label, onPress, danger, on }: { icon: ReactNode; label: string; onPress: () => void; danger?: boolean; on?: boolean }) {
  if (on !== undefined) {
    return (
      <View style={styles.action}>
        {icon}
        <Text style={styles.actionText}>{label}</Text>
        <AppSwitch value={on} onValueChange={onPress} accessibilityLabel={label} />
      </View>
    );
  }
  return (
    <CustomPressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      {icon}
      <Text style={[styles.actionText, danger ? styles.danger : null]}>{label}</Text>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  body: { flex: 1 },
  pager: { flex: 1 },
  page: { flexGrow: 1, gap: theme.spacing.sm, padding: theme.spacing.md },
  head: { flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard },
  headText: { flex: 1, gap: theme.spacing.xxs },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  badges: { flexDirection: 'row', gap: theme.spacing.xxs },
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
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  authorName: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary, flexShrink: 1 },
  text: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  shots: { gap: theme.spacing.xs },
  shot: { height: SHOT_HEIGHT, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceCard },
  notes: { gap: theme.spacing.xxs },
  sectionTitle: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  note: { ...theme.typography.subtext1, color: theme.colors.textTertiary, textAlign: 'center', paddingVertical: theme.spacing.lg },
  chips: { flexDirection: 'row', gap: theme.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.xs, paddingHorizontal: theme.spacing.xs },
  rowMe: { backgroundColor: theme.colors.surfaceCard, borderRadius: theme.borderRadius.sm },
  rank: { ...theme.typography.subtext1Medium, color: theme.colors.textTertiary, width: 28 },
  name: { ...theme.typography.subtext1, color: theme.colors.textPrimary, flex: 1 },
  value: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  action: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.sm },
  actionText: { ...theme.typography.subtext1, color: theme.colors.textPrimary, flex: 1 },
  danger: { color: theme.colors.danger },
}));
