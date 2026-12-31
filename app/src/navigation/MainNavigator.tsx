/**
 * 主栈：
 * - m2278 MainNavigator（native-stack，初始 MainTabs，Search 用 fade）
 * - m3167 BottomTabNavigator（headerShown false、freezeOnBlur false；tabBar 渲染底部动态栏）。
 *   初始标签：参考版 m1639 shouldLandOnSearch() 命中（2026-07-10 后注册且元素 < 10）落 Explore，否则 Home；
 *   命中且不在首次落点实验 explore 组（m3187，flag 默认关时也算不在）时，挂载后 push 一次 Search。
 *   本版 2026-11-17 起按用户要求固定落 Home，不再走这条规则。
 * - m3389 HomeNavigator / m3188 ExploreNavigator / m3471 ShopNavigator / m3254 ProfileNavigator，
 *   本版另有消息栈 ChatNavigator（2026-11-17 底栏原探索位）；Explore 栈只挂在主栈，不是底栏标签。
 *   2026-11-29 起底部标签只有 Home / Chat / Profile：探索页（Shop 栈）删掉，底栏另画搜索 / + 两个动作格。
 *   2026-12-16 用户要求底栏「搜索」格改回探索页：加标签 Discover（DiscoverNavigator，features/discover），搜索页入口挪到首页右上角。
 *   各栈共用的详情页走 sharedDetailScreens（Home / Explore / Chat 栈里的 Profile 路由也挂 ProfileNavigator，和参考版一致）
 * 还没实现的页面挂占位页 PendingScreen。
 */
import { rootBlurTarget } from '../theme/rootBlurTarget';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BlurTargetView } from 'expo-blur';
import { useEffect } from 'react';
import { startActivityUnreadSync, stopActivityUnreadSync } from '@quirk/data/state/activityUnreadStore';
import { startChatSync, stopChatSync } from '@quirk/data/state/chatStore';
import { AppState, Platform } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';
import { ensureGuestSession, useIsSignedIn } from '@quirk/data/state/session';
import { refreshSessionUser } from '../features/settings/refreshSessionUser';
import { hydrateContentFiltering } from '../features/settings/contentFilteringSync';

import { HomeIcon } from '../components/icons/AppIcons';
import { GlobeIcon } from '../components/icons';
import { HomeScreen } from '../features/home/HomeScreen';
import { ChatTabBadgeIcon } from '../features/chat/ChatTabBadgeIcon';
import { AssistantDrawerMenu } from '../features/assistant/AssistantDrawerMenu';
import { HomeDrawerLayout } from '../features/home/HomeDrawerLayout';
import { DynamicBar } from '../features/main/tabBar/DynamicBar';
import { GlobalChannelPanel } from '../features/home/GlobalChannelPanel';
import { TabBarBridge } from '../state/tabBarStore';
// 不是第一屏的页面：原生照旧直接引入，网页版按需加载（lazyScreens.web.tsx，2026-12-12 拆包）
import {
  AccountDetailsScreen,
  ActivityScreen,
  AllElementsScreen,
  AssistantScreen,
  AssistantSettingsScreen,
  AssistantPermissionsScreen,
  GameDetailScreen,
  GamePlayScreen,
  GameDeveloperScreen,
  GameDeveloperGameScreen,
  CommandLineConnectScreen,
  GameRepositoryScreen,
  GameRepositoryGameScreen,
  BlockedAccountsScreen,
  ChangeCoverScreen,
  ChatGroupSettingsScreen,
  ChatNewScreen,
  ChatScreen,
  ChatThreadScreen,
  ContentFilteringScreen,
  CreatorStatsScreen,
  CropPictureScreen,
  DiscoverScreen,
  EditClusterScreen,
  EditProfileScreen,
  ElementHistoryScreen,
  MediaScreen,
  InfiniteCanvasScreen,
  LanguageScreen,
  NearbyPeopleScreen,
  PostScreen,
  preloadLazyScreens,
  ProfileConnectionsScreen,
  ProfileScreen,
  SearchScreen,
  SelectClusterElementsScreen,
  SettingsScreen,
  UpdatePasswordScreen,
  UserClusterScreen,
  CreditsScreen,
  PlansScreen,
} from './lazyScreens';
import { AssistantTabIcon } from '../features/main/tabBar/AssistantTabIcon';
import { PendingScreen } from '../screens/PendingScreen';
import { screenBoundary } from './screenBoundary';
import type {
  ChatStackParamList,
  DiscoverStackParamList,
  ExploreStackParamList,
  HomeStackParamList,
  MainStackParamList,
  MainTabsParamList,
  ProfileStackParamList,
  SharedDetailParamList,
  TabDetailParamList,
} from './types';

