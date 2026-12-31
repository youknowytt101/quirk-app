/**
 * 网页版：页面和地址栏对应，刷新后回到原来的页面（2026-12-12 用户报 iPhone 网页版用久了会被强制刷新、回到首页：
 * iOS 内存紧张时会杀掉网页进程再自动重新载入，以前地址栏一直是 `/`，重新载入只能从首页开始）。
 *
 * 两件事，都是 React Navigation 自带的做法：
 * 1. 路径配置（PATH_CONFIG，React Navigation linking 的 screens 配置格式）：每次导航后用 getPathFromState 算出当前页面的路径，
 *    history.replaceState 写进地址栏（例如帖子页 `/e/<元素 id>`、别人主页 `/u/<用户 id>`、消息标签 `/chat`）。
 *    新标签页打开这样的地址时用 getStateFromPath 重建页面（标签根页 + 这一页）。
 * 2. 状态持久化：每次导航后把整个导航状态存进 sessionStorage（同一个标签页刷新、被系统杀掉后重新载入都还在），
 *    启动时地址和存的对得上、而且还是同一个账号，就整栈恢复（各标签栈、返回能退回去的每一页都在）。
 *
 * 不用 NavigationContainer 的 linking 属性：它会接管浏览器历史（每页一条记录、自己听 popstate），
 * 和本 App 的返回处理（platform/web/backHandler.ts：浏览器返回 = 安卓返回键，先关面板 / 抽屉，iOS 边缘右滑不放动画）冲突。
 * 这里只改当前那条历史记录的地址（replaceState，保留 backHandler 写在 history.state 里的标记），返回照旧走 backHandler。
 * 浏览器的「前进」因此不可用（以前也不可用）。
 *
 * 只在地址里放路径参数（元素 id、用户 id 等）；其余参数（来源列表的 viewerId、画布的交接 id……）只在内存里有效，不进地址。
 * 整栈恢复时这些参数照原样带回去，但内存里的东西已经没了：图片页 / 视频页没有 viewer 就按路由里的元素 id 取，
 * 画布页 elements 来源没有交接数据会是空的，所以恢复时去掉；裁剪头像页的图片是本地 blob 地址，刷新后失效，也去掉。
 */
import { getPathFromState, getStateFromPath, type InitialState, type NavigationState, type PartialState } from '@react-navigation/native';

import { useSessionStore } from '@quirk/data/state/session';

import { setWebPageUrl } from '../platform/web/backHandler';
import { updateScreenActivity } from '../platform/web/screenActivity';

type AnyState = NavigationState | PartialState<NavigationState>;
type AnyRoute = AnyState['routes'][number];
type PathConfig = { path?: string; initialRouteName?: string; screens?: PathConfigMap };
type PathConfigMap = Record<string, string | PathConfig>;

/** 每个栈都挂的详情页（MainNavigator sharedDetailScreens） */
const DETAIL_SCREENS: PathConfigMap = {
  ElementsViewer: 'e/:elementId',
  ElementMedia: 'e/:elementId/media',
  UserClusterRoot: 'c/:clusterId',
  InfiniteCanvas: 'canvas',
  ChatThread: 't/:conversationId',
  ChatNew: 'new-message',
  ChatGroupSettings: 't/:conversationId/settings',
};

/** ProfileNavigator 的页面 */
const PROFILE_SCREENS: PathConfigMap = {
  ProfileRoot: '',
  ProfileConnections: 'connections',
  ProfileSearch: 'search',
  ProfileElementSearch: 'element-search',
  ...DETAIL_SCREENS,
};

/** 非主页栈再挂整个 ProfileNavigator（别人的主页） */
const TAB_DETAIL_SCREENS: PathConfigMap = {
  ...DETAIL_SCREENS,
  Profile: { path: 'u/:userId', initialRouteName: 'ProfileRoot', screens: PROFILE_SCREENS },
};

