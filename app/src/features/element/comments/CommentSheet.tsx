/**
 * 评论面板（本版自有；2026-12-22 从 ElementInteractionSheet.tsx 拆出来）：评论列表 + 底部输入栏，从六成高弹出、可拉到全屏。
 * 两处用：信息流点评论按钮直接弹它、只看评论（CommentSheetHost）；看图页的互动面板给它加一段头部（上传者 / 正文 / 图标排，renderHeader）。
 * 面板打开才取评论，关了就丢；评论和计数记在 commentElementId 上（多图帖子是组里第一张）。
 */
import { SHEET_HALF_DETENTS } from '../../../theme/sheetHeights';
import { BlurTargetView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ViewInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data/models/content';
import { requestTimelineCards, useTimelineCard } from '@quirk/data/queries/timelineCards';
import { AppSheet, afterSheetsDismissed, type AppSheetControl, type SheetPositionWorklet } from '../../../components/AppSheet';
import { AppFlashList } from '../../../components/ReanimatedFlashList';
import { prefetch, uriOfImageSource } from '../../../utils/imagePrefetch';
import { usePostTranslation } from '../../shared/timeline/PostTranslation';
import { composerHeight, PostComposer } from '../post/PostComposer';
import { plainCaption } from './commentFormat';
import { CommentMenu } from './CommentMenu';
import { CommentRow, commentRows, type CommentRowItem } from './CommentRow';
import { CommentSortButton } from './CommentSortButton';
import { useCommentComposer, type CommentsData } from './useCommentComposer';
import { useElementComments } from './useElementComments';
import { useCommentMe } from './useCommentMe';

export type CommentSheetHeaderContext = {
  data: CommentsData;
  /** 聚焦输入栏（游客先弹登录） */
  focusInput: () => void;
  /** 面板关完再执行 */
  closeThen: (fn: () => void) => void;
  /** 头像换 key 用（见下面 avatarEpoch） */
  avatarEpoch: number;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  commentElementId: string;
  /** 打开某人主页（面板关完才调） */
  onOpenProfile: (userId: string) => void;
  /** 排序按钮上面的内容 */
  renderHeader?: (context: CommentSheetHeaderContext) => ReactNode;
  /** renderHeader 里要显示的头像，一起预取 */
  headerAvatar?: ImageSource | null;
  /** 面板顶边离屏幕顶的距离，worklet，见 ElementInteractionSheet */
  onSheetTop?: SheetPositionWorklet;
  /** false：面板后面不压暗、点得到（图片页 / 视频页：上面的画面照常亮着，点它收起面板） */
  dimmed?: boolean;
  /** 面板完全收起（收起动画放完） */
  onDidDismiss?: () => void;
  /** 当前收藏状态：开着面板时变了就重取计数 */
  saved?: boolean;
};

export function CommentSheet({
  visible,
  onClose,
  commentElementId,
  onOpenProfile,
  renderHeader,
  headerAvatar,
  onSheetTop,
  dimmed,
  onDidDismiss,
  saved,
}: Props) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const me = useCommentMe();

  // ---- 面板关完再执行（同 SheetMenuModal awaitDismiss）----
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible || pending.current == null) return;
    const action = pending.current;
    pending.current = null;
    afterSheetsDismissed(action);
  }, [visible]);
  const closeThen = (fn: () => void) => {
    pending.current = fn;
    onClose();
  };

  const data = useElementComments(commentElementId, visible, me);

  // 面板（TrueSheet）里第一次走网络的图片不出（2026-11-27 模拟器 release 包实测：上传者头像一直空白，进过他主页、
  // 图进了内存缓存后再开面板才显示）。所以头像（和评论配图，2026-12-22）先预取进内存缓存，取完换 key 重挂 Avatar，从缓存直接出图
  const [avatarEpoch, setAvatarEpoch] = useState(0);
  const prefetched = useRef(new Set<string>());
  const avatarSources = [
    headerAvatar,
    ...[...data.comments, ...Object.values(data.replies).flatMap((r) => r.items)].flatMap((c) => [
      c.author?.avatar,
      c.image?.uri && !c.pending ? { uri: c.image.uri } : null,
    ]),
  ];
  const avatarUris = [...new Set(avatarSources.map(uriOfImageSource).filter((u): u is string => u != null && !prefetched.current.has(u)))];
  const avatarUrisKey = avatarUris.join('|');
  useEffect(() => {
    if (!visible || avatarUrisKey === '') return;
    const uris = avatarUrisKey.split('|');
    let alive = true;
    for (const u of uris) prefetched.current.add(u);
    void prefetch(
      uris.map((uri) => ({ uri })),
      'memory-disk',
    ).then(() => {
      if (alive) setAvatarEpoch((e) => e + 1);
    });
    return () => {
      alive = false;
    };
  }, [visible, avatarUrisKey]);
  const composer = useCommentComposer(data);
  const { t } = useTranslation();
  // 输入框展开后的「回复谁」：没点某条评论时是这条帖子
  useEffect(() => {
    if (visible) requestTimelineCards([commentElementId]);
  }, [visible, commentElementId]);
  const card = useTimelineCard(commentElementId);
  const translation = usePostTranslation(card);
  const post = card
    ? {
        name: card.author.username ?? card.author.name ?? '',
        excerpt: (card.article?.title ?? translation?.text ?? plainCaption(card.text ?? undefined)).replace(/\s+/g, ' ').trim(),
      }
    : null;
  /** 胶囊毛玻璃糊的是评论列表（安卓要指明目标） */
  const blurTargetRef = useRef<ViewInstance>(null);
  const { refreshEngagement } = data;
  const lastSaved = useRef(saved);
  useEffect(() => {
    if (lastSaved.current === saved) return;
    lastSaved.current = saved;
    if (visible) refreshEngagement();
  }, [saved, visible, refreshEngagement]);
  const { reset } = composer;
  /** 输入框展开着 */
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    if (!visible) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset 每次渲染新建，只调 setState
  }, [visible]);

  // ---- 列表行 ----
  const { loading, error, comments, replies, loadingMore } = data;
  const rows = useMemo(() => commentRows({ loading, error, comments, replies, loadingMore }), [loading, error, comments, replies, loadingMore]);

  const header = (
    <View>
      {renderHeader?.({ data, focusInput: composer.focus, closeThen, avatarEpoch })}
      <CommentSortButton sort={data.sort} onChange={data.setSort} overlay />
    </View>
  );

  const renderRow = ({ item }: { item: CommentRowItem }) => (
    <CommentRow item={item} data={data} composer={composer} onOpenProfile={(id) => closeThen(() => onOpenProfile(id))} avatarEpoch={avatarEpoch} />
  );

  // 11-27 用户要求：评论列表以外的地方往上拖都展开面板。头部是原生拖动；输入栏在 TrueSheet footer 里，原生不拖面板，
  // 这里用 JS 手势补：竖向拖过 10，往上 → 展开到全屏（detent 1），往下 → 回到六成高（detent 0）。点按不受影响
  const sheetControl = useRef<AppSheetControl | null>(null);
  const footerPanFired = useRef(false);
  // 轻滑收起（11-27 用户反馈：轻往下滑收不起来）在原生那层做掉了：
  // patches/@lodev09+react-native-true-sheet+3.10.1.patch 给 TrueSheetBottomSheetBehavior 补了嵌套滚动的速度采样，
  // 松手时按「往下 ≥ 40dp，或 ≥ 12dp 且速度 ≥ 500dp/s」往下走一档（全屏 → 六成高 → 收起），键盘开着只收键盘。
  // 用 RNGH 不用 PanResponder：footer 的 JS 触摸分发收不到这次手势的 ACTION_DOWN，移动全被丢掉（logcat「didn't get starting ACTION_DOWN」）；
  // RNGH 直接吃原生触摸事件。不等松手：TrueSheet 只把落在 footer 范围里的事件转给它，手指一出输入栏就收不到，所以拖过 10 当场展开 / 收回（阈值要小，快速长拖时手指很快就出了输入栏）
  const footerPan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetY([-6, 6])
        .failOffsetX([-16, 16])
        .onStart(() => {
          footerPanFired.current = false;
        })
        .onUpdate((ev) => {
          if (footerPanFired.current) return;
          if (ev.translationY < -10) {
            footerPanFired.current = true;
            void sheetControl.current?.resize(1);
          } else if (ev.translationY > 10) {
            footerPanFired.current = true;
            void sheetControl.current?.resize(0);
          }
        }),
    [],
  );

  const footer = (
    <GestureDetector gesture={footerPan}>
      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.xs }]}>
        <PostComposer
          inSheet
          composer={composer}
          me={me}
          post={post}
          placeholder={t('comments.postReply')}
          blurTarget={blurTargetRef}
          onOpenChange={setComposing}
        />
      </View>
    </GestureDetector>
  );

  // 列表底部留出输入框的高度，最后一条不被挡住
  const listBottom = composerHeight(composing, composer.image != null) + insets.bottom + 2 * theme.spacing.xs;

  // 评论少、内容不满一屏时：内容区怎么拖都不滚（不许滑出一段空白），拖动整块交给面板，面板跟着手指上下走
  //（2026-12-02 用户要求）。这是 TrueSheetCoordinatorLayout.onInterceptTouchEvent 的原生行为：列表滚不动就把
  // 拖动交给面板，这里不再拦它。11-27 那块「垫到比视口高 1」的垫块删了：面板在 0.62 档时列表的真实可视高度
  // 比 RN 量到的 onLayout / layoutMeasurement 小一截（实测 850.28 对 554），垫出来的高度反而成了能上下滑的空白。
  // 评论多到撑满一屏时列表自己滚，scrollingExpandsSheet false 保证滚内容不会顺带展开面板
  return (
    <AppSheet
      visible={visible}
      onClose={onClose}
      detents={SHEET_HALF_DETENTS}
      dimmed={dimmed}
      onDidDismiss={onDidDismiss}
      scrollable
      // 11-27 用户要求：内容区（上传者、简介、图标排、评论）是一整块，上下滑只滚内容、不展开面板；只有底部输入栏往上拖才展开
      scrollableOptions={{ scrollingExpandsSheet: false }}
      bottomInset={false}
      footer={footer}
      footerBackdrop={false}
      controlRef={sheetControl}
      // 面板弹出动画完成前发起的图片请求有时一直不出（上面 avatarEpoch 的坑）；弹出完再重挂一次头像
      onDidPresent={() => setAvatarEpoch((x) => x + 1)}
      onPositionWorklet={onSheetTop}
    >
      <BlurTargetView ref={blurTargetRef} style={BLUR_TARGET_STYLE}>
        <AppFlashList
          style={styles.list}
          data={rows}
          keyExtractor={(r) => r.key}
          getItemType={(r) => r.type}
          renderItem={renderRow}
          ListHeaderComponent={header}
          onEndReached={data.loadMore}
          onEndReachedThreshold={0.5}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          // 11-27 用户要求：上滑时右边不出灰色滚动条
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: listBottom }}
        />
      </BlurTargetView>
      <CommentMenu data={data} composer={composer} overlay />
    </AppSheet>
  );
}

/** BlurTargetView 是第三方组件，样式用普通对象 */
const BLUR_TARGET_STYLE = { flex: 1 } as const;

const styles = StyleSheet.create((theme) => ({
  list: { flex: 1 },
  footer: { paddingTop: theme.spacing.xs },
}));
