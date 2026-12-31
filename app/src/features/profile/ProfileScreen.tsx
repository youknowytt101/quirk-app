/**
 * 对应m3294 ProfileScreen（路由 ProfileRoot）+ m3315 ProfileHeader。
 *
 * 布局（自上而下叠放）：
 * - ProfileTopBar：固定在顶部（安全区 + 64）
 * - 头部（原 header：absolute、zIndex 10，headerSurface 背景色）：个人信息 + 操作按钮 + 标签栏；
 *   位于顶栏下面，随列表滚动上移，最多上移"个人信息 + 按钮"的高度，所以标签栏会吸在顶栏下（原 headerScrollMax）
 * - Pager（m3295 = PagerView）：本版四页（2026-11-22 用户定前三页，2026-12-22 加文章）：0 作品（作者是本人的元素）、1 收藏（存到主页的别人的元素）、
 *   2 合集；默认停在作品。参考版两页：Profile（主页元素，不分作者）/ Collections，默认 Collections。
 * 2026-12-22 用户要求：头部最上面加背景图（ProfileBanner，顶栏浮在上面）；「帖子」有三种样式（ProfilePostsPage）；
 * 有文章的主页最后多一页「文章」（ProfileArticlesPage）；标签栏平时只有图标、选中的展开名字，不显示计数（ExpandingIconTabBar）。
 * 各页各自滚动；头部位移只跟当前页的滚动量走，换页前先把其他页对齐到当前头部位置（useProfilePagerScroll）。
 * 头部非按钮区域 pointerEvents box-none，横滑可以穿透到 Pager 翻页（参考版同样）。
 * 个人信息完全收起时（滚动量 ≥ 信息区高度），顶栏的搜索按钮展开成搜索框：m3330 useProfileHeaderAnimationsTs6
 * searchRevealProgress 是 0/1 开关，形变动画在 ProfileTopBar（m3321）。
 * 下拉刷新：m3331 useProfilePullToRefresh，整页（顶栏、头部、Pager）一起下移，指示器在顶部安全区下 spacing.lg。
 * 点搜索进入主页内搜索态（ProfileSearchOverlay），Cancel 或返回键退出。
 *
 * 大卡模式（聚光灯精选卡带共享卡片转场进来时的 VerifiedProfileHero 大卡头部）2026-12-05 随首页 Spotlight 一起删掉，
 * 路由 VerifiedProfile 也删了；原来单独的认证主页 VerifiedProfileScreen 更早已合并进来后删除。
 *
 * 游客（2026-12-19 用户要求点底栏「我的」不再先弹登录，页面上也不放登录按钮）：没登录又不是看别人的主页时是游客空主页——
 * 资料用本地拼的游客资料（默认头像、名字「游客」、@guest_ + 游客 id 后 6 位、计数全 0），不发资料 / 列表查询，三栏都按空列表显示；
 * 分享、编辑资料、关注数、搜索、设置、新建合集点了才弹登录，登录后接着做。登录后（这一页不重建）换成账号的数据。
 */
