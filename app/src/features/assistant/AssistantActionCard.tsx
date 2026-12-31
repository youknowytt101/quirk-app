/**
 * 【本版新增，2026-12-17】AI 页回答下面的操作卡片（docs/ASSISTANT_PLAN.md 第 9 节，服务端 modules/assistant/actions.ts）。
 * 照桌面端 AI 工具的权限确认：AI 只起草，要用户点了才做（权限设成「始终允许」的组当场做完，卡片显示结果和撤销）。
 *
 * - 发布帖子（create_post）：要发的图（等确认时每张右上角 × 去掉）、链接、标题 / 正文（AI 只在用户要求时才写）、
 *   可见范围药丸（等确认时点了轮换 公开 → 仅互关 → 仅自己）、放进哪个合集
 * - 发布文章（create_article，2026-12-22）：标题和正文都能改，正文是带标记的文字（# 小标题、- 列表、![](img1) 配图），配图右上角 × 去掉
 * - 新建合集（create_collection）：名字、私密药丸（等确认时可切换）、要放进去的元素（等确认时点一下取消勾选）
 * - 加入合集（add_to_collection）：合集名、元素（同上可取消勾选）
 * - 连接（connect_link，2026-12-17；2026-12-22 起只分享网址）：粘贴的地址，照 + 面板「链接」走；确认前 App 读网页预览一起交上去（prepareLinkPreview，
 *   带链接的发布帖子也读）
 * - 采集（collect_author，2026-12-22，只有超级管理员）：把 X 账号加进采集，MODERATION 组，撤不回。以前「连接」也能加，老记录（kind = author）照样显示
 * - 打开页面（open_page）：只有一个按钮
 * - 部署游戏（建游戏 / 导入版本 / 改资料 / 送审、游戏预览）2026-12-30 用户要求去掉，历史对话里还有的不画
 * - 删帖子 / 删账号（delete_posts / delete_account，2026-12-22，只有超级管理员）：MODERATION 组，每次都要确认、没有「始终允许」。
 *   删帖子列出作者和文字、有图的给缩略图（可取消勾选），一天内能撤销；删账号写明不能恢复。做完首页立刻去掉
 * 每种操作的图标、标题、做完显示什么都在 CARDS 里，加新操作先加一条；没登记的不画。
 * 底部按状态：等确认 = 拒绝 / 始终允许 / 允许；失败 = 原因 + 重试（中断的不能重试）；做完 = 查看 + 撤销；拒绝 / 撤销后只显示状态。
 * 执行中的卡片（running / undoing）由 store 定时回查，服务端跑得比客户端 15 秒请求久也能更新到结果。
 * 执行失败是免费门槛（私密合集、收藏上限）时弹「开通 Pro」。发布 / 建合集成功后让自己主页刷新（同 + 面板）。
 * 跳页走全局导航（AI 页是单页标签，没有自己的栈）：元素 / 合集进探索栈，设置页进主栈。
 */
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { DraftThumb } from '../../components/DraftThumb';
import { Button } from '../../components/Button';
import { LogoSpinner } from '../../components/LogoSpinner';
import { AppImage } from '../../components/AppImage';
import { AppTextInput } from '../../components/AppTextInput';
import { CustomPressable } from '../../components/CustomPressable';
import { FolderPlusIcon, SendIcon } from '../../components/icons';
import { AddUserIcon, CheckIcon, LinkIcon, TrashIcon } from '../../components/icons/SvgIcons';
import { toAppError } from '@quirk/data/appError';
import type { AssistantAction } from '@quirk/data/queries/assistantQueries';
import { trackDeletedPosts, trackDeletedUser } from '@quirk/data/state/relationships';
import { decideAssistantActionIn, prepareLinkPreview, undoAssistantActionIn, watchAssistantActionIn } from '@quirk/data/state/assistantStore';
import { navigationRef } from '../../navigation/deepLinking';
import { useToastStore } from '../../state/toastStore';
import { useGlobalCreateFlowStore } from '../create/GlobalCreateFlow';

