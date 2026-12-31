/**
 * 开发者后台的一个游戏 / 工具（2026-12-19，docs/GAME_PUBLISHING.md 第 2 节、2.2、8.1～8.4；本版自有，参考版没有）。路由 GameDeveloperGame { gameId }，网页版 /developer/<id>。
 * 2026-12-20 照设置页的分组列表重排（版式见 devUi.tsx）：
 * - 概况一组：状态（暂停 / 下架标红，下面写原因）、地址、游玩次数
 * - 资料：图标（方图，必须有，2026-12-27）和封面（同编辑合集页：居中缩略图 + 下面「更换…」）、标题、类型（点开选）、简介（当前界面语言那一条，别的语言原样保留）；
 *   改了右上角出「保存」。上过架的改了，图片扫完自动换上
 * - 新版本一组：传 .zip / .html（网页版、新安装包；老安装包没有选文件的原生模块，提示去网页版）、贴链接（直接的 zip / html、GitHub）导入
 * - 版本一组：每个版本一块：序号 · 状态 · 正式、时间；检查报告（规则、文件、行号、说明）、审核结果；预览 / 送审 / 删除。第一次上架由人工审，以后的更新自动换上，换下来的老版本平台会删掉
 * 有版本在检查 / 审核中时每 3 秒刷新一次。
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { GAMES_WEB_URL_BASE } from '@quirk/core/links';
import {
  deleteGameVersion,
  formatGameScore,
  importGameVersion,
  manageGame,
  submitGameVersion,
  updateGameListing,
  uploadGameImage,
  uploadGameVersion,
  useGameDashboard,
  useMyGame,
  type DevGame,
  type DevGameVersion,
} from '@quirk/data/queries/gamesQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { SettingsGroup, SettingsGroupTitle, SettingsNote, SettingsRow } from '../../../components/SettingsGroup';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { appAlert } from '../../../components/AppAlert';
import { AppImage } from '../../../components/AppImage';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { UploadIcon } from '../../../components/icons';
import { openSignIn } from '../../../navigation/requireSignIn';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { useToastStore } from '../../../state/toastStore';
import { SettingsInput } from '../../../components/SettingsInput';
import { SettingsSheet } from '../../settings/SettingsSheet';
import { devStyles } from './devUi';
import { formatBytes, gameErrorText, genresOf, genreText } from './gameDevText';
import { CAN_PICK_PACKAGE, pickCover, pickPackage } from './pickFiles';

type Nav = { goBack: () => void; navigate: (route: string, params?: object) => void };

const POLL_MS = 3000;
const PREVIEWABLE = new Set(['ready', 'in_review', 'rejected', 'approved']);
const DELETABLE = new Set(['check_failed', 'ready', 'rejected', 'approved']);

type ListingImage = 'icon' | 'cover';
type ListingForm = { title: string; genre: string; description: string };

export function GameDeveloperGameScreen({ navigation, route }: { navigation: Nav; route: { params: { gameId: string } } }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const { game, loading, missing, error, refetch } = useMyGame(signedIn ? route.params.gameId : null);

  // 没登录直接打开 /developer/<id>：先登录（同开发者后台首页）
  useEffect(() => {
    if (!signedIn) openSignIn();
  }, [signedIn]);

  const busyVersions = game?.versions.some((v) => v.status === 'checking' || v.status === 'in_review') ?? false;
  useEffect(() => {
    if (!busyVersions) return;
    const timer = setInterval(refetch, POLL_MS);
    return () => clearInterval(timer);
  }, [busyVersions, refetch]);

  return (
    <SafeAreaView style={devStyles.container}>
      {loading || !signedIn ? (
        <>
          <ScreenHeader embedded title={t('games.developer.title')} onBack={navigation.goBack} />
          <View style={devStyles.center}>
            <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
          </View>
        </>
      ) : missing || error || !game ? (
        <>
          <ScreenHeader embedded title={t('games.developer.title')} onBack={navigation.goBack} />
          <SettingsNote>{error ? t('errors.pleaseTryAgain') : t('games.detail.missing')}</SettingsNote>
        </>
      ) : (
        // 资料从服务端变了（缓存后网络回来、AI 改过、审核过）就按新资料重置表单，免得拿旧值覆盖
        <GameEditor key={listingKey(game)} game={game} navigation={navigation} refetch={refetch} />
      )}
    </SafeAreaView>
  );
}

function listingKey(game: DevGame): string {
  const b = game.pendingListing ?? game.listing;
  return JSON.stringify([b.title, b.genre, b.description, b.icon?.key ?? null, b.cover?.key ?? null]);
}

function GameEditor({ game, navigation, refetch }: { game: DevGame; navigation: Nav; refetch: () => void }) {
  const { t, i18n } = useTranslation();
  const base = game.pendingListing ?? game.listing;
  const lang = i18n.language;
  const current = base.description.find((d) => d.lang === lang) ?? base.description.find((d) => d.lang.split('-')[0] === lang.split('-')[0]);
  const initial: ListingForm = { title: base.title, genre: base.genre, description: current?.text ?? '' };
  const [form, setForm] = useState<ListingForm>(initial);
  const [images, setImages] = useState<Partial<Record<ListingImage, { uploadId: string; preview: string }>>>({});
  const [imageBusy, setImageBusy] = useState<ListingImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [genreSheet, setGenreSheet] = useState(false);

  const dirty =
    images.icon != null || images.cover != null || form.title !== initial.title || form.genre !== initial.genre || form.description !== initial.description;

  const chooseImage = async (kind: ListingImage) => {
    const file = await pickCover();
    if (file == null) return;
    setImageBusy(kind);
    try {
      const picked = { uploadId: await uploadGameImage(file.uri), preview: file.uri };
      setImages((all) => ({ ...all, [kind]: picked }));
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setImageBusy(null);
    }
  };

  const save = async () => {
    const langKey = current?.lang ?? lang;
    const others = base.description.filter((d) => d.lang !== langKey);
    const text = form.description.trim();
    setSaving(true);
    try {
      await updateGameListing({
        gameId: game.id,
        title: form.title.trim(),
        genre: form.genre,
        description: text ? [...others, { lang: langKey, text }] : others,
        ...(images.icon ? { icon: { uploadId: images.icon.uploadId } } : {}),
        ...(images.cover ? { cover: { uploadId: images.cover.uploadId } } : {}),
      });
      useToastStore.getState().showSuccess({ text: t('games.developer.saved') });
      refetch();
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const statusAlert = game.status === 'suspended' || game.status === 'removed';
  return (
    <>
      <ScreenHeader
        embedded
        title={base.title}
        onBack={navigation.goBack}
        actions={
          dirty ? (
            <Button
              text={t('games.developer.save')}
              variant="sheetFilled"
              fitContent
              loading={saving}
              disabled={saving || imageBusy != null || !form.title.trim()}
              onPress={() => void save()}
            />
          ) : undefined
        }
      />
      <ScrollView style={devStyles.flex} contentContainerStyle={devStyles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <SettingsGroupTitle title={t('games.developer.overview')} />
        <SettingsGroup>
          <SettingsRow
            title={t('games.developer.statusLabel')}
            value={t(`games.developer.status.${game.status}`, { defaultValue: game.status })}
            tone={statusAlert ? 'alert' : 'muted'}
          />
          <SettingsRow title={t('games.developer.slugLabel')} value={game.siteUrl.replace(/^https:\/\//, '')} />
          <SettingsRow title={t('games.developer.playsLabel')} value={String(game.playCount)} />
        </SettingsGroup>
        <DashboardPanel game={game} />
        {game.statusReason ? <SettingsNote tone={statusAlert ? 'alert' : 'muted'}>{game.statusReason}</SettingsNote> : null}

        <SettingsGroupTitle title={t('games.developer.listing')} />
        {game.pendingListingInReview ? <SettingsNote>{t('games.developer.pendingReview')}</SettingsNote> : null}
        {game.listingReview?.verdict === 'reject' ? (
          <SettingsNote tone="alert">
            {t('games.developer.listingRejected')} {game.listingReview.reasons.map((r) => r.detail).join('; ')}
          </SettingsNote>
        ) : null}
        <View style={styles.images}>
          {(['icon', 'cover'] as const).map((kind) => {
            const url = images[kind]?.preview ?? base[kind]?.url ?? null;
            const label = kind === 'icon' ? (url ? 'changeIcon' : 'chooseIcon') : url ? 'changeCover' : 'chooseCover';
            return (
              <CustomPressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={t(`games.developer.${label}`)}
                onPress={() => void chooseImage(kind)}
                disabled={imageBusy != null}
                style={styles.imageBlock}
              >
                <View style={[styles.image, styles[kind]]}>
                  {url ? <AppImage source={{ uri: url }} style={styles[kind]} contentFit="cover" /> : null}
                  {imageBusy === kind ? <LogoSpinner size={24} style={styles.imageSpinner} /> : null}
                </View>
                <Text style={styles.changeImage}>{t(`games.developer.${label}`)}</Text>
              </CustomPressable>
            );
          })}
        </View>
        <SettingsNote>{t('games.developer.iconHint')}</SettingsNote>
        <SettingsInput label={t('games.developer.titleLabel')} value={form.title} maxLength={60} onChangeText={(title) => setForm((f) => ({ ...f, title }))} />
        <SettingsInput label={t('games.developer.genreLabel')} value={genreText(game.category, form.genre)} onPress={() => setGenreSheet(true)} />
        <SettingsInput
          label={t('games.developer.descriptionLabel')}
          value={form.description}
          maxLength={2000}
          multiline
          onChangeText={(description) => setForm((f) => ({ ...f, description }))}
        />

        <UploadSection game={game} onAdded={refetch} />

        <SettingsGroupTitle title={t('games.developer.versions')} />
        {game.versions.length === 0 ? (
          <SettingsGroup>
            <SettingsRow title={t('games.developer.noVersions')} />
          </SettingsGroup>
        ) : (
          <SettingsGroup>
            {game.versions.map((v) => (
              <VersionBlock key={v.id} game={game} version={v} navigation={navigation} onChanged={refetch} />
            ))}
          </SettingsGroup>
        )}
      </ScrollView>
      <SettingsSheet
        visible={genreSheet}
        title={t('games.developer.genreLabel')}
        options={genresOf(game.category).map((g) => ({ value: g, label: genreText(game.category, g) }))}
        value={form.genre}
        onSelect={(genre) => {
          setForm((f) => ({ ...f, genre }));
          setGenreSheet(false);
        }}
        onClose={() => setGenreSheet(false)}
      />
    </>
  );
}

function DashboardPanel({ game }: { game: DevGame }) {
  const { t } = useTranslation();
  const { data, refresh, error } = useGameDashboard(game.id);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, expand] = useState(false);
  const run = (op: 'ADD' | 'REMOVE' | 'DELETE' | 'CLEAR', target: string, id?: string | null) => {
    const act = () => {
      setBusy(true);
      void manageGame(game.id, op, target, id)
        .then(() => {
          setName('');
          refresh();
        })
        .catch((e) => useToastStore.getState().showError({ text: gameErrorText(e) }))
        .finally(() => setBusy(false));
    };
    if (op === 'ADD') act();
    else
      appAlert((op === 'CLEAR' ? t('games.actions.clear') : t('games.developer.delete')) + ' · ' + target, undefined, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('games.developer.delete'), style: 'destructive', onPress: act },
      ]);
  };
  // 刷新失败时已有的数据照常显示（刚加 / 删完刷新失败，不要看起来像操作失败）
  if (!data) return error ? <SettingsNote tone="alert">{t('errors.pleaseTryAgain')}</SettingsNote> : <LogoSpinner size={24} />;
  return (
    <>
      <SettingsGroupTitle title={t('games.actions.stats')} />
      <SettingsGroup>
        <SettingsRow title={t('games.developer.playsLabel')} value={String(data.plays)} />
        <SettingsRow title={t('games.actions.players')} value={String(data.players)} />
        <SettingsRow title={t('games.actions.duration')} value={formatGameScore(data.avgMs, 'time')} />
        <SettingsRow title={t('games.actions.retention')} value={data.retention == null ? '—' : data.retention + '%'} />
        <SettingsRow title={t('games.actions.like')} value={String(data.likes)} />
        <SettingsRow title={t('games.player.leaderboard')} value={expanded ? '−' : '+'} onPress={() => expand(!expanded)} />
      </SettingsGroup>
      {expanded ? (
        <SettingsGroup>
          {data.scores.length === 0 ? <SettingsNote>{t('games.player.emptyBoard')}</SettingsNote> : null}
          {[...new Set(data.scores.map((s) => s.board))].map((board) => (
            <SettingsRow key={board} title={t('games.actions.clear') + ' · ' + board} onPress={busy ? undefined : () => run('CLEAR', board)} />
          ))}
          {data.scores.map((s, i) => (
            <SettingsRow
              key={`${s.board}-${s.playId ?? i}`}
              title={s.board + ' · ' + (s.username ?? '—') + ' · ' + formatGameScore(s.value, s.format)}
              value={t('games.developer.delete')}
              onPress={!busy && s.playId ? () => run('DELETE', s.board, s.playId) : undefined}
            />
          ))}
        </SettingsGroup>
      ) : null}
      <SettingsGroupTitle title={t('games.actions.testers')} />
      <SettingsInput
        label={t('games.actions.testerName')}
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        rightIcon={<Button text={t('games.actions.add')} size="small" fitContent disabled={busy || !name.trim()} onPress={() => run('ADD', name.trim())} />}
      />
      <SettingsNote>
        <Text selectable>{GAMES_WEB_URL_BASE + game.slug + '/play?preview=1&gameId=' + game.id}</Text>
      </SettingsNote>
      <SettingsGroup>
        {data.testers.map((n) => (
          <SettingsRow key={n} title={'@' + n} value={t('games.developer.delete')} onPress={busy ? undefined : () => run('REMOVE', n)} />
        ))}
      </SettingsGroup>
    </>
  );
}
function UploadSection({ game, onAdded }: { game: DevGame; onAdded: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<'file' | 'link' | null>(null);

  const run = async (kind: 'file' | 'link', job: () => Promise<DevGameVersion>) => {
    setBusy(kind);
    try {
      await job();
      if (kind === 'link') setLink('');
      onAdded();
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const upload = async () => {
    const file = await pickPackage();
    if (file) await run('file', () => uploadGameVersion(game.id, file.uri, file.name));
  };

  if (game.status === 'removed') return null;
  const linkOk = /^https:\/\/\S+$/i.test(link.trim());
  return (
    <>
      <SettingsGroupTitle title={t('games.developer.newVersion')} />
      <SettingsGroup>
        <SettingsRow
          icon={busy === 'file' ? <LogoSpinner size={20} tintColor={theme.colors.textPrimary} /> : <UploadIcon size={24} color={theme.colors.textPrimary} />}
          title={busy === 'file' ? t('games.developer.uploading') : t('games.developer.uploadFile')}
          subtitle={CAN_PICK_PACKAGE ? t('games.developer.uploadHint') : t('games.developer.uploadNeedsUpdate')}
          onPress={CAN_PICK_PACKAGE && busy == null ? () => void upload() : undefined}
          showChevron={CAN_PICK_PACKAGE}
        />
      </SettingsGroup>
      <SettingsInput
        label={t('games.developer.linkLabel')}
        value={link}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://github.com/you/your-project"
        onChangeText={setLink}
        rightIcon={
          <Button
            text={t('games.developer.import')}
            size="small"
            variant="sheetFilled"
            fitContent
            loading={busy === 'link'}
            disabled={busy != null || !linkOk}
            onPress={() => void run('link', () => importGameVersion(game.id, link.trim()))}
          />
        }
      />
    </>
  );
}

function VersionBlock({ game, version: v, navigation, onChanged }: { game: DevGame; version: DevGameVersion; navigation: Nav; onChanged: () => void }) {
  const { t } = useTranslation();
  const hasProblems = v.status === 'check_failed' || v.status === 'rejected';
  const [open, setOpen] = useState(hasProblems);
  const [busy, setBusy] = useState(false);
  // 检查中轮询到没通过 / 被拒：自动展开问题列表
  useEffect(() => {
    if (hasProblems) setOpen(true);
  }, [hasProblems]);
  const [notes, setNotes] = useState('');
  const live = game.liveVersion?.id === v.id;
  const report = v.checkReport;
  const reasons = useMemo(() => v.review?.verdict?.reasons ?? [], [v.review]);
  const issues = report?.issues ?? [];

  const act = async (job: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await job();
      onChanged();
    } catch (e) {
      useToastStore.getState().showError({ text: gameErrorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const summary = report
    ? [
        report.ok ? t('games.developer.checkOk') : t('games.developer.issues', { count: issues.filter((i) => i.level === 'error').length }),
        t('games.developer.files', { count: report.fileCount, size: formatBytes(report.totalBytes) }),
        t('games.developer.firstLoad', { size: formatBytes(report.firstLoadBytes) }),
        ...(report.usesSdk ? ['SDK'] : []),
      ].join(' · ')
    : v.status === 'checking'
      ? t('games.developer.checking')
      : null;

  const actions = [
    PREVIEWABLE.has(v.status) ? (
      <Button
        key="preview"
        text={t('games.developer.preview')}
        size="small"
        variant="secondary"
        fitContent
        onPress={() => navigation.navigate('GamePlay', { gameId: game.id, slug: game.slug, preview: '1', v: v.id })}
      />
    ) : null,
    v.status === 'ready' ? (
      <Button
        key="submit"
        text={t('games.developer.submit')}
        size="small"
        fitContent
        disabled={busy}
        onPress={() => void act(() => submitGameVersion(v.id, notes))}
      />
    ) : null,
    DELETABLE.has(v.status) && !live ? (
      <Button
        key="delete"
        text={t('games.developer.delete')}
        size="small"
        variant="destructive"
        fitContent
        disabled={busy}
        onPress={() =>
          appAlert(t('games.developer.deleteConfirm', { seq: v.seq }), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('games.developer.delete'), style: 'destructive', onPress: () => void act(() => deleteGameVersion(v.id)) },
          ])
        }
      />
    ) : null,
  ].filter(Boolean);

  return (
    <View style={styles.version}>
      {v.status === 'ready' ? <SettingsInput label={t('games.actions.notes')} value={notes} onChangeText={setNotes} maxLength={1000} /> : null}
      <SettingsRow
        title={`#${v.seq} · ${t(`games.developer.versionStatus.${v.status}`, { defaultValue: v.status })}${live ? ` · ${t('games.developer.live')}` : ''}`}
        subtitle={summary}
        value={new Date(v.createdAt).toLocaleDateString()}
        onPress={issues.length > 0 ? () => setOpen((o) => !o) : undefined}
        showChevron={false}
      />
      {open && issues.length > 0 ? (
        <View style={styles.issues}>
          {issues.map((i, n) => (
            <Text key={n} style={[styles.issue, i.level === 'error' ? styles.issueError : null]}>
              {i.rule}
              {i.file ? ` · ${i.file}${i.line ? `:${i.line}` : ''}` : ''} — {i.message}
            </Text>
          ))}
        </View>
      ) : null}
      {reasons.length > 0 ? (
        <Text style={[styles.issue, styles.issueError, styles.indent]}>
          {t('games.developer.reviewReasons')} {reasons.map((r) => `${r.rule}: ${r.detail}`).join('; ')}
        </Text>
      ) : null}
      {actions.length > 0 ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // 同编辑合集页的封面块（EditClusterScreen coverImageContainer）：图标方的、封面横的，一样高
  images: { flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.xl, marginTop: theme.spacing.md },
  imageBlock: { alignItems: 'center', gap: theme.spacing.sm },
  image: { overflow: 'hidden', backgroundColor: theme.colors.surfaceSheet, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 104, height: 104, borderRadius: theme.borderRadius.xl },
  cover: { width: 184, height: 104, borderRadius: theme.borderRadius.lg },
  imageSpinner: { position: 'absolute' },
  changeImage: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  version: { paddingBottom: theme.spacing.xs },
  issues: { gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
  issue: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  issueError: { color: theme.colors.danger },
  indent: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
}));
