/**
 * 对应m3433 HomeScreen（路由 HomeRoot）。
 * 参考版：SafeAreaView(edges left/right) 里一个横向 Pager（m3295 Pager），第 0 页 For You、第 1 页 Following，
 * 顶栏（m3464 HomeHeader）中间是 For You / Following 标签。
 * 参考版 For You 首次进入还有 "Hold to save" 手势提示和联系人同步卡片，这里没做。
 *
 * 本版结构（2026-11-29 用户要求照同类产品首页改）：
 * - 顶栏 TabTitleHeader：标题行（12-15 前中间是 QUIRK，现在是频道栏，见下；左三道杠开侧边栏；右边的搜索按钮 2026-11-30 加、2026-12-05 搜索回到底栏后去掉；
 *   右上角画布 Logo 2026-11-29 挪去搜索页、2026-12-12 用户要求挪回首页；2026-12-16 用户要求画布挪进侧边栏，
 *   右上角换成搜索按钮 HomeSearchButton（点了立刻切到搜索页，搜索框在搜索页上展开），底栏原搜索格改成探索；2026-12-21 搜索回到底栏后，用户要求去掉右上角搜索按钮，右边留等宽空位），下面是频道栏 ChannelBar（广场 / 关注 /
 *   频道广场加进来的 #话题，channels.ts）。11-29 同日用户改：顶部原来的「关注 / 发现」主标签去掉，关注挪进频道栏放推荐右边，
 *   推荐、关注常驻；标题行改回 QUIRK。2026-12-05 用户要求：「推荐」改叫「广场」，Spotlight 和六个官方频道去掉
 * - 一个横向 pager（HomePages）：一个频道一页，顺序 = 我的频道。打开首页停在推荐（用户要求，记忆 home-first-landing）
 * - 频道栏右端加号开管理面板（11-29 用户要求：箭头换加号、面板从屏幕底部滑出盖到状态栏下沿）：增删、长按拖动排序；
 *   我的频道一变，pager 按新顺序重建，停在原来的频道（被删了就回推荐）。
 *   面板要盖住底栏，挂在 MainNavigator 最外层（GlobalChannelPanel），这里只开关 + 给它当前频道和切页回调
 * - 左右切频道（横滑开始 / 点频道栏）时标题行和频道栏露出来，切到新频道轻震一下（selectionAsync，跟设置里的震动开关）
 * - 底栏首页按钮重复点不切页，只让当前页回顶 / 刷新（6g，useTabListReselect 直接用底栏 token）
 * - 2026-12-15 用户要求（同短视频类产品首页）：QUIRK 标题去掉，频道栏挪进标题行中间当主标题（左三道杠、右画布 Logo 不变）；
 *   顶栏完全透明（TabTitleHeader transparent）；频道栏右端加号去掉，长按频道栏开管理面板
 * - 顶栏随滚动收起（2026-12-19 用户要求：上滑自然收起、下滑自然展开）：照m3469 useHomeChrome（跟手 / 限速露出 / 松手吸附），
 *   收起距离 = 状态栏 + 标题行，整块一起滑走、标题行渐隐（顶栏透明，状态栏那段没有底色，收满后内容直接透到最上面）。
 *   12-15 ～ 12-19 曾常驻不收（收起距离给 0）；11-29 ～ 12-15 也是这样收起。
 */