const MEDIA_PRESENTATION = Platform.OS === 'ios' ? 'card' : 'transparentModal';

type DetailStack = ReturnType<typeof createNativeStackNavigator<TabDetailParamList>>;

/**
 * 每个栈都挂的详情页：画布、元素页、合集页，非主页栈再加 Profile（整个 ProfileNavigator）。
 * 元素页 / 合集页会 navigate('InfiniteCanvas')，栈里缺画布就跳不过去（2026-11-17 消息栈漏过一次），所以统一在这里注册。
 * ElementsViewer 是帖子页（本版 2026-12-22，features/element/post），ElementMedia 是图片页 / 视频页（features/element/media），点什么去哪一页见 navigation/openElementViewer。
 * ElementMedia 是透明弹层：图片往外拖时露出下面那一页。iOS 上弹层是另一回事：盖住整个窗口，连画在栈外面的底栏
 * （收藏、评论）一起挡掉，从它再打开的页面也全变成弹层，所以 iOS 用普通页面，往外拖露出的是页面底色。
 * 元素页一律 fade（本版 2026-12-11）：参考版 m3389 getElementsViewerOptions 只在首页栈按 openAnimation 换 fade（画布进入时传），其余用默认动画。
 * 安卓 13+ 默认进场（rns_default_enter_in）是整页从右偏 10% 处 450ms 慢慢归位，元素页第一帧就有图（来源格子预览）后，
 * 图片先出现在偏右的位置再挪回来，看着像先在错的位置再闪到对的位置；fade 只淡入不位移。
 */
function sharedDetailScreens<P extends SharedDetailParamList>(
  stack: ReturnType<typeof createNativeStackNavigator<P>>,
  { withProfile }: { withProfile: boolean },
) {
  // P 约束保证这个栈的参数表含公共详情页；Screen 的泛型对导航 state 逆变，TS 判不出子集兼容，这里收窄到公共部分
  const Stack = stack as unknown as DetailStack;
  return (
    <>
      <Stack.Screen name="InfiniteCanvas" component={InfiniteCanvasScreen} options={{ animation: 'fade', freezeOnBlur: true }} />
      <Stack.Screen name="ElementsViewer" component={PostScreen} options={{ animation: 'fade' }} />
      <Stack.Screen name="ElementMedia" component={MediaScreen} options={{ animation: 'fade', presentation: MEDIA_PRESENTATION }} />
      <Stack.Screen name="UserClusterRoot" component={UserClusterScreen} />
      {/* 聊天三页：会话列表进来、别人主页「发消息」进来都在当前栈推 */}
      <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
      <Stack.Screen name="ChatNew" component={ChatNewScreen} />
      <Stack.Screen name="ChatGroupSettings" component={ChatGroupSettingsScreen} />
      {withProfile ? <Stack.Screen name="Profile" component={ProfileNavigator} /> : null}
    </>
  );
}

const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();

/**
 * m3254 ProfileNavigator。被别的栈以 Profile 路由挂载时，把 userId 透传给 ProfileRoot。
 * 参考版品牌账号直接进 BrandProfile（m3373）；本版 2026-11-18 品牌页随原商城删除。
 */
function ProfileNavigator({ route }: { route?: { params?: TabDetailParamList['Profile'] } }) {
  const userId = route?.params != null && 'userId' in route.params ? route.params.userId : undefined;
  return (
    <ProfileStack.Navigator screenLayout={screenBoundary} initialRouteName="ProfileRoot" screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="ProfileRoot" component={ProfileScreen} initialParams={userId ? { userId } : undefined} />
      <ProfileStack.Screen name="ProfileConnections" component={ProfileConnectionsScreen} />
      <ProfileStack.Screen name="ProfileSearch" component={PendingScreen} />
      <ProfileStack.Screen name="ProfileElementSearch" component={PendingScreen} />
      {sharedDetailScreens(ProfileStack, { withProfile: false })}
    </ProfileStack.Navigator>
  );
}

