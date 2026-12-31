/**
 * 新建元素流程（m3052 CreateSheet；config.createBentoEnabled 默认 true，所以内容是 m3056 CreateBentoSheetContent）。
 * 合集页的 + 用它（底栏 + / 发帖浮钮 / 自己主页空态 2026-12-18 起改去 AI 页发布）。
 *
 * Bento 面板（m3056 StyleSheet）：
 * - container：paddingHorizontal lg、paddingTop 6、gap sm
 * - actionsRow：横排 gap sm；每块 action：flex 1、高 90、圆角 lg、底 sheetElevated、居中；
 *   内容 gap 5：图标 24 + 文字 largePlus primary
 * - collectionRow：高 88、圆角 lg、底 sheetElevated、横排居中 gap 13、paddingHorizontal lg；
 *   左 48 马赛克（m3077 MosaicPlaceholder，分隔线色 sheetElevated），中间标题 largePlus primary / 副标题 regular tertiary（gap 3），右 Plus 24
 * - 行文案（m3079 getCreateBentoCollectionCopy）：主页上 → Create new collection / Organize your elements
 *   （第一个合集时 Create your first collection / Your place to organize elements）；合集里 → Create subcollection / Nested folder of elements
 *
 * 【本版 2026-12-05】用户要求回到参考版的发布样式，并去掉笔记：面板只有「照片」「链接」两块 + 合集行。
 * - 照片：系统相册多选后直接排进上传队列（m3078 useCreateMediaFlow），不填标题正文、不选可见范围（一律公开）
 * - 链接：12-05 ～ 12-07 曾叫「转载」，12-07 用户要求改回「链接」（中间短暂叫过「采集」），主要放其他平台的帖子链接（m3082 CreateUrlSheet）。X 帖子服务端导入成图片 / 视频；
 *   别的网址 App 读 Open Graph 建链接卡片。后台发（upload/linkPublishQueue），面板马上收起，网格第一格出虚线占位。
 *   2026-12-13 ～ 12-22 超级管理员还能在这里加采集作者，2026-12-22 用户要求挪到 AI 页的「采集」卡片
 * 以前的发布页、草稿箱、笔记、投票、引用同日删掉。
 */
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { appAlert } from '../../components/AppAlert';
import { SheetTitle } from '../../components/GlassSheetPage';
import { SheetFrame, SheetMenu } from '../../components/SheetMenu';
import { AppTextInput } from '../../components/AppTextInput';
import { Button } from '../../components/Button';
import { CameraRollIcon, LinkIcon, PlusIcon } from '../../components/icons/SvgIcons';
import { fetchWebPreview, repositories, type CreateTarget, type FeedElement, type NewElementInput } from '@quirk/data';
import { toAppError } from '@quirk/data/appError';
import { enqueueLinkPublish } from '../../upload/linkPublishQueue';
import { enqueueMediaUploads } from '../../upload/uploadQueue';
import { beginPreparingUploads } from '../../upload/uploadRecords';
import i18n from '@quirk/i18n';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';
import { CreateClusterForm } from '../shared/moveToCluster/CreateClusterSheet';
import { useGlobalCreateFlowStore } from './GlobalCreateFlow';
import { buildSkippedUploadsMessage, validateMediaDraftForUpload, type UploadValidationError } from '../../upload/uploadValidation';
import { MOTION_DURATION } from '../../theme/motion';
import { ensurePhotoPickerPermission } from '../../utils/photoPickerPermission';

type Step = 'bento' | 'url' | 'collection';

/** 面板里换步骤时新内容淡入的时长 */
const STEP_FADE_MS = MOTION_DURATION.base;

/** 选图器关掉后等多久结果还没回来才先出占位格（取消、小文件不闪一下） */
const PREPARING_DELAY_MS = 150;

/** X 帖子链接（服务端导入成图片 / 视频）；别的网址 App 自己读网页预览 */
const X_STATUS_URL = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/\d+/i;