const THUMB = 64;
/** 同服务端 content/posts.ts 的 BODY_MAX，按码点计数。 */
const BODY_MAX = 1000;
/** 文章（create_article）的标题和正文上限，同服务端 article.ts / actionDefsArticle.ts */
const ARTICLE_TITLE_MAX = 300;
const ARTICLE_BODY_MAX = 20_000;
const VISIBILITIES = ['public', 'mutual', 'private'] as const;
type Visibility = (typeof VISIBILITIES)[number];

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** open_page 认得的页；别的（去掉的游戏预览、开发者后台）不放按钮 */
const OPEN_PAGES = new Set(['element', 'collection', 'my_profile', 'ai_settings', 'ai_permissions']);

/** 跳到 AI 给的页面（AI 页没有自己的栈，走全局导航） */
function openTarget(page: string, id: string | null) {
  if (!navigationRef.isReady()) return;
  if (page === 'element' && id) navigationRef.navigate('Main', { screen: 'Explore', params: { screen: 'ElementsViewer', params: { elementId: id } } });
  else if (page === 'collection' && id) navigationRef.navigate('Main', { screen: 'Explore', params: { screen: 'UserClusterRoot', params: { clusterId: id } } });
  else if (page === 'my_profile') navigationRef.navigate('Main', { screen: 'MainTabs', params: { screen: 'Profile' } });
  else if (page === 'ai_settings') navigationRef.navigate('Main', { screen: 'AssistantSettings' });
  else if (page === 'ai_permissions') navigationRef.navigate('Main', { screen: 'AssistantPermissions' });
}

/** 删帖子 / 删账号的结果同步给首页的流 */
function syncRemoval(action: AssistantAction) {
  const ids = Array.isArray(action.result?.elementIds) ? (action.result.elementIds as string[]) : [];
  if (action.name === 'delete_posts') trackDeletedPosts(ids, action.status === 'done');
  else if (action.name === 'delete_account' && typeof action.args.userId === 'string') trackDeletedUser(action.args.userId);
}

/** 再试也没用的失败（图没了、东西找不到了、中途断了不知道做没做成）：不给「重试」 */
const FINAL_FAILURES = new Set(['ASSISTANT_IMAGE_GONE', 'NOT_FOUND', 'INTERRUPTED', 'COLLECT_FAILED', 'ASSISTANT_NOT_A_LINK']);

/** 失败原因 → 文案 key */
function failureKey(code: string | null): string {
  switch (code) {
    case 'ASSISTANT_IMAGE_GONE':
      return 'assistant.action.failedImageGone';
    case 'INTERRUPTED':
      return 'assistant.action.failedInterrupted';
    case 'NOT_FOUND':
      return 'assistant.action.failedNotFound';
    case 'COLLECT_FAILED':
      return 'assistant.action.failedCollect';
    case 'COLLECT_UNAVAILABLE':
      return 'toast.collectAuthorUnavailable';
    case 'ASSISTANT_NOT_A_LINK':
      return 'assistant.action.failedNotLink';
    default:
      return 'assistant.action.failedGeneric';
  }
}

type CardSpec = {
  Icon: (props: { size: number; color: string }) => ReactNode;
  /** 删除类：图标用警示色 */
  danger?: true;
  /** 标题：文案 key + 参数；count = 还勾着几个 */
  title: (args: Record<string, unknown>, count: number) => [string, Record<string, unknown>?];
  done: string;
};