import { useIsFocused, useNavigation, type NavigationProp } from '@react-navigation/native';
import { BlurTargetView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions, type ViewInstance } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { HorizontalPagerHandle } from '../../components/HorizontalPager';
import { SafeAreaView } from '../../components/SafeAreaView';
import { TabTitleHeader } from '../../components/TabTitleHeader';
import { openHomeDrawer, useDrawerSwipeTarget } from './HomeDrawerLayout';
import { elementViewerRouteName, elementViewerRouteParams, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import type { HomeStackParamList } from '../../navigation/types';
import { HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';
import { CommentSheetHost } from '../element/comments/CommentSheetHost';
import { PostMenuHost } from '../element/post/PostMenu';
import { HOME_FOR_YOU_KEY, HomePages } from './HomePages';
import { headerListId, useCollapsibleHeader } from '../../components/collapsibleHeader';
import { ChannelBar } from './ChannelBar';
import { closeChannelPanel, openChannelPanel, setChannelPanelHandlers, useChannelPanelOpen, useChannelPanelShown } from './GlobalChannelPanel';
import { useIsSignedIn } from '@quirk/data/state/session';
import { setHomeFeedLayout } from '../../state/homeFeedLayout';
import { CHANNEL_FOR_YOU, syncHomeChannels, useHomeChannels } from './channels';
import { useHapticsEnabled } from '../../state/preferences';
import { scrollActiveToTop } from '../../state/scrollToTop';

const switchToMasonry = () => setHomeFeedLayout('masonry');

export function HomeScreen() {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { width } = useWindowDimensions();
  const { theme } = useUnistyles();
  // 「…」弹窗毛玻璃要模糊的内容（安卓，见 GlassBackdrop）
  const blurTargetRef = useRef<ViewInstance>(null);
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { mine } = useHomeChannels();

  // m3469 useHomeChrome；收起距离 = 状态栏 + 标题行（频道栏就在标题行里，整块收走，见文件头）
  const { headerChrome, activateList, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(
    insets.top + HEADER_CONTENT_HEIGHT,
    headerListId(HOME_FOR_YOU_KEY),
  );

  // 一个频道一页（推荐、关注常驻在最前）。
  // 管理面板在屏幕上（打开到收起动画放完）时不跟着「我的频道」变：分页按 key 整个重建，每次增删都会把已挂的几页 feed
  // 卸了重挂，正好和面板里格子的飞行动画挤在同一帧（2026-12-05 用户报卡）。面板收完了一次性换成最新的；面板盖着首页，看不出差别
  const panelShown = useChannelPanelShown();
  const [pageKeys, setPageKeys] = useState(mine);
  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const [currentKey, setCurrentKey] = useState(CHANNEL_FOR_YOU);
  if (!panelShown && pageKeys !== mine) {
    setPageKeys(mine);
    // 当前频道被删掉了 → 回推荐。和换 key 放在同一次渲染里：分页重建时 initialPage 按它算，晚一拍就会落到别的页
    if (!mine.includes(currentKey)) setCurrentKey(CHANNEL_FOR_YOU);
  }
  const pageKeysStale = pageKeys !== mine;
  const index = Math.max(0, pageKeys.indexOf(currentKey));
  // 频道滑到最左一栏时，再往右滑带出左边栏（2026-12-02 用户要求）
  useDrawerSwipeTarget('home', isFocused && index === 0);
  const pagerX = useSharedValue(index * width);
  // 推荐一开始就挂，相邻页（常驻顺序 关注 / 推荐；参考版 For You / Following 同时挂载）跟着 mountedKeys 预挂
  const [visitedKeys, setVisitedKeys] = useState<ReadonlySet<string>>(() => new Set([HOME_FOR_YOU_KEY]));
  // 访问过的 + 当前左右相邻的页（横滑时相邻页已有内容）
  const mountedKeys = useMemo(() => {
    const keys = new Set(visitedKeys);
    for (const i of [index - 1, index + 1]) {
      const key = pageKeys[i];
      if (key != null) keys.add(key);
    }
    return keys;
  }, [index, pageKeys, visitedKeys]);
  // 整块顶栏（状态栏 + 标题行）展开时的高度，列表顶部留这么多
  const [headerHeight, setHeaderHeight] = useState(0);

  // 频道目录 / 我的频道和服务端对一次（跟账号走，本机 MMKV 只当缓存；离线静默失败）；游客登录后再对一次
  const signedIn = useIsSignedIn();
  useEffect(() => {
    void syncHomeChannels();
  }, [signedIn]);

  // pager 重建后指示条 / 频道颜色的横向位置对上当前页（当前频道被删时上面换 key 那次渲染已经改回推荐）
  useEffect(() => {
    pagerX.set(Math.max(0, pageKeys.indexOf(currentKey)) * width);
    // 只在频道顺序变了时对齐（翻页时 pager 自己写 pagerX）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKeys]);

  // 切频道时轻震一下（11-29 用户要求；跟着设置里的「震动反馈」开关，同 CustomPressable）
  const hapticsEnabled = useHapticsEnabled();
  const onIndexChange = useCallback(
    (i: number) => {
      const key = pageKeys[i];
      if (key == null) return;
      setCurrentKey(key);
      setVisitedKeys((keys) => (keys.has(key) ? keys : new Set(keys).add(key)));
      activateList(headerListId(key));
      if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    },
    [activateList, hapticsEnabled, pageKeys],
  );
  // 切频道（横滑开始 / 点频道栏）时把标题行和频道栏露出来（11-29 用户要求；以前是收起就保持收起、目标列表对齐）
  const onDragStart = revealHeader;
  const goToPage = useCallback(
    (i: number) => {
      const key = pageKeys[i];
      if (key == null || i === index) return;
      setVisitedKeys((keys) => (keys.has(key) ? keys : new Set(keys).add(key)));
      revealHeader();
      pagerRef.current?.goToPage(i);
    },
    [index, pageKeys, revealHeader],
  );

  // 管理面板（GlobalChannelPanel，挂在 MainNavigator 最外层才能盖住底栏）要用的「当前频道 / 切到某频道」，
  // 每次变了同步一遍；离开首页时收起（面板在导航器外面，不跟着 HomeScreen 卸载）
  const panelOpen = useChannelPanelOpen();
  useEffect(() => {
    setChannelPanelHandlers(currentKey, (key) => {
      if (!pageKeysStale) {
        goToPage(pageKeys.indexOf(key));
        return;
      }
      // 面板里改过频道还没换进分页（面板正在收）：先记下要去的频道，收完重建分页时 initialPage 落在它上面
      setCurrentKey(key);
      setVisitedKeys((keys) => (keys.has(key) ? keys : new Set(keys).add(key)));
      activateList(headerListId(key));
      revealHeader();
    });
  }, [activateList, currentKey, goToPage, pageKeys, pageKeysStale, revealHeader]);
  useEffect(() => {
    if (!isFocused && panelOpen) closeChannelPanel();
  }, [isFocused, panelOpen]);

  // S6 / F12：各 feed 经 openElementViewer 打开元素页（viewer store 带列表与 loadMore），这里只负责导航
  const onOpenViewer = useCallback(
    (params: ElementViewerNavigateParams) => navigation.navigate(elementViewerRouteName(params), elementViewerRouteParams(params)),
    [navigation],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.content}>
        <BlurTargetView ref={blurTargetRef} style={{ flex: 1, backgroundColor: theme.colors.surfacePage }}>
          <HomePages
            // 我的频道变了（增删 / 排序）就按新顺序重建 pager，停在当前频道
            key={pageKeys.join('|')}
            pagerRef={pagerRef}
            pagerX={pagerX}
            pageKeys={pageKeys}
            initialPage={index}
            mountedKeys={mountedKeys}
            onIndexChange={onIndexChange}
            onDragStart={onDragStart}
            isFocused={isFocused}
            onRevealHeader={revealHeader}
            headerHeight={headerHeight}
            headerChrome={headerChrome}
            onOpenViewer={onOpenViewer}
          />
          <TabTitleHeader
            // 两种首页布局都纯透明（2026-12-21 用户试过实底和毛玻璃后定）
            transparent
            topInset={insets.top}
            onMenuPress={openHomeDrawer}
            menuTestID="home.openMenu"
            rootStyle={rootStyle}
            contentStyle={contentStyle}
            collapsed={collapsed}
            onRevealHeader={revealHeader}
            onLayout={setHeaderHeight}
            center={
              <ChannelBar
                channels={pageKeys}
                activeIndex={index}
                pagerX={pagerX}
                layoutWidth={width}
                // 点当前频道：列表回顶（点屏幕顶部回顶，state/scrollToTop，2026-12-19）
                onChannelPress={(i) => (i === index ? scrollActiveToTop() : goToPage(i))}
                onLongPress={() => {
                  revealHeader();
                  openChannelPanel();
                }}
              />
            }
          />
        </BlurTargetView>
        {/* 时间线帖子的「…」弹窗（三个流共用一个，2026-12-18）：毛玻璃，放在被模糊的内容外面 */}
        <PostMenuHost blurTarget={blurTargetRef} onSwitchToMasonry={switchToMasonry} />
        <CommentSheetHost />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  safeArea: { flex: 1, backgroundColor: theme.colors.surfacePage },
  content: { flex: 1 },
}));
