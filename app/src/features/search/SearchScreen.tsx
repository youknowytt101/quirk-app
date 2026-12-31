/**
 * 搜索页（m3496 SearchScreen / SearchBody，路由见 m3495 SearchNavigator）。
 *
 * 结构（本版 2026-11-29 用户要求，偏离参考版）：
 * - container：flex 1，底色 colors.surfacePage
 * - 顶栏：和全站顶栏同规格（内容高 HEADER_CONTENT_HEIGHT 48、左右 HEADER_HORIZONTAL_INSET 16、控件间距 8，
 *   同主页顶栏 ProfileTopBar）；左侧三道杠 + 搜索输入框（SearchInput，高 40，占满剩下的宽）。2026-12-09 用户要求去掉最左返回键，2026-12-16 加回，搜索重回底栏后改为打开侧边栏；
 *   右边画布按钮 2026-11-29 从首页挪来、2026-12-12 用户要求挪回首页右上角。
 *   2026-11-29 用户要求：顶栏不透明、随滚动收起 —— 同首页那套 useCollapsibleHeader（底色 colors.surfacePage，
 *   上滑整块收走含状态栏那段、下滑拉回来，标题行同时渐隐），收起距离 = insets.top + HEADER_CONTENT_HEIGHT。
 *   收起只跟默认页当前标签的列表走；切到联想 / 结果时先把顶栏拉回来（那两态上面还有标签栏，不参与收起）。
 *   参考版输入框在底部动态栏的 global-search 内容态（m2178），本版底栏保持默认五格不变形，搜索页像独立页面。
 *   入口：2026-11-29 ～ 12-16 是底栏「搜索」格（那时聚焦会让那一格显示选中）；2026-12-16 用户要求底栏那格改回探索页，
 *   入口挪到首页右上角（点了 fade 进本页，搜索框从按钮的位置往左展开，见 enter）。
 *   现在入口回到底栏搜索格（12-21 首页右上角按钮去掉），再点搜索格聚焦输入框。
 * - 默认（没进搜索态、没出结果）：SearchHome，两个标签页「探索」「当前趋势」（2026-12-23 用户要求，热门帖子去掉；之前是话题榜 + 热门帖子），替代参考版落地页（标题 + 推荐搜索）。
 *   标签栏在搜索框下面，是顶栏的一部分，跟着一起收起；切标签时放出来。停在哪个标签记在本页，搜完回来还在原来那个
 * - 搜索态（2026-12-16 用户要求，照同类产品 Instagram）：点搜索框进入，内容区换成 SearchRecents（最近搜索，替代参考版最近搜索抽屉 m3498），
 *   输入框右边出「取消」；最近搜索不再默认列在默认页上。键盘收起不退出搜索态，「取消」或系统返回才退出（清空输入和结果，回默认页）
 * - 搜索态左边的菜单键收起来，搜索框占满（2026-12-22，照同类产品）；从联想 / 用户结果进过的主页记进「最近」
 * - 按颜色搜索（m3496 的颜色按钮 + 取色器）去掉了
 * - 底部留白 = getSearchScreenBottomContentInset(安全区底)（给底栏留位）
 *
 * 搜索可用性由远程开关决定（m3239 useIsSearchMaintenanceEnabled，默认 false = 可用）。
 * 第一轮截图时线上开着维护开关（输入框不可编辑），那是当时的服务端状态，不是固定行为；
 *
 * 可用时的状态（m3496 useSearchScreenController 的 query / committedQuery；本版用 searchActive 代替 isFocused）：
 * - 搜索态、输入和已提交的词不同：联想列表（m3508 SearchTypeahead）
 * - 已提交（键盘搜索键、点最近搜索、点联想关键词）：结果（m3504 SearchResults）
 * - 搜索态、没输入：SearchRecents
 * - 其余：SearchHome
 * 提交时记一条搜索历史（RememberGlobalSearchHistorySearchTerm）。
 */
import { BlurTargetView } from 'expo-blur';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Platform, Text, View, useWindowDimensions, type ViewInstance, type TextInputInstance } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { ScrollToTopLayer } from '../../components/ScrollToTopLayer';
import { HamburgerIcon } from '../../components/icons/SvgIcons';
import { openHomeDrawer, useDrawerSwipeTarget } from '../home/HomeDrawerLayout';