const CARDS: Record<string, CardSpec> = {
  create_post: { Icon: SendIcon, title: () => ['assistant.action.createPost'], done: 'assistant.action.donePost' },
  create_article: { Icon: SendIcon, title: () => ['assistant.action.createArticle'], done: 'assistant.action.donePost' },
  connect_link: { Icon: LinkIcon, title: () => ['assistant.action.connect'], done: 'assistant.action.donePost' },
  collect_author: {
    Icon: AddUserIcon,
    title: (a) => ['assistant.action.collect', { handle: str(a.handle) ?? '' }],
    done: 'toast.collectAuthorAdded',
  },
  create_collection: {
    Icon: FolderPlusIcon,
    title: (a) => ['assistant.action.createCollection', { name: str(a.name) ?? '' }],
    done: 'assistant.action.doneCollection',
  },
  add_to_collection: {
    Icon: FolderPlusIcon,
    title: (a) => ['assistant.action.addToCollection', { name: str(a.collectionName) ?? '' }],
    done: 'assistant.action.doneAdd',
  },
  delete_posts: { Icon: TrashIcon, danger: true, title: (_a, count) => ['assistant.action.deletePosts', { count }], done: 'assistant.action.doneDelete' },
  delete_account: {
    Icon: TrashIcon,
    danger: true,
    title: (a) => ['assistant.action.deleteAccount', { name: str(a.username) ? `@${str(a.username)}` : (str(a.name) ?? '') }],
    done: 'assistant.action.doneDelete',
  },
};

/** 不是「做完」的状态显示什么（失败的原因见 failureKey） */
const STATUS_TEXT: Record<string, string> = {
  running: 'assistant.action.running',
  undoing: 'assistant.action.running',
  denied: 'assistant.action.denied',
  undone: 'assistant.action.undone',
};

