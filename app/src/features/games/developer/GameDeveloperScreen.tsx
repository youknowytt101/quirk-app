/**
 * 开发者后台：我的游戏和工具（2026-12-19，docs/GAME_PUBLISHING.md 第 2 节、2.2；本版自有，参考版没有）。路由 GameDeveloper，网页版地址 /developer。
 * 游戏 / 工具由用户自己做（任何引擎、工具、AI），按公开的打包规范（uniiapp.com/games/spec）打包后在这里上传或贴链接。
 * 2026-12-20 用户指出原来的排版不合项目设计语言，改成设置页的分组列表（版式见 devUi.tsx）；同日加工具（和游戏共用一套平台，category 区分）。
 * - 列表：打包规范一行；「游戏和工具」一组（图标、名字、地址 · 最新版本、状态，点进 GameDeveloperGame），末行「新建」；底下存储用量和额度
 * - 新建（同一页切换，顶栏标题换成「新建」、右上角「创建」）：类别（游戏 / 工具）、标题、地址（slug → <slug>.quirkygames.fun，上架后不能改）、类型
 * - 连着命令行的多一组「命令行」（2026-12-27，quirk login）：哪几台电脑，点了断开
 * - 超级管理员多一组「游戏仓库」（2026-12-27）：交上来的游戏在那里审，右边是几个等审；侧边栏里也有
 * 要登录：没登录先弹登录。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { GAME_SPEC_URL, gameSiteHost } from '@quirk/core/links';
import { createGame, disconnectCommandLine, useCommandLines, useMyGames, type DevGame, type GameCategory } from '@quirk/data/queries/gamesQueries';
import { useGameRepository, useIsSuperAdmin } from '@quirk/data/queries/superAdminQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { appAlert } from '../../../components/AppAlert';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { SettingsGroup, SettingsGroupTitle, SettingsNote, SettingsRow } from '../../../components/SettingsGroup';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { PlusIcon } from '../../../components/icons/AppIcons';
import { BookOpenIcon, BoxIcon, Gamepad2Icon, TerminalIcon, WrenchIcon } from '../../../components/icons';
import { openSignIn } from '../../../navigation/requireSignIn';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { useToastStore } from '../../../state/toastStore';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';
import { SettingsInput } from '../../../components/SettingsInput';
import { SettingsSheet } from '../../settings/SettingsSheet';
import { devStyles } from './devUi';
import { formatBytes, gameErrorText, genresOf, genreText } from './gameDevText';

type Nav = { goBack: () => void; navigate: (route: string, params?: object) => void };

const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

/** 标题 → 建议的地址：转小写、非字母数字换成 -，截到 30 */
const suggestSlug = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/, '');

/** 列表行左边：有图标放图标，没有放类别图标 */
function ProjectThumb({ category, url }: { category: GameCategory; url: string | null | undefined }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.thumb}>
      {url ? (
        <AppImage source={{ uri: url }} style={styles.thumbImage} contentFit="cover" />
      ) : category === 'tool' ? (
        <WrenchIcon size={20} color={theme.colors.textTertiary} />
      ) : (
        <Gamepad2Icon size={20} color={theme.colors.textTertiary} />
      )}
    </View>
  );
}