const HomeStack = createNativeStackNavigator<HomeStackParamList>();

function HomeNavigator() {
  return (
    <HomeStack.Navigator screenLayout={screenBoundary} initialRouteName="HomeRoot" screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name="HomeRoot" component={HomeScreen} />
      <HomeStack.Screen name="Activity" component={ActivityScreen} />
      {sharedDetailScreens(HomeStack, { withProfile: true })}
    </HomeStack.Navigator>
  );
}

const DiscoverStack = createNativeStackNavigator<DiscoverStackParamList>();

/** 探索标签栈（本版 2026-12-16）：探索页 + 公共详情页 */
function DiscoverNavigator() {
  return (
    <DiscoverStack.Navigator screenLayout={screenBoundary} initialRouteName="DiscoverRoot" screenOptions={{ headerShown: false }}>
      <DiscoverStack.Screen name="DiscoverRoot" component={DiscoverScreen} />
      {sharedDetailScreens(DiscoverStack, { withProfile: true })}
    </DiscoverStack.Navigator>
  );
}

const ChatStack = createNativeStackNavigator<ChatStackParamList>();

/** 消息标签栈（本版自有，2026-11-17 底栏原探索位）：消息占位页 + 动态页及其跳转目标 */
function ChatNavigator() {
  return (
    <ChatStack.Navigator screenLayout={screenBoundary} initialRouteName="ChatRoot" screenOptions={{ headerShown: false }}>
      <ChatStack.Screen name="ChatRoot" component={ChatScreen} />
      <ChatStack.Screen name="Activity" component={ActivityScreen} />
      <ChatStack.Screen name="NearbyPeople" component={NearbyPeopleScreen} />
      {sharedDetailScreens(ChatStack, { withProfile: true })}
    </ChatStack.Navigator>
  );
}

const ExploreStack = createNativeStackNavigator<ExploreStackParamList>();

/**
 * m3188 ExploreNavigator。2026-11-17 起不再是底栏标签（首页合并了探索内容，底栏原位改成消息），
 * 只挂在主栈 Explore 路由：搜索页、全部元素页按参考版 navigate(EXPLORE, { screen }) 借它打开元素页 / 画布等。
 * 路由名照参考版保留，方便和源码对照。
 */
function ExploreNavigator() {
  return (
    // 不设 initialRouteName：设了的话 navigate('Explore', { screen: 'X' }) 会在 X 下面先压一层 ExploreRoot，
    // 从 X 返回落到空占位页而不是进来的那一页（2026-12-02 用户反馈「返回不回上一层」）。
    // 不设时这个栈只有 X 一页，返回直接把整个 Explore 路由弹掉，回到搜索页 / 全部元素页
    <ExploreStack.Navigator screenLayout={screenBoundary} screenOptions={{ headerShown: false }}>
      {/* 根页没有内容了（探索内容在首页）；只有不带 screen 参数进来才会露出它 */}
      <ExploreStack.Screen name="ExploreRoot" component={PendingScreen} />
      {sharedDetailScreens(ExploreStack, { withProfile: true })}
    </ExploreStack.Navigator>
  );
}

const Tabs = createBottomTabNavigator<MainTabsParamList>();