export const AssistantActionCard = memo(function AssistantActionCard({ messageId, action }: { messageId: string; action: AssistantAction }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [busy, setBusy] = useState(false);
  /** 同一帧连点两下：state 还没更新，用 ref 挡 */
  const lock = useRef(false);
  /** 等确认时卡片上的修改 */
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [visibility, setVisibility] = useState<Visibility | null>(null);
  const [isPrivate, setIsPrivate] = useState<boolean | null>(null);
  const [editedBody, setEditedBody] = useState<string | null>(null);
  const [editedTitle, setEditedTitle] = useState<string | null>(null);

  // 服务端的操作还在跑（如添加采集作者）：卡片挂着就一直取到结束；点了按钮（busy）时不抢着写状态
  const watching = action.status === 'running' || action.status === 'undoing';
  useEffect(() => {
    if (busy || !watching) return;
    return watchAssistantActionIn(messageId, action.id);
  }, [busy, messageId, action.id, watching]);

  const a = action.args;
  const pending = action.status === 'pending';
  const editable = pending && !busy;

  if (action.name === 'open_page') {
    const page = str(a.page) ?? '';
    const label = str(a.label);
    // 详情还没取回来 / 不认得的页 / 元素、合集缺 id：不放点了没反应的按钮
    if (!OPEN_PAGES.has(page) || ((page === 'element' || page === 'collection') && !str(a.id))) return null;
    return (
      <Button
        variant="secondary"
        size="small"
        text={label ? t('assistant.action.openNamed', { name: label }) : t(`assistant.action.page.${page}`, { defaultValue: t('assistant.action.open') })}
        onPress={() => openTarget(page, str(a.id))}
        style={styles.openButton}
      />
    );
  }

  // 详情还没取回来（流里只给了 id）
  if (!action.group) {
    return (
      <View style={[styles.card, styles.loadingCard]}>
        <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
      </View>
    );
  }

  const spec = CARDS[action.name];
  if (!spec) return null;

  const isArticle = action.name === 'create_article';
  const isPost = isArticle || action.name === 'create_post';
  const isConnect = action.name === 'connect_link';
  const isDeletePosts = action.name === 'delete_posts';
  const isRemoval = isDeletePosts || action.name === 'delete_account';
  /** 要删的帖子：作者和文字；取消勾选的不列 */
  const targets = isDeletePosts && Array.isArray(a.posts) ? (a.posts as { elementId: string; author?: string | null; text?: string }[]) : [];
  // 卡片上的修改只在等确认时有效：执行以后服务端存的就是改过的参数（图已经去掉了），不能再按旧下标过滤一次
  const visibleImages = action.images.map((img, i) => ({ img, i })).filter(({ i }) => !pending || !removed.has(i));
  const link = isConnect ? str(a.url) : str(a.link);
  // 文章带图也能改文字（正文里 ![](img1) 是配图的位置）
  const editingText = pending && (isArticle || (isPost && a.imageCount === 0 && !link));
  const bodyMax = isArticle ? ARTICLE_BODY_MAX : BODY_MAX;
  const postTitle = (isArticle && pending ? editedTitle : null) ?? str(a.title) ?? '';
  const body = (editingText ? editedBody : null) ?? str(a.body) ?? '';
  const length = editingText ? [...body.trim()].length : 0;
  const invalidBody = editingText && (length === 0 || length > bodyMax);
  const invalidTitle = isArticle && pending && (!postTitle.trim() || [...postTitle.trim()].length > ARTICLE_TITLE_MAX);
  const invalid = invalidBody || invalidTitle;
  const elementIds = Array.isArray(a.elementIds) ? (a.elementIds as string[]) : [];
  const keptElements = pending ? action.elements.filter((e) => !excluded.has(e.id)) : action.elements;
  const currentVisibility: Visibility = visibility ?? VISIBILITIES.find((v) => v === a.visibility) ?? 'public';
  const currentPrivate = isPrivate ?? a.isPrivate === true;

  const edits = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    // 失败后重试：服务端已经存了上次改过的参数，不再发一遍
    if (!pending) return out;
    if (editingText && editedBody !== null) out.body = editedBody;
    if (isArticle && editedTitle !== null) out.title = editedTitle;
    if (removed.size > 0) out.removeImages = [...removed];
    if (visibility && visibility !== a.visibility) out.visibility = visibility;
    if (isPrivate != null && isPrivate !== (a.isPrivate === true)) out.isPrivate = isPrivate;
    if (excluded.size > 0) out.elementIds = elementIds.filter((id) => !excluded.has(id));
    return out;
  };

  const run = async (job: () => Promise<AssistantAction>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = await job();
      if (next.status === 'failed') {
        useToastStore.getState().showError({ text: t(failureKey(next.errorCode)) });
      } else if ((next.status === 'done' || next.status === 'undone') && isRemoval) {
        syncRemoval(next);
      } else if (next.name !== 'collect_author' && (next.status === 'done' || next.status === 'undone')) {
        // 自己主页刷新作品 / 合集（同 + 面板建完）
        useGlobalCreateFlowStore.getState().markCreated();
      }
    } catch (e) {
      const err = toAppError(e);
      useToastStore.getState().showError({ text: err.detail === 'ASSISTANT_ACTION_INVALID' ? t('assistant.action.invalidEdits') : t('errors.pleaseTryAgain') });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const decide = (decision: 'ALLOW' | 'ALWAYS' | 'DENY') =>
    run(async () => {
      let changes: Record<string, unknown> | null = decision === 'DENY' ? null : edits();
      // 只发链接的（连接、带自己话的帖子）：确认时才读网页预览（同 + 面板「链接」）
      if (changes && pending && link && visibleImages.length === 0) changes = { ...changes, preview: await prepareLinkPreview(link) };
      return decideAssistantActionIn(messageId, action.id, decision, changes);
    });
  const undo = () => run(() => undoAssistantActionIn(messageId, action.id));

  const r = action.result ?? {};
  const opensElement = isPost || (isConnect && r.kind === 'post');
  const viewTarget = opensElement ? (Array.isArray(r.elementIds) ? str(r.elementIds[0]) : null) : (str(r.clusterId) ?? str(a.collectionId));
  const view = () => {
    if (viewTarget) openTarget(opensElement ? 'element' : 'collection', viewTarget);
  };

  const [titleKey, titleArgs] = spec.title(a, targets.filter((p) => !excluded.has(p.elementId)).length);
  const title = t(titleKey, titleArgs ?? {});
  /** 加进采集的（采集；以前的「连接」也能加） */
  const doneText = () =>
    action.name === 'collect_author' || r.kind === 'author'
      ? t(r.status === 'existing' ? 'toast.collectAuthorExisting' : 'toast.collectAuthorAdded', { platform: 'X', handle: str(r.handle) ?? '' })
      : t(spec.done);
  const statusLine =
    action.status === 'done'
      ? doneText()
      : action.status === 'failed'
        ? // 采集失败带采集平台给的原因
          [t(failureKey(action.errorCode)), str(r.reason)].filter(Boolean).join(' · ')
        : t(STATUS_TEXT[action.status] ?? 'assistant.action.pending');

  return (
    <View style={[styles.card, action.status === 'denied' || action.status === 'undone' ? styles.cardMuted : null]}>
      <View style={styles.header}>
        <spec.Icon size={20} color={spec.danger ? theme.colors.danger : theme.colors.textPrimary} />
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
      </View>

      {isPost && visibleImages.length > 0 ? (
        <View style={styles.thumbs}>
          {visibleImages.map(({ img, i }) => (
            <DraftThumb
              key={i}
              uri={img.uri}
              size={THUMB}
              accessibilityLabel={t('assistant.removeImage')}
              onRemove={editable && (isArticle || visibleImages.length > 1 || link) ? () => setRemoved((cur) => new Set(cur).add(i)) : undefined}
            />
          ))}
        </View>
      ) : null}
      {targets.map((p) =>
        excluded.has(p.elementId) ? null : (
          <Text key={p.elementId} style={styles.body} numberOfLines={2}>
            {`${p.author ? `@${p.author}  ` : ''}${p.text ?? ''}`}
          </Text>
        ),
      )}
      {action.name === 'delete_account' ? (
        <Text style={styles.body}>
          {`${t('assistant.action.accountPosts', { count: typeof a.posts === 'number' ? a.posts : 0 })}\n${t('profile.deleteUserDescription')}`}
        </Text>
      ) : null}
      {(isPost || isConnect) && link ? (
        <View style={styles.linkRow}>
          <LinkIcon size={16} color={theme.colors.textTertiary} />
          <Text style={styles.meta} numberOfLines={1}>
            {link}
          </Text>
        </View>
      ) : null}
      {isArticle && pending ? (
        <AppTextInput
          testID="assistant.articleTitle"
          accessibilityLabel={t('assistant.articleTitle')}
          placeholder={t('assistant.articleTitle')}
          placeholderTextColor={theme.colors.textTertiary}
          multiline
          editable={editable}
          value={postTitle}
          onChangeText={setEditedTitle}
          style={styles.postTitle}
        />
      ) : isPost && postTitle ? (
        <Text style={styles.postTitle}>{postTitle}</Text>
      ) : null}
      {editingText ? (
        <>
          <AppTextInput
            testID="assistant.postBody"
            accessibilityLabel={t('assistant.publishPost')}
            placeholder={t('assistant.placeholderPost')}
            placeholderTextColor={theme.colors.textTertiary}
            multiline
            editable={editable}
            value={body}
            onChangeText={setEditedBody}
            style={[styles.body, styles.bodyInput]}
          />
          {invalidBody ? (
            <Text style={styles.statusFailed}>
              {length} / {bodyMax}
            </Text>
          ) : null}
        </>
      ) : isPost && body ? (
        <Text style={styles.body} numberOfLines={isArticle ? 8 : undefined}>
          {body}
        </Text>
      ) : null}

      {!isPost && action.elements.length > 0 ? (
        <View style={styles.thumbs}>
          {action.elements.map((e) => {
            const off = excluded.has(e.id);
            return (
              <CustomPressable
                key={e.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !off, disabled: !editable }}
                disabled={!editable || (!off && keptElements.length <= 1 && (action.name === 'add_to_collection' || isDeletePosts))}
                onPress={() =>
                  setExcluded((cur) => {
                    const next = new Set(cur);
                    if (next.has(e.id)) next.delete(e.id);
                    else next.add(e.id);
                    return next;
                  })
                }
                style={[styles.thumbBox, off ? styles.thumbOff : null]}
              >
                <AppImage
                  source={e.url ? { uri: e.url } : null}
                  placeholder={e.blurHash ? { blurhash: e.blurHash } : undefined}
                  style={styles.thumb}
                  contentFit="cover"
                />
                {pending ? (
                  <View style={[styles.check, off ? styles.checkOff : null]}>{off ? null : <CheckIcon size={12} color={theme.colors.onAction} />}</View>
                ) : null}
              </CustomPressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.pills}>
        {isPost ? (
          <CustomPressable
            accessibilityRole="button"
            disabled={!editable}
            onPress={() => setVisibility(VISIBILITIES[(VISIBILITIES.indexOf(currentVisibility) + 1) % VISIBILITIES.length]!)}
            style={styles.pill}
          >
            <Text style={styles.pillLabel}>{t(`assistant.action.visibility.${currentVisibility}`)}</Text>
          </CustomPressable>
        ) : null}
        {isPost && str(a.collectionName) ? (
          <View style={styles.pill}>
            <Text style={styles.pillLabel} numberOfLines={1}>
              {t('assistant.action.intoCollection', { name: str(a.collectionName) })}
            </Text>
          </View>
        ) : null}
        {action.name === 'create_collection' ? (
          <CustomPressable
            accessibilityRole="switch"
            accessibilityState={{ checked: currentPrivate }}
            disabled={!editable}
            onPress={() => setIsPrivate(!currentPrivate)}
            style={styles.pill}
          >
            <Text style={styles.pillLabel}>{currentPrivate ? t('assistant.action.private') : t('assistant.action.public')}</Text>
          </CustomPressable>
        ) : null}
        {!isPost && action.elements.length > 0 ? <Text style={styles.meta}>{t('assistant.action.itemCount', { count: keptElements.length })}</Text> : null}
      </View>

      <Text style={[styles.status, action.status === 'failed' ? styles.statusFailed : null]}>{statusLine}</Text>

      {pending || (action.status === 'failed' && !FINAL_FAILURES.has(action.errorCode ?? '')) ? (
        <View style={styles.buttons}>
          <Button size="small" variant="secondary" text={t('assistant.action.deny')} disabled={busy} onPress={() => void decide('DENY')} />
          {pending && action.group !== 'MODERATION' ? (
            <Button
              size="small"
              variant="secondary"
              text={t('assistant.action.allowAlways')}
              disabled={busy || invalid}
              onPress={() => void decide('ALWAYS')}
            />
          ) : null}
          <Button
            size="small"
            text={pending ? t('assistant.action.allow') : t('assistant.retry')}
            loading={busy}
            disabled={busy || invalid}
            onPress={() => void decide('ALLOW')}
          />
        </View>
      ) : action.status === 'done' ? (
        <View style={styles.buttons}>
          {action.canUndo ? <Button size="small" variant="secondary" text={t('assistant.action.undo')} disabled={busy} onPress={() => void undo()} /> : null}
          {viewTarget ? <Button size="small" text={t('assistant.action.view')} onPress={view} /> : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create((theme) => ({
  card: {
    marginTop: theme.spacing.sm,
    padding: theme.spacing.sm,
    gap: theme.spacing.xs,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
  },
  cardMuted: { opacity: 0.6 },
  loadingCard: { alignItems: 'center', paddingVertical: theme.spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flex: 1 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  thumbBox: { width: THUMB, height: THUMB },
  thumbOff: { opacity: 0.35 },
  thumb: { width: THUMB, height: THUMB, borderRadius: theme.borderRadius.sm, backgroundColor: theme.colors.surfaceCardInner },
  check: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOff: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: theme.colors.onAction },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  postTitle: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  body: { ...theme.typography.subtext1, color: theme.colors.textPrimary },
  bodyInput: { padding: theme.spacing.xs, backgroundColor: theme.colors.surfaceCardInner, borderRadius: theme.borderRadius.sm, textAlignVertical: 'top' },
  meta: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flexShrink: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xs },
  pill: {
    height: 28,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCardInner,
    justifyContent: 'center',
    maxWidth: 220,
  },
  pillLabel: { ...theme.typography.subtext1, color: theme.colors.textPrimary },
  status: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  statusFailed: { color: theme.colors.danger },
  openButton: { alignSelf: 'flex-start', marginTop: theme.spacing.sm, maxWidth: '100%' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.xs, marginTop: theme.spacing.xxs },
}));