import { useCollapsibleHeader } from '../../components/collapsibleHeader';
import type { HorizontalPagerHandle } from '../../components/HorizontalPager';
import { ExpandingIconTabBar, TAB_BAR_HEIGHT, type IconTab } from '../../components/ExpandingIconTabBar';
import { CompassIcon, TrendingUpIcon } from '../../components/icons';
import { repositories } from '@quirk/data';
import { elementViewerRouteName, elementViewerRouteParams, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import type { SearchTypeaheadItem } from '@quirk/data/models/search';
import { HEADER_CONTENT_HEIGHT, HEADER_HORIZONTAL_INSET, HEADER_ICON_SIZE, getSearchScreenBottomContentInset } from '../../theme/barConstants';
import { scrollActiveToTop } from '../../state/scrollToTop';
import { useTabBarStore } from '../../state/tabBarStore';
import { CommentSheetHost } from '../element/comments/CommentSheetHost';
import { PostMenuHost } from '../element/post/PostMenu';
import { SEARCH_HOME_TABS, SearchHome, searchHomeListId, type SearchHomeTab } from './SearchHome';
import { SearchRecents } from './SearchRecents';
import { SEARCH_INPUT_HEIGHT, SearchInput } from '../../components/SearchInput';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';
import { SearchResults } from './SearchResults';
import { SearchTypeahead } from './SearchTypeahead';
import { useGlobalSearchRequestStore } from '../../state/globalSearchRequest';
import { useSearchTypeahead } from '@quirk/data/queries/searchQueries';
import { useSearchHistory } from '@quirk/data/queries/useSearchHistory';

/** 内容从顶栏下面开始：顶栏内容高 48（全站 HEADER_CONTENT_HEIGHT） */
const TOP_BAR_CLEARANCE = HEADER_CONTENT_HEIGHT;
/** 进场时搜索框展开时长（见下面 enter） */
const SEARCH_ENTER_MS = MOTION_DURATION.base;
/** 默认页两个标签的图标 */
const HOME_TAB_ICONS: Record<SearchHomeTab, IconTab['Icon']> = { explore: CompassIcon, trending: TrendingUpIcon };

type Navigation = { navigate: (route: string, params?: object) => void };

export function SearchScreen({ navigation }: { navigation: Navigation }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // 「…」弹窗毛玻璃要模糊的内容（安卓，见 GlassBackdrop）
  const blurTargetRef = useRef<ViewInstance>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [query, setQuery] = useState('');
  /** 搜索态：点搜索框进入，「取消」/ 系统返回退出（见文件头 2026-12-16） */
  const [searchActive, setSearchActive] = useState(false);
  const searchInputRef = useRef<TextInputInstance | null>(null);
  const [committed, setCommitted] = useState<string | null>(null);

  const availability = repositories.search.getAvailability();
  const editable = availability === 'available';
  const bottomContentInset = getSearchScreenBottomContentInset(insets.bottom);

  // m3496 → m3510 useSearchHistory（S4 迁 urql）。显示搜索词和去过的人（访问过的合集条目没做 UI）
  const searchHistory = useSearchHistory({ enabled: editable });
  const { rememberSearchTerm, rememberVisitedUser } = searchHistory;

  const commit = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      if (!trimmed) return;
      setQuery(trimmed);
      setCommitted(trimmed);
      void rememberSearchTerm(trimmed);
    },
    [rememberSearchTerm],
  );

  // 带词打开（m3496 t27 / t28 + m2066 useGlobalSearchRequestStore，从元素描述点标签等进来，见 globalSearchRequest.ts）：
  // 页面聚焦且有待处理请求时，下一轮事件循环清掉请求并应用——收键盘、提交搜索词
  // （m3521 getSearchLinkApplyDelayMs 只给 products 结果页延时，本版没有 Products 标签，都是 0）。
  // 提交新词会回到第一个标签（热门），所以 resultTab 不用另切（暂无调用方）。
  // 待确认：原 applyGlobalSearchRequest 是否也记搜索历史，这里沿用提交逻辑（会记）
  const isFocused = useIsFocused();
  const pendingRequest = useGlobalSearchRequestStore((s) => s.pendingRequest);
  useEffect(() => {
    if (!isFocused || pendingRequest == null) return;
    const timer = setTimeout(() => {
      useGlobalSearchRequestStore.getState().clearPendingRequest(pendingRequest);
      if (!editable || !pendingRequest.searchTerm.trim()) return;
      Keyboard.dismiss();
      searchInputRef.current?.blur();
      commit(pendingRequest.searchTerm);
    }, 0);
    return () => clearTimeout(timer);
  }, [isFocused, pendingRequest, editable, commit]);

  const handleChangeText = useCallback((text: string) => {
    setQuery(text);
    // 清空输入回到最近搜索
    if (!text.trim()) setCommitted(null);
  }, []);

  /** 退出搜索态：清空输入和结果，收键盘，回默认页 */
  const cancelSearch = useCallback(() => {
    searchInputRef.current?.blur();
    Keyboard.dismiss();
    setQuery('');
    setCommitted(null);
    setSearchActive(false);
  }, []);
  const inSearch = searchActive || committed !== null;
  // 系统返回：在搜索态 / 结果页先退回默认页，不离开搜索页
  useEffect(() => {
    if (!isFocused || !inSearch) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelSearch();
      return true;
    });
    return () => sub.remove();
  }, [isFocused, inSearch, cancelSearch]);

  // 【本版 2026-11-28】联想只在输入和已提交的词不同时出：以前结果页上搜索框一聚焦联想就盖掉结果。
  // 不看输入框有没有焦点（2026-12-22）：网页版一按下联想就先失焦，按焦点收起的话点不中
  const showTypeahead = editable && searchActive && query.trim().length > 0 && query.trim() !== committed;

  // 联想（m3496 → m3512 useSearchTypeahead：trim 后防抖 300ms，词 + 用户 / 合集两个查询，S4 迁 urql）。
  // 列表顺序沿用之前：词 → 用户 → 合集
  const typeaheadQuery = useSearchTypeahead({ searchTerm: query, enabled: showTypeahead });
  const typeahead = useMemo<SearchTypeaheadItem[]>(() => {
    if (!showTypeahead) return [];
    return [
      ...typeaheadQuery.suggestions.map((term): SearchTypeaheadItem => ({ kind: 'term', id: `term-${term}`, searchTerm: term })),
      ...typeaheadQuery.users.map((u): SearchTypeaheadItem => ({
        kind: 'user',
        id: u.id,
        username: u.username,
        name: u.name,
        avatar: u.avatar,
        isVerified: u.isVerified,
      })),
      ...typeaheadQuery.clusters.map((c): SearchTypeaheadItem => ({
        kind: 'cluster',
        id: c.id,
        name: c.name,
        ownerUsername: c.ownerUsername,
        elementCount: c.elementCount,
        cover: c.cover,
      })),
    ];
  }, [showTypeahead, typeaheadQuery.suggestions, typeaheadQuery.users, typeaheadQuery.clusters]);
  const typeaheadLoading = typeaheadQuery.loading || typeaheadQuery.isDebouncing;

  // m3521 getSearchBarAutoFocus 进页自动聚焦弹键盘；本版进页不弹，点输入框或再点底栏搜索时才聚焦。
  // 默认页的标签：停在最左一个时再右滑才带出侧边栏
  const [homeTab, setHomeTab] = useState(0);
  const homePagerX = useSharedValue(0);
  const homePagerRef = useRef<HorizontalPagerHandle>(null);
  useDrawerSwipeTarget('search', isFocused && !inSearch && homeTab === 0);
  useFocusEffect(
    useCallback(() => {
      const focusSearchInput = () => {
        const input = searchInputRef.current;
        if (!editable || !input) return;
        // 安卓和手机浏览器收起键盘后输入框可能还有焦点，直接 focus 不会再弹键盘。
        if (Platform.OS !== 'ios' && input.isFocused() && !Keyboard.isVisible()) input.blur();
        input.focus();
      };
      useTabBarStore.setState({ focusSearchInput });
      return () => {
        // 带词搜索能再压一层搜索页，旧页失焦时只清自己登记的动作。
        if (useTabBarStore.getState().focusSearchInput === focusSearchInput) useTabBarStore.setState({ focusSearchInput: null });
      };
    }, [editable]),
  );

  // Search 在根栈上，元素 / 合集 / 主页 / 画布路由都在嵌套栈里：显式经根栈的 Explore 导航器（m2278 根栈注册了 EXPLORE）
  // 推进去，React Navigation 7 不会自动去嵌套栈里找路由；返回时回到搜索页。
  // 待确认：参考版 m3496 是 navigate(USER_CLUSTER_ROOT, { screen: USER_CLUSTER, params }) 由哪个栈接住。
  const pushInExplore = (screen: string, params?: object) => navigation.navigate('Explore', { screen, params });
  // S6 / F12：结果标签经 useOpenElementViewer 打开元素页（带列表与 loadMore），这里只负责导航
  const openElement = useCallback(
    (params: ElementViewerNavigateParams) =>
      navigation.navigate('Explore', { screen: elementViewerRouteName(params), params: elementViewerRouteParams(params) }),
    [navigation],
  );
  const openCluster = (clusterId: string) => pushInExplore('UserClusterRoot', { clusterId });
  const openProfile = (userId: string) => {
    void rememberVisitedUser(userId);
    pushInExplore('Profile', { userId });
  };

  const resultsTerm = editable && !showTypeahead ? committed : null;
  const contentTop = insets.top + TOP_BAR_CLEARANCE;

  // 顶栏随滚动收起（同首页 m3469 useHomeChrome）：整块含状态栏那段一起收走
  const homeTop = contentTop + TAB_BAR_HEIGHT;
  const { headerChrome, activateList, revealHeader, rootStyle, contentStyle, collapsed } = useCollapsibleHeader(homeTop, searchHomeListId(SEARCH_HOME_TABS[0]));
  const onHomeTabChange = useCallback(
    (index: number) => {
      setHomeTab(index);
      const key = SEARCH_HOME_TABS[index];
      if (key != null) activateList(searchHomeListId(key));
    },
    [activateList],
  );
  const homeTabs = SEARCH_HOME_TABS.map((key) => ({ key, title: t(`search.${key}`), Icon: HOME_TAB_ICONS[key] }));
  // 联想 / 结果态不参与收起：切过去先把顶栏拉回来（不然搜索框停在屏幕外）
  const chromeHidden = showTypeahead || resultsTerm !== null || searchActive;
  useEffect(() => {
    if (chromeHidden) revealHeader();
  }, [chromeHidden, revealHeader]);

  // 进场：搜索框从首页右上角搜索按钮的位置（右缘、40 宽的圆）往左展开成整条，菜单键淡入（2026-12-16 用户要求首页按钮点了立刻切页，
  // 展开从首页挪到这里播；减速曲线同主页顶栏搜索框 ProfileTopBar）。量到可用宽度后才开始
  const enter = useSharedValue(0);
  const [slotWidth, setSlotWidth] = useState(0);
  useEffect(() => {
    if (slotWidth > 0 && enter.get() === 0) enter.set(withTiming(1, { duration: SEARCH_ENTER_MS, easing: MOTION_EASING.decelerate }));
  }, [enter, slotWidth]);
  const growStyle = useAnimatedStyle(() => ({
    width: slotWidth > 0 ? interpolate(enter.get(), [0, 1], [SEARCH_INPUT_HEIGHT, slotWidth]) : SEARCH_INPUT_HEIGHT,
  }));
  const menuStyle = useAnimatedStyle(() => ({ opacity: enter.get() }));

  return (
    <View style={styles.container}>
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1, backgroundColor: theme.colors.surfacePage }}>
        {showTypeahead ? (
          <View style={[styles.content, { paddingTop: contentTop }]}>
            <SearchTypeahead
              query={query.trim()}
              items={typeahead}
              loading={typeaheadLoading}
              bottomInset={bottomContentInset}
              onTermPress={commit}
              onTermFill={handleChangeText}
              onUserPress={openProfile}
              onClusterPress={openCluster}
            />
          </View>
        ) : resultsTerm !== null ? (
          <View style={[styles.content, { paddingTop: contentTop }]}>
            <SearchResults
              searchTerm={resultsTerm}
              focused={isFocused}
              bottomInset={bottomContentInset}
              onOpenViewer={openElement}
              onProfilePress={openProfile}
            />
          </View>
        ) : searchActive ? (
          <SearchRecents
            // 维护态不列最近搜索（远程开关运行中可能变，暂停的查询会留着旧数据），所以点最近搜索时一定可用
            items={editable ? searchHistory.items : []}
            onTermPress={commit}
            onUserPress={openProfile}
            onForget={(item) => void searchHistory.forgetHistoryItem(item)}
            onClear={() => void searchHistory.clearHistory()}
            topInset={contentTop}
            bottomInset={bottomContentInset}
          />
        ) : (
          <SearchHome
            active={isFocused}
            onOpenViewer={openElement}
            onTopicPress={commit}
            topInset={homeTop}
            bottomInset={bottomContentInset}
            index={homeTab}
            pagerRef={homePagerRef}
            pagerX={homePagerX}
            onIndexChange={onHomeTabChange}
            onDragStart={revealHeader}
            headerChrome={headerChrome}
          />
        )}

        <Animated.View style={[styles.topBar, { height: chromeHidden ? contentTop : homeTop, paddingTop: insets.top }, rootStyle]}>
          <Animated.View style={[styles.topBarRow, contentStyle]}>
            {/* 按钮和输入框以外的地方点了回顶（2026-12-19，state/scrollToTop），垫在最下层 */}
            <ScrollToTopLayer />
            {/* 左上角菜单沿用返回键的宽度，左边让出 HEADER_CONTROL_SIZE + spacing.xs */}
            {inSearch ? null : (
              <Animated.View style={menuStyle}>
                <HeaderIconButton
                  accessibilityLabel={t('a11y.menu')}
                  onPress={() => {
                    Keyboard.dismiss();
                    openHomeDrawer();
                  }}
                  Icon={<HamburgerIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />}
                  testID="search.openMenu"
                />
              </Animated.View>
            )}
            {/* 进场展开（见 enter）：外层占满剩下的宽，里面的框右缘贴住、宽度从按钮大小往左长到占满 */}
            <View style={styles.searchSlot} onLayout={(e) => setSlotWidth(e.nativeEvent.layout.width)}>
              <Animated.View style={[styles.searchGrow, growStyle]}>
                <SearchInput
                  value={query}
                  onChangeText={handleChangeText}
                  onSubmitEditing={() => commit(query)}
                  onFocus={() => setSearchActive(true)}
                  inputRef={searchInputRef}
                  // 参考版维护态下占位文案仍是 landingPlaceholder（见 38_SearchScreen/normal.xml）
                  placeholder={t('search.landingPlaceholder')}
                  editable={editable}
                />
              </Animated.View>
            </View>
            {inSearch ? (
              <CustomPressable accessibilityRole="button" onPress={cancelSearch} hitSlop={8} style={styles.cancel} testID="search.cancel">
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </CustomPressable>
            ) : null}
          </Animated.View>
          {chromeHidden ? null : (
            <Animated.View style={[styles.homeTabs, contentStyle]}>
              <ExpandingIconTabBar
                tabs={homeTabs}
                pagerX={homePagerX}
                layoutWidth={width}
                activeIndex={homeTab}
                testIDPrefix="search.tab"
                onActivePress={scrollActiveToTop}
                onTabPress={(i) => {
                  revealHeader();
                  homePagerRef.current?.goToPage(i);
                }}
              />
            </Animated.View>
          )}
        </Animated.View>
        {/* 顶栏收起后，状态栏下面接住点击：放出顶栏并回顶（同 TabTitleHeader collapsedTapBand；状态栏上的触摸 App 收不到） */}
        {collapsed ? (
          <View style={[styles.collapsedTapBand, { top: insets.top }]}>
            <ScrollToTopLayer onPress={revealHeader} />
          </View>
        ) : null}
      </BlurTargetView>
      {/* 搜索结果里时间线卡片的「…」弹窗和评论弹窗（同首页） */}
      <PostMenuHost blurTarget={blurTargetRef} />
      <CommentSheetHost />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  content: {
    flex: 1,
  },
  // 顶栏：只有输入框；不透明，随滚动整块上移收起（rootStyle）
  // 顶栏收起后状态栏下面的回顶感应带（半个标题行高，同 TabTitleHeader）
  collapsedTapBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEADER_CONTENT_HEIGHT / 2,
    zIndex: 3,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    backgroundColor: theme.colors.surfacePage,
  },
  // 控件在 48 的内容行里居中，间距 8（同主页顶栏 ProfileTopBar.BUTTON_GAP）；收起时跟着渐隐（contentStyle）
  topBarRow: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  homeTabs: { height: TAB_BAR_HEIGHT },
  searchSlot: {
    flex: 1,
    height: SEARCH_INPUT_HEIGHT,
    alignItems: 'flex-end',
  },
  searchGrow: { height: SEARCH_INPUT_HEIGHT },
  // 搜索态右边的「取消」（同类产品 Instagram 搜索页）
  cancel: { justifyContent: 'center', paddingLeft: theme.spacing.xxs },
  cancelText: { ...theme.typography.subtext1, color: theme.colors.textPrimary },
}));
