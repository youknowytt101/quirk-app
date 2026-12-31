/**
 * 图片页和视频页共用的那一半：正在看的这一条的详情、收藏状态、底部操作栏、评论面板和各个弹层（2026-12-24 从原看图页拆出来）。
 * 页面只管画面、手势和右上角菜单，把 sheets 渲染在最外层。换到别的一条（视频页上下滑）时 element 变，这里跟着换。
 * 评论面板和「谁收藏了」面板一套行为（2026-12-24）：不压暗后面，画面缩到面板上面照常亮着、视频接着放，点画面收起面板。
 */
import * as Haptics from 'expo-haptics';
import { useIsFocused, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { repositories, type FeedElement } from '@quirk/data';
import type { ElementDetails, ElementViewerSource } from '@quirk/data/models/element';
import { useViewerId } from '@quirk/data/state/session';
import type { SheetPositionWorklet } from '../../../components/AppSheet';
import { elementViewerRouteParams, openElementViewer } from '../../../navigation/openElementViewer';
import { Routes } from '../../../navigation/routes';
import type { UserInteractionSource } from '../../../state/elementViewerStore';
import { useHapticsEnabled } from '../../../state/preferences';
import { useTabBarStore } from '../../../state/tabBarStore';
import { useTrackElementView } from '../../recommendation/useTrackElementView';
import { MoveToClusterSheet } from '../../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../../shared/moveToCluster/useElementMoveLongPress';
import { ElementInteractionSheet } from '../comments/ElementInteractionSheet';
import { ElementConnectionsSheet } from '../ElementConnectionsSheet';
import { reportPage } from '../../shared/ReportSheet';
import { useElementViewerMenu, type ViewerNavigation } from '../useElementViewerMenu';

/** 从哪里点进来的 */
export type MediaOrigin = {
  /** 决定菜单里的「删除 / 移除」 */
  source?: ElementViewerSource;
  /** 推荐埋点的来源 */
  interactionSource: UserInteractionSource;
  contextId: string | null;
  /** 从这一条自己的帖子页点图进来的：打开由帖子页报过，去帖子页就是退回去 */
  fromPost: boolean;
};

type Args = {
  element: FeedElement;
  origin: MediaOrigin;
  navigation: ViewerNavigation;
  onSheetTop: SheetPositionWorklet;
};

export type MediaPost = {
  /** 当前这条的详情；没回来、或还是上一条的时候是 null */
  details: ElementDetails | null;
  openPost: () => void;
  openProfile: (userId: string) => void;
  /** 评论或「谁收藏了」面板开着（画面上的手势让给它） */
  panelOpen: boolean;
  /** 面板还在屏幕上（含收起动画） */
  panelShown: boolean;
  closePanel: () => void;
  /** 长按画面 / 右上角三点开的菜单，内容由页面画 */
  optionsOpen: boolean;
  openOptions: () => void;
  closeOptions: () => void;
  /** 菜单还在屏幕上（含收起动画）：视频接着放；收起完由菜单调 onOptionsDismissed */
  optionsShown: boolean;
  onOptionsDismissed: () => void;
  /** 菜单项的动作。download：见 useElementViewerMenu.saveElementMedia */
  reportPage: ReturnType<typeof reportPage>;
  notInterested: () => void;
  download: (target?: FeedElement) => void;
  sheets: ReactNode;
};

export function useMediaPost({ element, origin, navigation, onSheetTop }: Args): MediaPost {
  const elementId = element.id;
  const isFocused = useIsFocused();
  const viewerId = useViewerId();
  const slateId = element.slateId ?? null;
  const attribution = { source: origin.interactionSource, slateId, contextId: origin.contextId };
  // 失焦（进了帖子页、别人主页）时不计停留
  useTrackElementView(isFocused ? elementId : null, origin.interactionSource, slateId, origin.contextId, origin.fromPost);

  const [loaded, setLoaded] = useState<ElementDetails | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    repositories.element
      .getElement(elementId)
      .then((next) => {
        if (!active) return;
        setLoaded(next);
        setSaved(next.saved);
      })
      // 画面照常看；收藏、评论这些打开时各自会再取
      .catch(() => {});
    return () => {
      active = false;
    };
    // 换了看的人（登录回来）收藏状态要重取
  }, [elementId, viewerId]);
  const details = loaded?.id === elementId ? loaded : null;

  const move = useElementMoveLongPress({
    onSaved: (savedId) => {
      if (savedId === elementId) setSaved(true);
    },
    notInterested: true,
  });
  const openMoveSheet = () => move.openMoveSheet(elementId, attribution);

  const openPost = () => {
    if (origin.fromPost) {
      navigation.goBack();
      return;
    }
    openElementViewer(element, (params) => navigation.push?.(Routes.ELEMENTS_VIEWER, { ...elementViewerRouteParams(params), alreadyOpened: true }), {
      userInteractionSource: origin.interactionSource,
      interactionContextId: origin.contextId,
      source: origin.source,
      media: false,
    });
  };

  const { menuOpen, setMenuOpen, openProfile, interactionBar, saveElementMedia, press } = useElementViewerMenu({
    elementId,
    element: details,
    saved: details != null && saved,
    setSaved,
    source: origin.source,
    viewerId,
    navigation,
    viewerSource: origin.interactionSource,
    viewerSlateId: slateId,
    viewerContextId: origin.contextId,
    canvasSeed: () => element,
    openMoveSheet,
    onOpenPost: openPost,
    // 删掉帖子后连帖子页一起退出
    onDeleted: () => {
      if (navigation.pop && origin.fromPost) navigation.pop(2);
      else navigation.goBack();
    },
  });

  const [commentsShown, setCommentsShown] = useState(false);
  if (menuOpen && !commentsShown) setCommentsShown(true);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [connectionsShown, setConnectionsShown] = useState(false);
  if (connectionsOpen && !connectionsShown) setConnectionsShown(true);

  // ---- 底部操作栏：只在本页聚焦时占用 ----
  const setElementActions = useTabBarStore((s) => s.setElementActions);
  const releaseBar = useTabBarStore((s) => s.releaseBar);
  const barOwner = useRoute().key;
  const ownerId = details?.ownerId ?? element.ownerId;
  const barSaved = details != null && saved;
  useEffect(() => {
    if (!isFocused) {
      releaseBar(barOwner);
      return;
    }
    setElementActions(
      { saved: barSaved, elementId, ownerId, onConnections: () => setConnectionsOpen(true), onMore: () => setMenuOpen(true), onSave: openMoveSheet },
      barOwner,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openMoveSheet 每次渲染新建，只读 elementId（已在依赖里）
  }, [elementId, ownerId, barSaved, setElementActions, isFocused, barOwner, releaseBar]);
  useEffect(() => () => releaseBar(barOwner), [releaseBar, barOwner]);

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsShown, setOptionsShown] = useState(false);
  const hapticsEnabled = useHapticsEnabled();
  const openOptions = useCallback(() => {
    if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setOptionsShown(true);
    setOptionsOpen(true);
  }, [hapticsEnabled]);
  const closeOptions = useCallback(() => setOptionsOpen(false), []);
  const onOptionsDismissed = useCallback(() => setOptionsShown(false), []);
  const closePanel = useCallback(() => {
    setMenuOpen(false);
    setConnectionsOpen(false);
  }, [setMenuOpen]);

  const sheets = (
    <>
      <ElementInteractionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onDidDismiss={() => setCommentsShown(false)}
        dimmed={false}
        elementId={elementId}
        // 一条帖子一份评论，记在组里第一张上，和帖子页同一份
        commentElementId={details?.commentElementId ?? elementId}
        ownerId={ownerId ?? null}
        caption={details?.caption}
        bar={interactionBar}
        onOpenProfile={openProfile}
        onSheetTop={onSheetTop}
      />
      <ElementConnectionsSheet
        visible={connectionsOpen}
        elementId={elementId}
        ownerId={ownerId}
        onClose={() => setConnectionsOpen(false)}
        onDidDismiss={() => setConnectionsShown(false)}
        onSheetTop={onSheetTop}
        onProfilePress={(userId) => {
          setConnectionsOpen(false);
          openProfile(userId);
        }}
        onClusterPress={(clusterId) => {
          setConnectionsOpen(false);
          navigation.navigate('UserClusterRoot', { clusterId });
        }}
      />
      <MoveToClusterSheet {...move.sheetProps} />
    </>
  );
  return {
    details,
    openPost,
    openProfile,
    panelOpen: menuOpen || connectionsOpen,
    panelShown: menuOpen || commentsShown || connectionsOpen || connectionsShown,
    closePanel,
    optionsOpen: optionsOpen && isFocused,
    openOptions,
    closeOptions,
    optionsShown,
    onOptionsDismissed,
    reportPage: reportPage({ kind: 'element', id: elementId }, () => navigation.navigate('ContentFiltering')),
    notInterested: () => press('notInterested')?.(),
    download: saveElementMedia,
    sheets,
  };
}