/** 路由结构见 RootNavigator / MainNavigator；路由名改了这里要跟着改 */
const PATH_CONFIG: PathConfigMap = {
  Main: {
    path: '',
    // 按地址直接打开搜索、设置这类主栈页面时，下面垫上标签页：底栏的五格要等标签导航挂载才有，返回也有地方可去（2026-12-23）
    initialRouteName: 'MainTabs',
    screens: {
      MainTabs: {
        path: '',
        screens: {
          Home: { path: '', initialRouteName: 'HomeRoot', screens: { HomeRoot: '', Activity: 'activity', ...TAB_DETAIL_SCREENS } },
          Discover: { path: 'discover', initialRouteName: 'DiscoverRoot', screens: { DiscoverRoot: '', ...TAB_DETAIL_SCREENS } },
          Assistant: 'ai',
          Chat: {
            path: 'chat',
            initialRouteName: 'ChatRoot',
            screens: { ChatRoot: '', Activity: 'activity', NearbyPeople: 'nearby', ...TAB_DETAIL_SCREENS },
          },
          Profile: { path: 'me', initialRouteName: 'ProfileRoot', screens: PROFILE_SCREENS },
        },
      },
      Search: 'search',
      // 不设 initialRouteName（同 ExploreNavigator：只有进来的那一页，返回直接弹掉整个 Explore）
      Explore: { path: 'x', screens: { ExploreRoot: '', ...TAB_DETAIL_SCREENS } },
      Settings: 'settings',
      AssistantSettings: 'settings/ai',
      AssistantPermissions: 'settings/ai/permissions',
      // 玩家游戏（2026-12-19）：游戏站点没票据时 302 到 /games/<slug>（server/deploy/quirkygames.caddy）
      GameDetail: 'games/:slug',
      GamePlay: 'games/:slug/play',
      GameDeveloper: 'developer',
      CommandLineConnect: 'developer/connect',
      GameDeveloperGame: 'developer/:gameId',
      GameRepository: 'game-repository',
      GameRepositoryGame: 'game-repository/:gameId',
      Language: 'settings/language',
      BlockedAccounts: 'settings/blocked',
      ContentFiltering: 'settings/content',
      AccountDetails: 'settings/account',
      UpdatePassword: 'settings/password',
      EditProfile: 'settings/profile',
      CreatorStats: 'stats',
      ElementHistory: 'history/:kind',
      AllElements: 'elements',
      Credits: 'credits',
      Plans: 'pro',
      CropProfilePicture: 'crop',
      EditCluster: 'c/:clusterId/edit',
      SelectClusterElements: 'c/:clusterId/select',
      ChangeCover: 'c/:clusterId/cover',
    },
  },
  Onboarding: { path: 'welcome', screens: { Auth: '', OpenDesktop: 'desktop' } },
  ResetPassword: 'reset-password',
  WebView: 'webview',
};

const LINKING_OPTIONS = { screens: PATH_CONFIG } as Parameters<typeof getPathFromState>[1];

/** 路由名 → 它的路径里出现的参数名（地址里只放这些） */
const PATH_PARAMS: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const visit = (screens: PathConfigMap) => {
    for (const [name, value] of Object.entries(screens)) {
      const path = typeof value === 'string' ? value : value.path;
      const names = map.get(name) ?? new Set<string>();
      for (const match of (path ?? '').matchAll(/:(\w+)/g)) names.add(match[1]);
      map.set(name, names);
      if (typeof value !== 'string' && value.screens) visit(value.screens);
    }
  };
  visit(PATH_CONFIG);
  return map;
})();

/** 只留路径参数（其余参数会被 getPathFromState 拼成查询串） */
function pathParamsOnly(state: AnyState): AnyState {
  return {
    ...state,
    routes: state.routes.map((route) => {
      const allowed = PATH_PARAMS.get(route.name);
      const params = route.params as Record<string, unknown> | undefined;
      const kept =
        params && allowed ? Object.fromEntries(Object.entries(params).filter(([key, value]) => allowed.has(key) && value != null && value !== '')) : undefined;
      return {
        ...route,
        params: kept && Object.keys(kept).length > 0 ? kept : undefined,
        ...(route.state ? { state: pathParamsOnly(route.state as AnyState) } : null),
      } as AnyRoute;
    }),
  } as AnyState;
}

/**
 * 要登录才能进的页面（2026-12-13 游客浏览）：没登录时带这些地址打开 / 刷新不恢复，回到上一层或首页（游客要看就点入口，入口会弹登录）。
 * 消息、我的两个标签（MainTabs 下的 Chat / Profile；别人的主页也叫 Profile，但不在 MainTabs 下）和它们里面的页面、设置、付费墙、编辑类页面
 */