import { requireSignIn } from '../../navigation/requireSignIn';
import { useFocusEffect, useIsFocused, useNavigation, useRoute, type NavigationProp } from '@react-navigation/native';
import { BlurTargetView } from 'expo-blur';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { elementViewerRouteName, elementViewerRouteParams, useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import type { ElementViewerSource } from '@quirk/data/models/element';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, View, useWindowDimensions, type ViewInstance } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { HorizontalPager } from '../../components/HorizontalPager';
import { SafeAreaView } from '../../components/SafeAreaView';
import { useCurrentUser, type FeedElement } from '@quirk/data';
import type { ProfileDetails } from '@quirk/data/models/profile';
import { useIsSignedIn, useViewerId } from '@quirk/data/state/session';
import { useLatestCompletedUpload } from '../../upload/uploadRecords';
import type { ProfileStackParamList } from '../../navigation/types';
import { useEnterTransitionDone } from '../../navigation/useEnterTransitionDone';
import { ExpandingIconTabBar, type IconTab } from '../../components/ExpandingIconTabBar';
import { ArticleIcon, BookmarkIcon, FolderIcon, ImagesIcon } from '../../components/icons';
import { HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useOwnTabToken, useTabReselect } from '../../state/tabReselect';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import { ProfileClusterMenuSheet } from './ProfileClusterMenuSheet';
import { ProfileArticlesPage } from './ProfileArticlesPage';
import { ProfileBanner, profileBannerHeight } from './ProfileBanner';
import { ProfileCollectionGrid, ProfileElementGrid } from './ProfileGrids';
import { ProfileFeedLayoutSheet } from './ProfileFeedLayoutSheet';
import { ProfilePostsPage } from './ProfilePostsPage';
import { ProfileInfo } from './ProfileInfo';
import { openSocialLink, openWebsite } from './socialLinks';
import { ProfileInfoSkeleton } from './ProfileInfoSkeleton';
import { EmptyState, LoadErrorState } from '../../components/EmptyState';
import { ProfileSearchOverlay } from './ProfileSearchOverlay';
import { ProfileTopBar } from './ProfileTopBar';
import { useUserClusters, useUserElements } from '@quirk/data/queries/profileQueries';
import { useProfile } from '@quirk/data/queries/useProfile';
import { CreateClusterSheet } from '../shared/moveToCluster/CreateClusterSheet';
import { DeferredShareClusterSheet as ShareClusterSheet } from '../cluster/DeferredShareClusterSheet';
import { openHomeDrawer, useDrawerSwipeTarget } from '../home/HomeDrawerLayout';
import { useGlobalCreateFlowStore } from '../create/GlobalCreateFlow';
import { SheetMenuModal } from '../../components/SheetMenu';
import { useToastStore } from '../../state/toastStore';
import { SendCreditsDialog } from '../credits/SendCreditsDialog';
import { tipUser } from '@quirk/data/queries/creditQueries';
import { useOpenDirectChat } from '../chat/useOpenDirectChat';
import { INTERACTION_SOURCE, type InteractionContext } from '@quirk/data/models/interactions';
import { MasonrySkeleton } from '../shared/FeedStates';
import { useProfileElementSelection } from './useProfileElementSelection';
import { useProfileMoreMenu } from './useProfileMoreMenu';
import { ARTICLES_PAGE, SAVED_PAGE, WORKS_PAGE, useProfilePagerScroll } from './useProfilePagerScroll';
import { CommentSheetHost } from '../element/comments/CommentSheetHost';
import { PostMenuHost } from '../element/post/PostMenu';

/** 顶栏底色在这段滚动里渐显 */
const TOP_BAR_FADE = 32;

/** 路由参数：ProfileRoot { userId } */
type ProfileRouteParams = { userId?: string } | undefined;

/** m3311 / m3101：主页元素与合集的页大小（过渡 reload 判断是否可能已翻页） */
const PROFILE_LIST_PAGE_SIZE = 40;