function BottomTabNavigator() {
  // 2026-11-17 用户要求：冷启动首屏一律是首页。
  // 参考版 m3167 在 m1639 shouldLandOnSearch() 命中（2026-07-10 后注册且元素 < 10）时落 Explore 并 push Search，
  // 这条新账号落点规则已去掉；m1639 画像仍照参考版写入（state/landingProfile.ts），只是不再用来决定首屏。
  return (
    <Tabs.Navigator
      screenLayout={screenBoundary}
      initialRouteName="Home"
      screenOptions={{ headerShown: false, freezeOnBlur: false }}
      tabBar={(props) => <TabBarBridge {...props} />}
    >
      <Tabs.Screen
        name="Home"
        component={HomeNavigator}
        options={{
          tabBarIcon: ({ color, size, focused }) => <HomeIcon color={color} size={size} focused={focused} />,
        }}
      />
      {/* 2026-11-29：探索页（原 Shop 标签）删掉；底栏在首页和消息之间另画「搜索」「+」两个动作格（DynamicBar）。
        2026-11-30 搜索格曾换成社区标签，2026-12-05 社区删掉、搜索格回来；2026-12-16 搜索格改回探索页（这个标签） */}
      <Tabs.Screen
        name="Discover"
        component={DiscoverNavigator}
        options={{
          // 参考版「探索」的地球（m2146 Globe / m3167 _temp2：只传 color / size，没有实心选中态；11-28 ～ 11-29 的 Club 标签也用过它）
          tabBarIcon: ({ color, size }) => <GlobeIcon color={color} size={size} />,
        }}
      />
      {/* 2026-12-17 用户要求：中间 + 格改成 AI 页（参考同类产品底栏中间的 AI 格），图标是应用图标的标志；发帖挪到栏右上方的浮钮（DynamicBar） */}
      <Tabs.Screen
        name="Assistant"
        component={AssistantScreen}
        options={{
          // 选中：选中色的超椭圆方块 + 反色标志；未选中：标志轮廓
          tabBarIcon: ({ color, size, focused }) => <AssistantTabIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="Chat"
        component={ChatNavigator}
        options={{
          // 聊天 C7：带未读角标（chatStore.unreadTotal；没有未读消息但动态有未读时是一个点）
          tabBarIcon: ({ color, size, focused }) => <ChatTabBadgeIcon color={color} size={size} focused={focused} />,
        }}
      />
      {/* 侧边栏和 AI 仍可进入自己的主页，底栏不再显示头像按钮。 */}
      <Tabs.Screen name="Profile" component={ProfileNavigator} />
    </Tabs.Navigator>
  );
}

const Stack = createNativeStackNavigator<MainStackParamList>();

export function MainNavigator() {
  // 2026-12-13 游客浏览：没登录也挂主栈，下面三件只给登录用户做；游客登录后主栈不重建，跟着登录态再做一次
  const signedIn = useIsSignedIn();
  // 聊天实时同步（【本版新增】，state/chatStore.ts）：登录后连上，登出（主栈重建）时断开并清空
  useEffect(() => {
    if (!signedIn) return;
    startChatSync();
    return stopChatSync;
  }, [signedIn]);
  // 动态未读（2026-12-22）：以前只在消息页挂载时拉，没进过消息页就看不到提醒
  useEffect(() => {
    if (!signedIn) return;
    startActivityUnreadSync();
    return stopActivityUnreadSync;
  }, [signedIn]);
  // 本版 2026-11-26：进主界面时按服务端刷新会话里的「我」（头像签名 URL 会过期、别处改过的资料）
  useEffect(() => {
    if (signedIn) void refreshSessionUser();
  }, [signedIn]);
  // m1742 hydrateContentFilterProfile：进主界面就按服务端水合内容过滤设置，不等打开内容过滤页（2026-12-09 修）；游客用默认档
  useEffect(() => {
    if (signedIn) void hydrateContentFiltering();
  }, [signedIn]);
  // 游客：进主界面先领好游客身份（For You 等按读者 id 发的查询要等它），没领到（离线、限流）回到前台再试
  useEffect(() => {
    if (signedIn) return;
    void ensureGuestSession();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ensureGuestSession();
    });
    return () => sub.remove();
  }, [signedIn]);
  // 网页版：首屏挂上后空闲时预取其他页面的代码块（原生什么都不做）
  useEffect(() => {
    preloadLazyScreens();
  }, []);
  // 底栏毛玻璃模糊的内容（2026-12-15 用户要求底栏统一毛玻璃）：安卓 expo-blur 只模糊 BlurTargetView 里画的东西，
  // 整个主栈包进去，底栏和浮起的弹层在它外面（theme/rootBlurTarget）
  const { theme } = useUnistyles();
  return (
    // 动态栏渲染在栈外层（参考版同样做法，见 m3494 TabBarBridge），推栈时栏不卸载
    // 首页侧边栏（HomeDrawerLayout）包在最外层：打开时页面和动态栏一起右移（2026-11-23 用户要求）
    <HomeDrawerLayout assistantPanel={<AssistantDrawerMenu />}>
      {/* 第三方组件，样式用普通对象（网页上它是普通 View，unistyles 样式不认）；
        底色画在里面：安卓毛玻璃只采样它自己画出的东西 */}
      <BlurTargetView ref={rootBlurTarget} style={{ flex: 1, backgroundColor: theme.colors.surfacePage }}>
        {/* orientation 默认竖屏：游戏页（GamePlay）按清单设横屏后，原生栈会给没设方向的页面放开旋转，所以每页都显式写竖屏 */}
        <Stack.Navigator screenLayout={screenBoundary} initialRouteName="MainTabs" screenOptions={{ headerShown: false, orientation: 'portrait' }}>
          <Stack.Screen name="MainTabs" component={BottomTabNavigator} />
          <Stack.Screen name="Search" component={SearchScreen} options={{ animation: 'fade' }} />
          {/* 参考版设置栈里的页面（All Elements 等）点元素时 navigate(EXPLORE, { screen: ELEMENTS_VIEWER })，挂的是整个探索栈 */}
          <Stack.Screen name="Explore" component={ExploreNavigator} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="AssistantSettings" component={AssistantSettingsScreen} />
          <Stack.Screen name="AssistantPermissions" component={AssistantPermissionsScreen} />
          <Stack.Screen name="GameDetail" component={GameDetailScreen} />
          {/* 游戏铺满整屏：系统导航栏在这里收，状态栏在页面里收。statusBarHidden 会连图标颜色一起接管，退出后浅色主题的状态栏图标停在白色 */}
          <Stack.Screen name="GamePlay" component={GamePlayScreen} options={{ animation: 'fade', gestureEnabled: false, navigationBarHidden: true }} />
          <Stack.Screen name="GameDeveloper" component={GameDeveloperScreen} />
          <Stack.Screen name="GameDeveloperGame" component={GameDeveloperGameScreen} />
          <Stack.Screen name="CommandLineConnect" component={CommandLineConnectScreen} />
          <Stack.Screen name="GameRepository" component={GameRepositoryScreen} />
          <Stack.Screen name="GameRepositoryGame" component={GameRepositoryGameScreen} />
          <Stack.Screen name="Language" component={LanguageScreen} />
          <Stack.Screen name="BlockedAccounts" component={BlockedAccountsScreen} />
          <Stack.Screen name="ContentFiltering" component={ContentFilteringScreen} />
          <Stack.Screen name="AccountDetails" component={AccountDetailsScreen} />
          <Stack.Screen name="UpdatePassword" component={UpdatePasswordScreen} />
          <Stack.Screen name="EditProfile" component={EditProfileScreen} />
          <Stack.Screen name="AllElements" component={AllElementsScreen} />
          {/* AI 积分（2026-12-23，docs/PAYWALL_PLAN.md）：我的积分、升级套餐 */}
          <Stack.Screen name="Credits" component={CreditsScreen} />
          <Stack.Screen name="Plans" component={PlansScreen} />
          {/* 本版 11-28：首页侧边栏的我的数据（路由名仍是 CreatorStats）、浏览历史 / 下载记录 */}
          <Stack.Screen name="CreatorStats" component={CreatorStatsScreen} />
          <Stack.Screen name="ElementHistory" component={ElementHistoryScreen} />
          <Stack.Screen name="CropProfilePicture" component={CropPictureScreen} options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="EditCluster" component={EditClusterScreen} />
          <Stack.Screen name="SelectClusterElements" component={SelectClusterElementsScreen} />
          <Stack.Screen name="ChangeCover" component={ChangeCoverScreen} />
        </Stack.Navigator>
      </BlurTargetView>
      <DynamicBar blurTarget={rootBlurTarget} />
      {/* 首页频道栏加号开的频道管理面板（本版 2026-11-29）：整屏弹层，挂这里才能盖住底栏 */}
      <GlobalChannelPanel />
    </HomeDrawerLayout>
  );
}