/** 链接失败的提示：服务端 detail → 文案 */
function repostErrorText(detail: string | null | undefined): string {
  if (detail === 'X_POST_NO_MEDIA') return i18n.t('toast.repostNoMedia');
  return i18n.t('toast.createElementFailed');
}

export function CreateFlow({
  visible,
  target,
  isFirstCollection = false,
  onClose,
  onCreated,
  onCollectionCreated,
  onUploadQueued,
}: {
  visible: boolean;
  target: CreateTarget;
  isFirstCollection?: boolean;
  onClose: () => void;
  /** 建好了元素（调用方刷新列表）；后台发的链接建好后同样回调 */
  onCreated: (elements: FeedElement[]) => void;
  /** 合集行进去建好了合集（面板已关，调用方负责跳转） */
  onCollectionCreated: (clusterId: string, name: string) => void;
  /** 照片 / 链接排进后台队列了（主页据此切到作品页，第一格是占位格） */
  onUploadQueued?: () => void;
}) {
  const [step, setStep] = useState<Step>('bento');
  // 每次打开都从第一步开始：在打开的那次渲染里就换回来（面板滑入前），收起途中内容不换。
  // 不放在 onDidDismiss 里：点遮罩关时 onClose 和 onDidDismiss 同一拍回调，那时 visible 还没变，分不清是不是又打开了
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setStep('bento');
  }
  const { t } = useTranslation();

  /** 没登录（拿不到 userId、进不了上传队列）时的兜底：直接建元素、提示、让调用方刷新 */
  const submit = async (inputs: NewElementInput[]) => {
    try {
      const created = await repositories.element.create(target, inputs);
      const media = inputs.every((i) => i.kind === 'media');
      // 多选的图片合成一组时只回第一张，按选了几张提示
      useToastStore.getState().showSuccess({ text: media ? t('toast.elementsUploaded', { count: inputs.length }) : t('toast.elementCreated') });
      onCreated(created);
    } catch (e) {
      useToastStore.getState().showError({ text: repostErrorText(toAppError(e).detail) });
    }
  };

  const pickPhotos = async () => {
    if (!(await ensurePhotoPickerPermission())) {
      appAlert(t('errors.permissionRequired'), t('errors.cameraRollPermission'));
      return;
    }
    const userId = useSessionStore.getState().user?.id;
    const queued = userId != null;
    const scope = { userId, clusterId: target.type === 'cluster' ? target.clusterId : null };
    // 安卓选图器选完要先把每个文件复制进缓存才交回结果（expo-image-picker MediaHandler.copyFile），
    // 大视频 / 多张图要等几秒到几十秒。选图器一关（App 回到前台）就先关面板、网格第一格出占位格（准备中，不带数字），
    // 结果回来再换成真正的上传记录；取消或全被拦下就收掉。回前台后 PREPARING_DELAY_MS 内结果就回来的（取消、小文件）不先出。
    const prep: { end: (() => void) | null; settled: boolean; away: boolean; timer: ReturnType<typeof setTimeout> | null } = {
      end: null,
      settled: false,
      away: false,
      timer: null,
    };
    const appState = queued
      ? AppState.addEventListener('change', (s) => {
          if (s !== 'active') {
            prep.away = true;
            return;
          }
          if (!prep.away || prep.settled || prep.timer) return;
          prep.timer = setTimeout(() => {
            if (prep.settled) return;
            onClose();
            prep.end = beginPreparingUploads(scope);
            onUploadQueued?.();
          }, PREPARING_DELAY_MS);
        })
      : null;
    try {
      await pickAndQueue(userId, queued);
    } finally {
      prep.settled = true;
      appState?.remove();
      if (prep.timer) clearTimeout(prep.timer);
      prep.end?.();
    }
  };

  const pickAndQueue = async (userId: string | undefined, queued: boolean) => {
    // 2026-12-15 起谁都能上传视频（原先只有 Pro），时长上限见 uploadValidation
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      // m3055：selectionLimit 20（服务端一组最多 20 张，content/creating.ts GROUP_MAX）
      selectionLimit: 20,
      quality: 1,
    });
    if (result.canceled || result.assets.length === 0) return;
    onClose();
    // m1771 validateMediaDraftForUpload：不合格的跳过，并用 buildSkippedUploadsMessage 提示
    const errors: UploadValidationError[] = [];
    const accepted = result.assets.filter((a) => {
      const error = validateMediaDraftForUpload({
        kind: a.type === 'video' ? 'video' : 'image',
        uri: a.uri,
        mimeType: a.mimeType,
        fileName: a.fileName,
        fileSize: a.fileSize,
        durationMs: a.duration,
      });
      if (error) errors.push(error);
      return error == null;
    });
    const skippedMessage = buildSkippedUploadsMessage(errors, (key, options) => String(t(key, options ?? {})));
    if (skippedMessage) useToastStore.getState().showError({ text: skippedMessage });
    if (accepted.length === 0) return;
    // m3078 useCreateMediaFlow → runSubmission：只排进上传队列（upload/uploadQueue），面板关掉，
    // 网格第一格显示虚线占位格，后台传完再建元素（CreateSheet.uploadQueued）
    if (queued && userId) {
      try {
        await enqueueMediaUploads({
          userId,
          clusterId: target.type === 'cluster' ? target.clusterId : null,
          media: accepted.map((a) => ({
            id: a.assetId ?? a.uri,
            kind: a.type === 'video' ? ('video' as const) : ('image' as const),
            uri: a.uri,
            width: a.width,
            height: a.height,
            mimeType: a.mimeType ?? null,
            fileName: a.fileName ?? null,
            fileSize: a.fileSize ?? null,
            durationMs: a.duration ?? null,
          })),
        });
        onUploadQueued?.();
      } catch {
        useToastStore.getState().showError({ text: t('toast.createElementFailed') });
      }
      return;
    }
    await submit(accepted.map((a) => ({ kind: 'media' as const, uri: a.uri, width: a.width, height: a.height, isVideo: a.type === 'video' })));
  };

  /** 链接：后台发（X 帖子导入要取帖子、下原图 / 视频，几秒到几十秒），面板马上收起 */
  const repost = async (url: string) => {
    const userId = useSessionStore.getState().user?.id;
    if (userId == null) {
      await submit([{ kind: 'url', url }]);
      return;
    }
    useToastStore.getState().showSuccess({ text: t('toast.reposting') });
    // 不是 X 帖子：App 自己读网页预览（服务端不替客户端请求任意网址），取不到就只有域名卡
    const preview = X_STATUS_URL.test(url) ? null : await fetchWebPreview(url);
    enqueueLinkPublish(
      { userId, clusterId: target.type === 'cluster' ? target.clusterId : null, target, url, post: {}, preview },
      {
        onCompleted: () => {
          useGlobalCreateFlowStore.getState().markCreated();
          onCreated([]);
        },
        onFailed: (detail) => useToastStore.getState().showError({ text: repostErrorText(detail) }),
      },
    );
    onUploadQueued?.();
  };

  return (
    // 三步共用一个面板（2026-12-13 用户要求）：点链接 / 合集行不再收起面板再弹新的，面板高度跟着内容变（原生 auto 档位自己带动画，
    // web 见 AppSheet.web 的高度过渡），新内容淡入
    <SheetFrame visible={visible} onClose={onClose}>
      {/* 第一步跟着面板滑入，不另外淡入 */}
      <Animated.View key={step} entering={step === 'bento' ? undefined : FadeIn.duration(STEP_FADE_MS)}>
        {step === 'bento' ? (
          <BentoContent
            isOnProfile={target.type === 'profile'}
            isFirstCollection={isFirstCollection}
            onPhotos={() => void pickPhotos()}
            onRepost={() => setStep('url')}
            onCollection={() => setStep('collection')}
          />
        ) : step === 'url' ? (
          <UrlForm
            onBack={() => setStep('bento')}
            // 先关面板再提交：toast 渲染在 Modal 下层，面板没关时提示会被盖住
            onSubmit={async (url) => {
              onClose();
              await repost(url);
            }}
          />
        ) : (
          <CreateClusterForm autoFocus onBack={() => setStep('bento')} onClose={onClose} onCreated={onCollectionCreated} />
        )}
      </Animated.View>
    </SheetFrame>
  );
}