export function ProfileScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // 「…」弹窗毛玻璃要模糊的内容（安卓，见 GlassBackdrop）
  const blurTargetRef = useRef<ViewInstance>(null);
  const navigation = useNavigation<NavigationProp<ProfileStackParamList>>();
  const openDirectChat = useOpenDirectChat();
  const [tipping, setTipping] = useState(false);
  const route = useRoute();
  const routeParams = route.params as ProfileRouteParams;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const me = useCurrentUser();

  const routeUserId = routeParams?.userId ?? null;
  const isMyProfile = routeUserId === null || routeUserId === me?.id;
  const userId = isMyProfile ? null : routeUserId;
  const signedIn = useIsSignedIn();
  /** 游客空主页（见文件头） */
  const guest = !signedIn && isMyProfile;
  const viewerId = useViewerId();
  const guestProfile = useMemo<ProfileDetails | null>(() => {
    if (!guest) return null;
    const suffix = (viewerId ?? '').replace(/-/g, '').slice(-6);
    return {
      id: viewerId ?? 'guest',
      name: t('profile.guestName'),
      username: suffix ? `guest_${suffix}` : 'guest',
      avatar: null,
      isVerified: false,
      followerCount: 0,
      followingCount: 0,
      followerAvatars: [],
      elementCount: 0,
      collectionCount: 0,
      isFollowed: false,
    };
  }, [guest, viewerId, t]);
  /** 游客点要登录的按钮：弹登录，登录后接着做 */
  const gate = useCallback((action: () => void) => () => requireSignIn(action), []);
  const topBarHeight = insets.top + HEADER_CONTENT_HEIGHT;

  // S4：资料（m3100 useProfile，cache-and-network；关注者头像取 m3332 的 useFollowers pageSize 3）、
  // 主页元素（m3311 useUserElements）与合集（m3101 useUserClusters）都经 urql。
  // 关注 / 拉黑经 m1721 optimistic + m1733 直接改缓存里的资料，页面不再自己改本地副本
  // 游客 id 不是用户，不查资料（查了是「找不到该用户」）
  const profileQuery = useProfile({ userId, withFollowerPreview: true, skip: guest });
  const profile = guestProfile ?? profileQuery.profile;
  const { refetch: refetchProfile } = profileQuery;
  const ownerId = isMyProfile ? (me?.id ?? null) : routeUserId;
  // 帖子 / 收藏：同一个主页合集，按元素作者是不是本人分成两份（服务端 userPublicElements origin）。
  // 2026-12-03 用户要求分成「帖子 / 收藏 / 合集」三个页签（11-28 到 12-03 之间合成过一个「主页」页签）
  const worksQuery = useUserElements({ userId: ownerId, origin: 'POSTS' });
  // 2026-12-22 用户要求：文章单独一个标签页，「帖子」里不再出现
  const articlesQuery = useUserElements({ userId: ownerId, origin: 'ARTICLES' });
  const savedQuery = useUserElements({ userId: ownerId, origin: 'SAVED' });
  const clustersQuery = useUserClusters({ ownerId });
  const collections = clustersQuery.collections;
  // 多选拖动排序要先改本地顺序再提交，所以元素仍有一份本地副本，跟着查询结果同步（同合集页）
  const [works, setWorks] = useState<FeedElement[]>([]);
  useEffect(() => setWorks(worksQuery.elements), [worksQuery.elements]);
  const [saved, setSaved] = useState<FeedElement[]>([]);
  useEffect(() => setSaved(savedQuery.elements), [savedQuery.elements]);
  // 游客：列表查询因为没有 ownerId 不发，直接按空列表显示
  const worksLoaded = guest || worksQuery.hasResolvedFirstPage || worksQuery.error != null;
  const savedLoaded = guest || savedQuery.hasResolvedFirstPage || savedQuery.error != null;
  // S6 / F12：m3305 / m3323 useOpenElementViewer 带 source：自己主页 { kind: 'profile' }，别人主页 { kind: 'profile', userId }
  // （决定元素页菜单「Remove」，m2111）
  const elementViewerSource = useMemo<ElementViewerSource>(
    () => (isMyProfile ? { kind: 'profile' } : { kind: 'profile', userId: userId ?? undefined }),
    [isMyProfile, userId],
  );
  const navigateToElementViewer = useCallback(
    (params: ElementViewerNavigateParams) => navigation.navigate(elementViewerRouteName(params), elementViewerRouteParams(params)),
    [navigation],
  );
  // 推荐 V2 埋点（本版 2026-11-25）：PROFILE_OWN / PROFILE_OTHER（参考版 UserInteractionSource），上下文 = 主页用户 id
  const profileInteraction = useMemo<InteractionContext>(
    () => ({ source: isMyProfile ? INTERACTION_SOURCE.ProfileOwn : INTERACTION_SOURCE.ProfileOther, contextId: ownerId }),
    [isMyProfile, ownerId],
  );
  const worksViewer = useOpenElementViewer({
    elements: works,
    userInteractionSource: profileInteraction.source,
    interactionContextId: profileInteraction.contextId,
    source: elementViewerSource,
    onNavigate: navigateToElementViewer,
  });
  const savedViewer = useOpenElementViewer({
    elements: saved,
    userInteractionSource: profileInteraction.source,
    interactionContextId: profileInteraction.contextId,
    source: elementViewerSource,
    onNavigate: navigateToElementViewer,
  });
  const articlesViewer = useOpenElementViewer({
    elements: articlesQuery.elements,
    userInteractionSource: profileInteraction.source,
    interactionContextId: profileInteraction.contextId,
    source: elementViewerSource,
    onNavigate: navigateToElementViewer,
  });
  /** 出现过就留着：在这一页时把最后一篇删了也不把页抽走 */
  const [articlesOwner, setArticlesOwner] = useState<string | null>(null);
  const hasArticles = ownerId != null && articlesOwner === ownerId;
  if (!hasArticles && ownerId != null && articlesQuery.elements.length > 0) setArticlesOwner(ownerId);
  const [refreshing, setRefreshing] = useState(false);
  const [followPending, setFollowPending] = useState(false);
  /** 拉黑 / 解除拉黑请求中（m3335 useProfileBlockActions isPending） */
  const [blockPending, setBlockPending] = useState(false);

  // 主页内搜索（m3319 搜索态 + m3323 ProfileSearchOverlay）；Android 返回键先关搜索
  const [searchActive, setSearchActive] = useState(false);
  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchActive(false);
  }, []);
  // 只在主页聚焦时拦返回键：从搜索结果推到合集 / 元素页后，返回键要先退那一页
  useFocusEffect(
    useCallback(() => {
      if (!searchActive) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        closeSearch();
        return true;
      });
      return () => sub.remove();
    }, [searchActive, closeSearch]),
  );

  // 回到页面 / 新建元素 / 排序失败后重拉两个列表（过渡，见下）。revalidate 只在第一页生效，
  // 数量够一页（可能已翻页）时改用 refresh 从第一页重来（同合集页 reload）
  const { revalidate: revalidateWorks, refresh: refreshWorks } = worksQuery;
  const { revalidate: revalidateArticles, refresh: refreshArticles } = articlesQuery;
  const { revalidate: revalidateSaved, refresh: refreshSaved } = savedQuery;
  const { revalidate: revalidateClusters, refresh: refreshClusters } = clustersQuery;
  const loadedWorksCount = worksQuery.elements.length;
  const loadedSavedCount = savedQuery.elements.length;
  const loadedArticlesCount = articlesQuery.elements.length;
  const loadedClusterCount = collections.length;
  const reloadLists = useCallback(() => {
    if (guest) return;
    if (loadedWorksCount >= PROFILE_LIST_PAGE_SIZE) refreshWorks();
    else revalidateWorks();
    if (loadedSavedCount >= PROFILE_LIST_PAGE_SIZE) refreshSaved();
    else revalidateSaved();
    if (loadedArticlesCount >= PROFILE_LIST_PAGE_SIZE) refreshArticles();
    else revalidateArticles();
    if (loadedClusterCount >= PROFILE_LIST_PAGE_SIZE) refreshClusters();
    else revalidateClusters();
  }, [
    guest,
    loadedClusterCount,
    loadedWorksCount,
    loadedSavedCount,
    loadedArticlesCount,
    refreshArticles,
    revalidateArticles,
    refreshClusters,
    refreshWorks,
    refreshSaved,
    revalidateClusters,
    revalidateWorks,
    revalidateSaved,
  ]);
  const reloadListsRef = useRef(reloadLists);
  reloadListsRef.current = reloadLists;
  // 第一次 load（首次 focus）时两个查询刚发出，不再重拉
  const listsLoadedOnceRef = useRef(false);
  // 过渡：回到页面时两个列表重拉，资料也后台 network-only 重拉一次。参考版主页常驻、只靠缓存更新与
  // 上传 / 新建元素完成后的 revalidate（m1738 / m1740）；本版没有上传队列，新建元素也还没经 urql（m1732
  // updateProfileQueriesForCreatedElement 没接），所以先留着。主页内的移除 / 移动 / 关注 / 拉黑已改由缓存更新。
  const refetchProfileRef = useRef(refetchProfile);
  refetchProfileRef.current = guest ? async () => undefined : refetchProfile;
  /** 过渡：新建元素后、排序失败后重拉两个列表与资料 */
  const load = useCallback(async () => {
    reloadListsRef.current();
    await refetchProfileRef.current().catch(() => undefined);
  }, []);
  // 传完了刷新列表（m1738 useLatestCompletedUpload → revalidate）：只看自己主页
  const latestCompletedUpload = useLatestCompletedUpload({ userId: isMyProfile ? (me?.id ?? null) : null, clusterId: null });
  const latestCompletedJobId = latestCompletedUpload?.jobId ?? null;
  useEffect(() => {
    if (latestCompletedJobId != null) load().catch(() => undefined);
  }, [latestCompletedJobId, load]);
  useFocusEffect(
    useCallback(() => {
      if (!listsLoadedOnceRef.current) {
        listsLoadedOnceRef.current = true;
        return;
      }
      reloadListsRef.current();
      refetchProfileRef.current().catch(() => undefined);
    }, []),
  );

  // m3332 handleRefresh：资料（含拉黑列表）与两个列表一起重拉
  const refresh = useCallback(async () => {
    // 游客没有要刷新的
    if (guest) return;
    setRefreshing(true);
    reloadListsRef.current();
    await refetchProfile().catch(() => undefined);
    setRefreshing(false);
  }, [guest, refetchProfile]);
  const loadError = !guest && profileQuery.error != null;
  const notFound = !guest && profileQuery.notFound && !profile;

  // 换页时退出多选：多选钩子在下面，先放个引用（scroll 钩子换页时调）
  const leavePageRef = useRef<() => void>(() => {});
  const {
    onInfoLayout,
    onHeaderLayout,
    headerHeight,
    pagerX,
    works: worksPage,
    saved: savedPage,
    collections: collectionsPage,
    articles: articlesPage,
    headerTop,
    collapse,
    collapseMax,
    revealProgress,
    activeScrollY,
    searchActiveSv,
    headerStyle,
    listRefOf,
    pagerRef,
    index,
    onIndexChange,
    goToPage,
    syncInactiveLists,
  } = useProfilePagerScroll({ width, topBarHeight, searchActive, onLeavePageRef: leavePageRef });

  // 换了账号、新的人没有文章：停在文章页的退回帖子页
  useEffect(() => {
    if (index === ARTICLES_PAGE && !hasArticles) onIndexChange(WORKS_PAGE);
  }, [index, hasArticles, onIndexChange]);

  // 顶栏浮在背景图上；背景图往上滚、下沿快到顶栏下沿时顶栏底色渐显
  const bannerHeight = profileBannerHeight(width, topBarHeight);
  const bannerRoom = bannerHeight - topBarHeight;
  const bannerStretch = useSharedValue(0);
  const topBarPinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -bannerStretch.get() }] }));
  const topBarBackground = useDerivedValue(() => interpolate(collapse.get(), [bannerRoom - TOP_BAR_FADE, bannerRoom], [0, 1], Extrapolation.CLAMP));

  // m3305（元素页）/ m3296（合集页）useTabReselect（6g）：isAtTop 取当前页滚动量（原 useProfileTabScrollSync.isAtTop）
  const reselectToken = useOwnTabToken();
  const profileFocused = useIsFocused();
  // 主页标签根、分栏在最左一栏时，右滑带出左边栏（2026-12-02 用户要求）
  useDrawerSwipeTarget('profile', profileFocused && isMyProfile && routeUserId == null && index === 0);
  useTabReselect({
    token: reselectToken,
    isActive: () => profileFocused,
    isAtTop: () => activeScrollY.get() <= 0.5,
    refresh: () => void refresh(),
    scrollToTop: () => listRefOf(index).current?.scrollToOffset({ offset: 0, animated: true }),
  });
  // 点顶栏回顶（state/scrollToTop）：当前分栏的列表
  useScrollToTopTarget(() => listRefOf(index).current?.scrollToOffset({ offset: 0, animated: true }));

  const { selectionMoveOpen, setSelectionMoveOpen, menuCollection, setMenuCollection, clearSelection, worksSelection, savedSelection, moveSelectedToCluster } =
    useProfileElementSelection({
      isMyProfile,
      setWorks,
      setSaved,
      scrollY0: worksPage.y,
      scrollY1: savedPage.y,
      load,
      profileFocused,
      index,
      routeKey: route.key,
    });
  leavePageRef.current = clearSelection;

  const tabs = useMemo<IconTab[]>(
    () => [
      { key: 'works', title: t('common.posts'), Icon: ImagesIcon, hasMenu: true },
      { key: 'saved', title: t('common.saved'), Icon: BookmarkIcon },
      { key: 'collections', title: t('common.clusters'), Icon: FolderIcon },
      ...(hasArticles ? [{ key: 'articles', title: t('profile.articles'), Icon: ArticleIcon }] : []),
    ],
    [t, hasArticles],
  );

  // ---- 交互 ----
  const [layoutSheetVisible, setLayoutSheetVisible] = useState(false);
  const [createSheetVisible, setCreateSheetVisible] = useState(false);
  // 建好合集（合集页「新建」卡片的单独面板、新建元素面板里的合集行都走这里）：
  // m3037 t1：createSheetSourceContext 'profile'、非子合集 → 选元素页「Ideas for {name}」（m2633）。
  // 主栈路由（与 Settings 同一层），主页栈类型里没有它
  const openSelectClusterElements = (clusterId: string, name: string) =>
    (navigation.navigate as (route: string, params: object) => void)('SelectClusterElements', { searchTerm: name, clusterId });
  // 发布一律在 AI 页让 AI 发（2026-12-18 用户要求；之前空态「添加作品」开 m3052 CreateSheet）：AI 发成后自己主页刷新列表
  // 只响应挂载之后的新建：挂载时首次 focus 已经拉过，不再因为之前建过（版本号 > 0）多拉一次
  const globalCreatedVersion = useGlobalCreateFlowStore((s) => s.createdVersion);
  const seenCreatedVersionRef = useRef(globalCreatedVersion);
  useEffect(() => {
    if (globalCreatedVersion === seenCreatedVersionRef.current) return;
    seenCreatedVersionRef.current = globalCreatedVersion;
    if (isMyProfile) load().catch(() => undefined);
  }, [globalCreatedVersion, isMyProfile, load]);
  const { shareSheetVisible, setShareSheetVisible, onSharePress, moreMenuVisible, closeMoreMenu, moreMenuGroups, onFollowPress, onRightPress, profileLink } =
    useProfileMoreMenu({ profile, isMyProfile, navigation, followPending, setFollowPending, blockPending, setBlockPending });

  const listHeaderHeight = headerTop + headerHeight;
  const listsReady = headerHeight > 0;
  const worksY = worksPage.y;
  const resetWorksScroll = useCallback(() => worksY.set(0), [worksY]);
  const listProps = (page: typeof worksPage) => ({
    listRef: page.listRef,
    scrollHandler: page.handler,
    headerHeight: listHeaderHeight,
    minScrollDistance: collapseMax,
    bottomInset: insets.bottom,
  });

  /** 顶栏左边：自己主页标签根是三道杠（开左边栏），其余（别人的、从别处推进来的自己主页）是返回 */
  const leftIsMenu = isMyProfile && !(routeUserId != null && navigation.canGoBack());

  /** 推入动画期间网格只画骨架，放完再挂载（2026-12-05 用户报进作者主页卡：三页网格在推入动画里一起挂） */
  const gridsReady = useEnterTransitionDone();
  // m3332 shouldLockBlockedUi = isBlockedByCurrentUser || 拉黑请求中：m3315 不画标签栏，
  // m3294 Pager 两页只留空容器、禁止左右滑（isPagerSwipeEnabled = !shouldLockBlockedUi）
  const isBlocked = !isMyProfile && !!profile?.isBlocked;
  const lockBlockedUi = isBlocked || blockPending;

  // 首次加载失败（还没有任何资料可显示）：整页错误态 + 重试
  // 本版：用户不存在（含对方拉黑了我，后端按不存在返回 null），不再一直显示骨架
  if (notFound) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <EmptyState title={t('profile.notFound')} />
      </SafeAreaView>
    );
  }

  if (loadError && !profile) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <LoadErrorState onRetry={() => void refresh()} />
      </SafeAreaView>
    );
  }

  const page = (
    <SafeAreaView testID="screen.profile" style={styles.container} edges={['left', 'right']}>
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1, backgroundColor: theme.colors.surfacePage }}>
        <CustomRefreshControl
          isRefreshing={refreshing}
          onRefresh={refresh}
          scrollY={activeScrollY}
          indicatorTop={insets.top + theme.spacing.lg}
          haptics={false}
          disabled={searchActiveSv}
          // 整页跟手往下走，顶栏留在原位，背景图放大变模糊（2026-12-23 用户要求）
          stretch={bannerStretch}
        >
          {listsReady && !gridsReady ? <MasonrySkeleton topInset={listHeaderHeight} /> : null}
          {listsReady && gridsReady ? (
            <HorizontalPager
              ref={pagerRef}
              pageCount={tabs.length}
              initialPage={WORKS_PAGE}
              pagerX={pagerX}
              lazy={false}
              swipeEnabled={!lockBlockedUi}
              onIndexChange={onIndexChange}
              onDragStart={syncInactiveLists}
              renderPage={(page) =>
                lockBlockedUi ? null : page === WORKS_PAGE ? (
                  <ProfilePostsPage
                    {...listProps(worksPage)}
                    ownerId={profile?.id ?? null}
                    elements={works}
                    loaded={worksLoaded}
                    onEndReached={worksQuery.fetchMore}
                    isMyProfile={isMyProfile}
                    // m3305 useOpenElementViewer（S6 / F12）
                    openById={worksViewer.openById}
                    openTile={worksViewer.openTile}
                    selection={worksSelection}
                    interaction={{ ...profileInteraction, enabled: profileFocused && index === WORKS_PAGE }}
                    // 列表按新样式重挂、从头开始，头部跟着展开
                    onLayoutChange={resetWorksScroll}
                  />
                ) : page === ARTICLES_PAGE ? (
                  <ProfileArticlesPage
                    {...listProps(articlesPage)}
                    elements={articlesQuery.elements}
                    onEndReached={articlesQuery.fetchMore}
                    openById={articlesViewer.openById}
                    interaction={{ ...profileInteraction, enabled: profileFocused && index === ARTICLES_PAGE }}
                  />
                ) : page === SAVED_PAGE ? (
                  <ProfileElementGrid
                    kind="saved"
                    {...listProps(savedPage)}
                    elements={saved}
                    loaded={savedLoaded}
                    onEndReached={savedQuery.fetchMore}
                    isMyProfile={isMyProfile}
                    onElementPress={savedViewer.openTile}
                    selection={savedSelection}
                    interaction={{ ...profileInteraction, enabled: profileFocused && index === SAVED_PAGE }}
                  />
                ) : (
                  <ProfileCollectionGrid
                    {...listProps(collectionsPage)}
                    collections={collections}
                    onEndReached={clustersQuery.loadMore}
                    isMyProfile={isMyProfile}
                    loaded={guest || clustersQuery.hasResolvedFirstPage}
                    onCollectionPress={(c) => navigation.navigate('UserClusterRoot', { clusterId: c.id })}
                    onCollectionLongPress={isMyProfile ? setMenuCollection : undefined}
                    onCreatePress={gate(() => setCreateSheetVisible(true))}
                  />
                )
              }
            />
          ) : null}

          <Animated.View style={[styles.header, { top: headerTop }, headerStyle]} pointerEvents="box-none" onLayout={onHeaderLayout}>
            <View style={styles.headerSurface} pointerEvents="box-none">
              <View onLayout={onInfoLayout} pointerEvents="box-none">
                <ProfileBanner source={profile?.banner} height={bannerHeight} topBarHeight={topBarHeight} stretch={bannerStretch} />
                {profile ? (
                  <ProfileInfo
                    profile={profile}
                    isMyProfile={isMyProfile}
                    followPending={followPending}
                    isBlocked={isBlocked}
                    onFollowsPress={gate(() => navigation.navigate('ProfileConnections', { userId: userId ?? undefined }))}
                    onSharePress={guest ? gate(onSharePress) : onSharePress}
                    onEditPress={gate(() => navigation.navigate('EditProfile' as never))}
                    onSocialPress={(key) => openSocialLink(profile, key)}
                    onWebsitePress={() => profile.websiteUrl && openWebsite(profile.websiteUrl)}
                    onFollowPress={onFollowPress}
                    // 聊天 C7：找或建私信，在当前栈推聊天页
                    // 私信要登录（2026-12-13 游客浏览），登录后接着打开
                    onMessagePress={() => requireSignIn(() => openDirectChat(profile.id))}
                    onTipPress={() => requireSignIn(() => setTipping(true))}
                  />
                ) : (
                  <ProfileInfoSkeleton isMyProfile={isMyProfile} />
                )}
              </View>
              {lockBlockedUi ? null : (
                <ExpandingIconTabBar
                  tabs={tabs}
                  pagerX={pagerX}
                  layoutWidth={width}
                  activeIndex={index}
                  testIDPrefix="profile.tab"
                  primary="icon"
                  onTabPress={goToPage}
                  onMenuPress={() => setLayoutSheetVisible(true)}
                />
              )}
            </View>
          </Animated.View>

          <Animated.View style={[TOP_BAR_LAYER, topBarPinStyle]} pointerEvents="box-none">
            <ProfileTopBar
              topInset={insets.top}
              backgroundProgress={topBarBackground}
              isMyProfile={isMyProfile}
              username={profile?.username ?? ''}
              avatar={profile?.avatar ?? null}
              revealProgress={revealProgress}
              // 主页标签根 = 三道杠开左边栏；自己的主页但带 userId 参数 = 从别的页面推进来（聊天里点自己头像等），是返回
              leftKind={leftIsMenu ? 'menu' : 'back'}
              onLeftPress={leftIsMenu ? openHomeDrawer : navigation.goBack}
              onSearchPress={gate(() => setSearchActive(true))}
              onRightPress={guest ? gate(onRightPress) : onRightPress}
            />
          </Animated.View>

          {searchActive ? (
            <View style={styles.searchLayer} pointerEvents="box-none">
              <ProfileSearchOverlay
                userId={userId}
                username={profile?.username ?? ''}
                avatar={profile?.avatar ?? null}
                onClose={closeSearch}
                onCollectionPress={(collection) => navigation.navigate('UserClusterRoot', { clusterId: collection.id })}
                // m3323 主页内搜索结果同样带 source { kind: 'profile' }，经 useOpenElementViewer 打开（S6 / F12）
                elementViewerSource={elementViewerSource}
                onOpenViewer={navigateToElementViewer}
              />
            </View>
          ) : null}
        </CustomRefreshControl>
      </BlurTargetView>
      {/* 单列样式卡片上的「…」弹窗和评论弹窗（同首页） */}
      <PostMenuHost blurTarget={blurTargetRef} />
      <CommentSheetHost />
      <ProfileFeedLayoutSheet visible={layoutSheetVisible} onClose={() => setLayoutSheetVisible(false)} />
      <SheetMenuModal visible={moreMenuVisible} onClose={closeMoreMenu} groups={moreMenuGroups} />
      {/* 分享主页：四种卡片样式面板（和合集分享共用 ShareClusterSheet，名称传空 → 归属行只画用户药丸） */}
      <ShareClusterSheet
        visible={shareSheetVisible}
        link={profileLink}
        elements={works}
        clusterName=""
        ownerUsername={profile?.username ?? ''}
        ownerAvatar={profile?.avatar ?? null}
        onClose={() => setShareSheetVisible(false)}
      />

      {profile && !isMyProfile ? (
        <SendCreditsDialog
          visible={tipping}
          onClose={() => setTipping(false)}
          kind="tip"
          name={profile.name}
          onSend={async (amount, requestId) => {
            await tipUser(profile.id, amount, requestId);
            useToastStore.getState().showSuccess({ text: t('sendCredits.tipDone') });
          }}
        />
      ) : null}
      <CreateClusterSheet visible={createSheetVisible} onClose={() => setCreateSheetVisible(false)} onCreated={openSelectClusterElements} />
      {isMyProfile ? (
        <MoveToClusterSheet
          visible={selectionMoveOpen}
          collections={collections}
          onSelect={moveSelectedToCluster}
          onClose={() => setSelectionMoveOpen(false)}
        />
      ) : null}
      {isMyProfile ? (
        <ProfileClusterMenuSheet
          collection={menuCollection}
          onClose={() => setMenuCollection(null)}
          onOpenDetails={(clusterId) => (navigation.navigate as (route: string, params: object) => void)('EditCluster', { clusterId })}
          onChanged={revalidateClusters}
        />
      ) : null}
    </SafeAreaView>
  );

  return page;
}

/** 动画组件的样式用普通对象 */
const TOP_BAR_LAYER = { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 } as const;

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  header: { position: 'absolute', left: 0, right: 0, zIndex: 10 },
  headerSurface: { backgroundColor: theme.colors.surfacePage },
  searchLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40 },
}));