export function GameDeveloperScreen({ navigation }: { navigation: Nav }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const { games, storage, loading, error, refetch } = useMyGames(signedIn);
  const isAdmin = useIsSuperAdmin(signedIn);
  const waiting = useGameRepository(isAdmin).games.filter((g) => g.state === 'pending').length;

  const [creating, setCreating] = useState(false);
  const [category, setCategory] = useState<GameCategory>('game');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [genre, setGenre] = useState<string>('arcade');
  const [sheet, setSheet] = useState<'category' | 'genre' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn) openSignIn();
  }, [signedIn]);

  const resetForm = () => {
    setCreating(false);
    setCategory('game');
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setGenre('arcade');
  };

  const submit = async () => {
    const s = slug.trim();
    if (!title.trim() || !SLUG.test(s) || s.includes('--')) {
      useToastStore.getState().showError({ text: t('games.developer.errors.GAME_SLUG_INVALID') });
      return;
    }
    setBusy(true);
    try {
      const g = await createGame({ title: title.trim(), slug: s, genre, category });
      resetForm();
      refetch();
      navigation.navigate('GameDeveloperGame', { gameId: g.id });
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const canCreate = storage == null || storage.games < storage.gamesLimit;
  const valid = title.trim().length > 0 && SLUG.test(slug.trim()) && !slug.includes('--');

  return (
    <SafeAreaView style={devStyles.container}>
      <ScreenHeader
        embedded
        title={creating ? t('games.developer.newProject') : t('games.developer.title')}
        onBack={creating ? resetForm : navigation.goBack}
        actions={
          creating ? (
            <Button
              text={t('games.developer.create')}
              variant="sheetFilled"
              fitContent
              loading={busy}
              disabled={busy || !valid}
              onPress={() => void submit()}
            />
          ) : undefined
        }
      />
      <ScrollView style={devStyles.flex} contentContainerStyle={devStyles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {creating ? (
          <>
            <SettingsInput label={t('games.developer.categoryLabel')} value={t(`games.developer.category.${category}`)} onPress={() => setSheet('category')} />
            <SettingsInput
              label={t('games.developer.titleLabel')}
              value={title}
              maxLength={60}
              onChangeText={(v) => {
                setTitle(v);
                if (!slugTouched) setSlug(suggestSlug(v));
              }}
            />
            <SettingsInput
              label={t('games.developer.slugLabel')}
              value={slug}
              maxLength={30}
              autoCapitalize="none"
              placeholder="my-project"
              onChangeText={(v) => {
                setSlugTouched(true);
                setSlug(v.toLowerCase());
              }}
            />
            <SettingsNote>{t('games.developer.slugHint')}</SettingsNote>
            <SettingsInput label={t('games.developer.genreLabel')} value={genreText(category, genre)} onPress={() => setSheet('genre')} />
          </>
        ) : (
          <>
            <Text style={devStyles.intro}>{t('games.developer.intro')}</Text>
            <SettingsGroupTitle title={t('games.developer.guide')} />
            <SettingsGroup>
              <SettingsRow
                icon={<BookOpenIcon size={24} color={theme.colors.textPrimary} />}
                title={t('games.developer.spec')}
                onPress={() => void openInAppBrowser(GAME_SPEC_URL)}
              />
            </SettingsGroup>

            {isAdmin ? (
              <>
                <SettingsGroupTitle title={t('games.repository.title')} />
                <SettingsGroup>
                  <SettingsRow
                    icon={<BoxIcon size={24} color={theme.colors.textPrimary} />}
                    title={t('games.repository.entry')}
                    value={waiting > 0 ? t('games.repository.waiting', { count: waiting }) : null}
                    tone="primary"
                    onPress={() => navigation.navigate('GameRepository')}
                  />
                </SettingsGroup>
              </>
            ) : null}

            <SettingsGroupTitle title={t('games.developer.myProjects')} />
            {!signedIn ? (
              <SettingsGroup>
                <SettingsRow title={t('games.player.login')} onPress={() => openSignIn()} />
              </SettingsGroup>
            ) : loading ? (
              <View style={devStyles.center}>
                <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
              </View>
            ) : error ? (
              <SettingsGroup>
                <SettingsRow title={t('games.player.retry')} onPress={refetch} />
              </SettingsGroup>
            ) : (
              <>
                <SettingsGroup>
                  {games.map((g) => (
                    <ProjectRow key={g.id} game={g} onPress={() => navigation.navigate('GameDeveloperGame', { gameId: g.id })} />
                  ))}
                  {canCreate ? (
                    <SettingsRow
                      icon={
                        <View style={styles.thumb}>
                          <PlusIcon size={20} color={theme.colors.textPrimary} />
                        </View>
                      }
                      title={t('games.developer.newProject')}
                      subtitle={games.length === 0 ? t('games.developer.empty') : null}
                      onPress={() => setCreating(true)}
                    />
                  ) : null}
                </SettingsGroup>
                {storage ? (
                  <SettingsNote>
                    {t('games.developer.storage', { used: formatBytes(storage.usedBytes), limit: formatBytes(storage.limitBytes) })} ·{' '}
                    {t('games.developer.gamesCount', { count: storage.games, limit: storage.gamesLimit })}
                  </SettingsNote>
                ) : null}
              </>
            )}
            <CommandLines signedIn={signedIn} />
          </>
        )}
      </ScrollView>
      <SettingsSheet
        visible={sheet === 'category'}
        title={t('games.developer.categoryLabel')}
        options={(['game', 'tool'] as const).map((c) => ({ value: c, label: t(`games.developer.category.${c}`) }))}
        value={category}
        onSelect={(c) => {
          setCategory(c);
          // 换类别时类型换成那一类的第一个（两类的类型键不通用）
          if (!genresOf(c).includes(genre)) setGenre(genresOf(c)[0]!);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <SettingsSheet
        visible={sheet === 'genre'}
        title={t('games.developer.genreLabel')}
        options={genresOf(category).map((g) => ({ value: g, label: genreText(category, g) }))}
        value={genre}
        onSelect={(g) => {
          setGenre(g);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}

/** 连着我账号的命令行（quirk login）；一台都没有就不显示 */
function CommandLines({ signedIn }: { signedIn: boolean }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { lines, refetch } = useCommandLines(signedIn);
  const disconnect = (id: string, device: string) =>
    appAlert(t('games.commandLine.disconnectConfirm', { device }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('games.commandLine.disconnect'),
        style: 'destructive',
        onPress: () =>
          void disconnectCommandLine(id)
            .then(refetch)
            .catch((e: unknown) => useToastStore.getState().showError({ text: gameErrorText(e) })),
      },
    ]);
  if (lines.length === 0) return null;
  return (
    <>
      <SettingsGroupTitle title={t('games.commandLine.title')} />
      <SettingsGroup>
        {lines.map((l) => (
          <SettingsRow
            key={l.id}
            icon={<TerminalIcon size={24} color={theme.colors.textPrimary} />}
            title={l.device}
            subtitle={new Date(l.lastUsedAt ?? l.createdAt).toLocaleDateString()}
            value={t('games.commandLine.disconnect')}
            showChevron={false}
            onPress={() => disconnect(l.id, l.device)}
          />
        ))}
      </SettingsGroup>
    </>
  );
}

function ProjectRow({ game, onPress }: { game: DevGame; onPress: () => void }) {
  const { t } = useTranslation();
  const latest = game.versions[0];
  const status = t(`games.developer.status.${game.status}`, { defaultValue: game.status });
  return (
    <SettingsRow
      icon={<ProjectThumb category={game.category} url={game.listing.icon?.url} />}
      title={game.listing.title}
      subtitle={`${gameSiteHost(game.slug)}${latest ? ` · #${latest.seq} ${t(`games.developer.versionStatus.${latest.status}`, { defaultValue: latest.status })}` : ''}`}
      value={status}
      tone={game.status === 'suspended' || game.status === 'removed' ? 'alert' : 'muted'}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  thumb: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  thumbImage: { width: 40, height: 40 },
}));