const SIGN_IN_TABS = new Set(['Chat', 'Profile']);
const SIGN_IN_SCREENS = new Set([
  'Activity',
  'NearbyPeople',
  'ChatThread',
  'ChatNew',
  'ChatGroupSettings',
  'Settings',
  'Language',
  'BlockedAccounts',
  'ContentFiltering',
  'AccountDetails',
  'UpdatePassword',
  'EditProfile',
  'CreatorStats',
  'ElementHistory',
  'AllElements',
  'Credits',
  'Plans',
  'EditCluster',
  'SelectClusterElements',
  'ChangeCover',
]);

function needsSignIn(route: AnyRoute, parentName: string | null): boolean {
  if (useSessionStore.getState().status === 'signedIn') return false;
  return SIGN_IN_SCREENS.has(route.name) || (parentName === 'MainTabs' && SIGN_IN_TABS.has(route.name));
}

/** 刷新后不能恢复的页面（见文件头） */
function isUnrestorable(route: AnyRoute, parentName: string | null): boolean {
  if (needsSignIn(route, parentName)) return true;
  if (route.name === 'CropProfilePicture') return true;
  // 登录弹层（2026-12-13 起盖在主栈上，游客浏览）：临时的，刷新或带 /welcome 打开都回主栈，不单独留一个没有主栈垫底的弹层
  if (route.name === 'Onboarding') return true;
  const params = route.params as { source?: string } | undefined;
  return route.name === 'InfiniteCanvas' && params?.source === 'elements';
}

/** 去掉不能恢复的页面；一个栈被去空了返回 null（交给导航器用缺省页） */
function withoutUnrestorable(state: AnyState, parentName: string | null = null): AnyState | null {
  const routes: AnyRoute[] = [];
  let index = state.index ?? state.routes.length - 1;
  state.routes.forEach((route, i) => {
    if (isUnrestorable(route, parentName)) {
      if (i <= index) index -= 1;
      return;
    }
    const child = route.state ? withoutUnrestorable(route.state as AnyState, route.name) : null;
    routes.push((route.state ? { ...route, state: child ?? undefined } : route) as AnyRoute);
  });
  if (routes.length === 0) return null;
  return { ...state, routes, index: Math.max(0, Math.min(index, routes.length - 1)) } as AnyState;
}

const STORAGE_KEY = 'quirk:navigation-state';

type Saved = { v: 2; userId: string | null; path: string; state: AnyState };

function currentPath(): string {
  return window.location.pathname + window.location.search;
}

function currentUserId(): string | null {
  return useSessionStore.getState().user?.id ?? null;
}

function readSaved(): Saved | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    return saved?.v === 2 && saved.state?.routes ? saved : null;
  } catch {
    return null;
  }
}

/** 启动时的导航状态：同一标签页刷新 → 整栈恢复；带路径打开 → 按路径重建；否则交给导航器缺省（首页） */
export function readInitialNavigationState(): InitialState | undefined {
  if (typeof window === 'undefined') return undefined;
  const path = currentPath();
  const saved = readSaved();
  if (saved && saved.path === path && saved.userId === currentUserId()) {
    return (withoutUnrestorable(saved.state) ?? undefined) as InitialState | undefined;
  }
  if (path === '/' || path === '') return undefined;
  try {
    // 按地址重建的同样去掉不能恢复的页面（例如 `/crop` 重建出来没有图片参数，裁剪页读 params 会崩；2026-12-12 审查）
    const state = getStateFromPath(path, LINKING_OPTIONS) as AnyState | undefined;
    return ((state && withoutUnrestorable(state)) ?? undefined) as InitialState | undefined;
  } catch {
    return undefined;
  }
}

/** NavigationContainer onStateChange（和导航就绪时）：地址栏换成当前页面的路径，整个状态存进 sessionStorage，重算各页面是否活跃 */
export function onNavigationStateChange(state: NavigationState | undefined): void {
  if (state == null || typeof window === 'undefined') return;
  // 离当前页远的页面卸图片（platform/web/screenActivity.tsx）
  updateScreenActivity(state);
  let path: string;
  try {
    path = getPathFromState(pathParamsOnly(state) as NavigationState, LINKING_OPTIONS);
  } catch {
    return;
  }
  // backHandler 之后垫占位记录也用这个地址（返回被面板接住、导航状态不变时地址不会退回载入地址）
  setWebPageUrl(path);
  if (path !== currentPath()) {
    // 保留 history.state（backHandler 的占位标记）；只改地址
    window.history.replaceState(window.history.state, '', path);
  }
  try {
    const saved: Saved = { v: 2, userId: currentUserId(), path, state };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // 无痕模式 / 存满了：只是刷新后回不到原页面
  }
}