function BentoContent({
  isOnProfile,
  isFirstCollection,
  onPhotos,
  onRepost,
  onCollection,
}: {
  isOnProfile: boolean;
  isFirstCollection: boolean;
  onPhotos: () => void;
  onRepost: () => void;
  onCollection: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const iconColor = theme.colors.textPrimary;
  // m3079 getCreateBentoCollectionCopy
  const title = !isOnProfile ? t('cluster.createSubcluster') : isFirstCollection ? t('cluster.createFirstCluster') : t('cluster.createNewCollection');
  // 2026-12-23 起是标准菜单，原来是两个大方块 + 一行
  return (
    <SheetMenu
      groups={[
        [
          { key: 'photos', label: t('cluster.photos'), icon: <CameraRollIcon size={24} color={iconColor} />, onPress: onPhotos },
          { key: 'repost', label: t('cluster.link'), icon: <LinkIcon size={24} color={iconColor} />, onPress: onRepost },
          { key: 'collection', label: title, icon: <PlusIcon size={24} color={iconColor} />, onPress: onCollection },
        ],
      ]}
    />
  );
}

const URL_PATTERN = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i;

/**
 * m3082 CreateUrlSheet：居中大号输入（body.xl），整宽按钮，地址不合法时禁用。本版新建时叫「转载」（2026-12-05），2026-12-07 改回「链接」（11 种语言的按钮、标题、提示一起改）。
 * 编辑来源模式（m3082 editSourceTarget，由元素页菜单 m2109 Add / Edit source 进入）：标题 element.addSource /
 * element.editSource，输入框预填当前链接（defaultValues.url = currentUrl），按钮 common.save，提交走 setElementSourceUrl。
 * 本版只有新建元素面板的链接步骤用它（面板本身是 CreateFlow 的 AppSheet，2026-12-13 起不再单独弹面板）；编辑来源入口还没接。
 * acceptAuthors（超级管理员，2026-12-13）：还能填作者名（X handle，原样交出、不补 https://）或作者主页地址，提示文案跟着换。
 */
function UrlForm({
  onBack,
  onSubmit,
  title,
  submitLabel,
  initialUrl,
}: {
  onBack: () => void;
  onSubmit: (url: string) => Promise<void>;
  title?: string;
  submitLabel?: string;
  initialUrl?: string;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [url, setUrl] = useState(initialUrl ?? '');
  const [busy, setBusy] = useState(false);
  const valid = URL_PATTERN.test(url.trim());
  return (
    <View>
      <SheetTitle title={title ?? t('cluster.newUrl')} onBack={onBack} />
      <View style={styles.urlContainer}>
        <AppTextInput
          style={styles.urlInput}
          value={url}
          onChangeText={setUrl}
          placeholder={t('cluster.urlPlaceholder')}
          placeholderTextColor={theme.colors.textTertiary}
          cursorColor={theme.colors.textPrimary}
          selectionColor={theme.colors.textPrimary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          autoFocus
        />
        <Button
          text={submitLabel ?? t('cluster.addUrl')}
          fullWidth
          disabled={!valid || busy}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            const value = url.trim();
            await onSubmit(/^https?:\/\//i.test(value) ? value : `https://${value}`);
            setBusy(false);
            setUrl('');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  urlContainer: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  urlInput: {
    ...theme.typography.bodyXLarge,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.xl,
    color: theme.colors.textPrimary,
  },
}));
