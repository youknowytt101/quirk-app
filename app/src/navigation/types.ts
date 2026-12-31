import type { NavigatorScreenParams } from '@react-navigation/native';

import type { ElementViewerSource } from '@quirk/data/models/element';

/** 帖子页参数 */
export type ElementsViewerParams = {
  elementId: string;
  source?: ElementViewerSource;
  /** openElementViewer 生成的 id：来源页的格子和埋点来源在 elementViewerStore 里 */
  viewerId?: string;
  /** 【本版新增】进页就滚到评论（评论通知，2026-11-27） */
  openComments?: boolean;
  /** 【本版 2026-12-24】从图片页 / 视频页「前往帖子」进来的同一条：那边已经报过打开，这里不再报 */
  alreadyOpened?: boolean;
};

/** 图片页 / 视频页（features/element/media） */
export type ElementMediaParams = {
  elementId: string;
  source?: ElementViewerSource;
  viewerId?: string;
  /** 从这一条自己的帖子页点图进来的：帖子页报过打开；菜单「前往帖子」就是退回去 */
  alreadyOpened?: boolean;
};

/** 入口页的两种模式 */
export type AuthMode = 'login' | 'signup';

/** 未登录栈（m3523 OnboardingNavigator）：入口页（登录 / 注册同一页）+ 合作方账号的 OpenDesktop */
export type OnboardingStackParamList = {
  Auth: { mode?: AuthMode } | undefined;
  OpenDesktop: undefined;
};

/**
 * 画布入口参数（m2158 pushInfiniteCanvasOntoActiveStack 的 params + requestAt；m2764 loadEntryCanvasDataset 按 source 分发）：
 * - 缺省 / 'for-you'：For You 画布（首页 Logo）
 * - 'element' { elementId, handoffId }：以这个元素为种子的相似画布（元素页菜单「查看画布」）
 * - 'cluster' { clusterId, clusterName }：这个合集里的元素（合集菜单「查看画布」，m3084 t22）
 * - 'user' { userId }：这个人的公开元素（参考版只有深链 canvas?u= 进来）
 * - 'elements' { handoffId, datasetKey, title }：入口页已经加载好的那批元素（全部元素页 m2639、认证主页 m3343）
 * handoffId 指向 canvasDatasets 的进程内交接（元素 / 种子，免再请求）。
 */
export type InfiniteCanvasParams = {
  source?: 'for-you' | 'element' | 'cluster' | 'user' | 'elements';
  elementId?: string;
  clusterId?: string;
  clusterName?: string;
  userId?: string;
  datasetKey?: string;
  title?: string;
  handoffId?: string;
  requestAt?: number;
};

/**
 * 每个栈都挂的详情页（参考版 m3389 / m3188 / m3471 / m3254 各自注册同一组）。
 * 元素页、合集页都会 navigate('InfiniteCanvas')，所以凡是挂了它们的栈都必须带画布路由，
 * 统一用 MainNavigator 的 sharedDetailScreens 注册，别在单个栈里手写。
 */
export type SharedDetailParamList = {
  InfiniteCanvas: InfiniteCanvasParams | undefined;
  ElementsViewer: ElementsViewerParams | undefined;
  ElementMedia: ElementMediaParams | undefined;
  UserClusterRoot: { clusterId: string; parentClusterName?: string; parentClusterId?: string; subClusterName?: string } | undefined;
  /** 【本版新增】聊天页（docs/CHAT_PLAN.md C7）。公共详情页：别人主页「发消息」在当前栈推进来，返回回到主页 */
  ChatThread: { conversationId: string; /** C9 消息搜索结果：进页后跳到这条并高亮 */ messageId?: string };
  /** 【本版新增】新消息：搜人发私信 / 建群；带 addToConversationId 时是群设置的「添加成员」 */
  ChatNew: { addToConversationId?: string } | undefined;
  /** 【本版新增】群设置 */
  ChatGroupSettings: { conversationId: string };
};

/**
 * 非主页栈额外挂 Profile 路由（整个 ProfileNavigator），主页栈自己就是它。
 * 一般只带 userId（进 ProfileRoot）
 */
export type TabDetailParamList = SharedDetailParamList & {
  Profile: { userId: string } | NavigatorScreenParams<ProfileStackParamList> | undefined;
};

/** initialTab：m3390 route.params.initialTab（m3432 ActivityTab：all / follows / suggestions） */
type ActivityParams = { initialTab?: 'all' | 'follows' | 'suggestions' } | undefined;

/** 首页标签栈（m3389 HomeNavigator） */
export type HomeStackParamList = TabDetailParamList & {
  HomeRoot: undefined;
  Activity: ActivityParams;
};

/** 探索标签栈（本版 2026-12-16：底栏原搜索格改回探索页，features/discover） */
export type DiscoverStackParamList = TabDetailParamList & {
  DiscoverRoot: undefined;
};

/**
 * m3188 ExploreNavigator。本版 2026-11-17 起不再是底栏标签，只挂在主栈 Explore 路由，
 * 供搜索页、全部元素页按参考版 navigate(EXPLORE, { screen }) 打开详情页。
 */
export type ExploreStackParamList = TabDetailParamList & {
  ExploreRoot: undefined;
};

/** 消息标签栈（本版自有，2026-11-17 底栏原探索位；动态页从首页挪来，带它会跳到的页面） */
export type ChatStackParamList = TabDetailParamList & {
  ChatRoot: undefined;
  /** 本版 2026-12-06：附近的人（聊天页「添加微信朋友」下面那一行进） */
  NearbyPeople: undefined;
  // 聊天页 / 新消息 / 群设置在 SharedDetailParamList（公共详情页）
  Activity: ActivityParams;
};

/** 主页栈（m3254 ProfileNavigator）；userId 为空表示自己的主页 */
export type ProfileStackParamList = SharedDetailParamList & {
  ProfileRoot: { userId?: string } | undefined;
  ProfileConnections: { userId?: string } | undefined;
  ProfileSearch: { userId?: string } | undefined;
  ProfileElementSearch: { userId?: string } | undefined;
};

/**
 * 底部标签（m3167 BottomTabNavigator：Home / Explore / Shop / Profile）。
 * 本版 2026-11-29 起只有 Home / Chat / Profile 三个页面标签，探索页（原 Shop 路由）删掉；
 * 底栏另画「搜索」「+」两个动作格（features/main/tabBar/DynamicBar），不是标签路由。
 * 2026-12-16 用户要求「搜索」格改回探索页：加标签 Discover（名字避开主栈的 Explore 路由），搜索挪到首页右上角
 */
export type MainTabsParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Discover: NavigatorScreenParams<DiscoverStackParamList> | undefined;
  /** AI 页（本版 2026-12-17，底栏中间格；单页，没有栈） */
  Assistant: undefined;
  Chat: NavigatorScreenParams<ChatStackParamList> | undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

/** 主栈（m2278 MainNavigator） */
export type MainStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabsParamList> | undefined;
  Search: undefined;
  Explore: NavigatorScreenParams<ExploreStackParamList> | undefined;
  Settings: undefined;
  /** 本版 2026-12-17：设置 → AI 助手（自带 OpenAI 兼容接口） */
  AssistantSettings: undefined;
  /** 本版 2026-12-17：设置 → AI 助手 → 操作权限（docs/ASSISTANT_PLAN.md 9.10） */
  AssistantPermissions: undefined;
  /** 本版 2026-12-19：玩家游戏详情页（docs/GAME_PUBLISHING.md 第 10 节；网页版 /games/<slug>）。id 或 slug 至少一个 */
  GameDetail: { gameId?: string; slug?: string };
  /** 本版 2026-12-19：游戏页（宿主；网页版 /games/<slug>/play，预览带 ?preview=1&v=<版本 id>）。原生没有 WebView 时用应用内浏览器开网页版 */
  GamePlay: { room?: string; gameId?: string; slug?: string; preview?: string; v?: string };
  /** 本版 2026-12-19：开发者后台（网页版 /developer）：我的游戏、新建 */
  GameDeveloper: undefined;
  /** 本版 2026-12-19：开发者后台的一个游戏（网页版 /developer/<游戏 id>）：资料、上传 / 从链接导入、版本、预览、送审 */
  GameDeveloperGame: { gameId: string };
  /** 本版 2026-12-27：允许命令行用我的账号提交游戏（网页版 /developer/connect?code=，电脑上 quirk login 打开的） */
  CommandLineConnect: { code?: string } | undefined;
  /** 本版 2026-12-27：游戏仓库（网页版 /game-repository），超级管理员审创作者交上来的游戏；带 gameId 的是其中一个 */
  GameRepository: undefined;
  GameRepositoryGame: { gameId: string };
  /** 本版 11-28：首页侧边栏「我的数据」；路由名保留 CreatorStats */
  CreatorStats: undefined;
  /** 本版 11-28：首页侧边栏「浏览历史」/「下载记录」 */
  ElementHistory: { kind: 'views' | 'downloads' };
  Language: undefined;
  BlockedAccounts: undefined;
  ContentFiltering: undefined;
  AccountDetails: { openDobPicker?: boolean } | undefined;
  UpdatePassword: undefined;
  CropProfilePicture:
    | {
        imageUri: string;
        mode: 'profile-avatar' | 'profile-banner' | 'cluster-cover';
        title?: string;
        /** 换封面时：裁剪完回到的合集栈 key / 换封面页的 route key（m2324） */
        clusterStackTargetKey?: string;
        changeCoverRouteKey?: string;
      }
    | undefined;
  EditProfile: undefined;
  AllElements: undefined;
  Credits: undefined;
  /** tab：一打开就停在加量包 */
  Plans: { tab?: 'PACK' } | undefined;
  EditCluster: { clusterId: string } | undefined;
  SelectClusterElements: { searchTerm: string; clusterId: string; completionLabel?: 'create' | 'done' };
  ChangeCover: { clusterId: string } | undefined;
};

export type RootStackParamList = {
  Onboarding: NavigatorScreenParams<OnboardingStackParamList> | undefined;
  Main: NavigatorScreenParams<MainStackParamList> | undefined;
  /** m2226 深链 reset-password?resetToken=&email= */
  ResetPassword: { resetToken?: string; email?: string } | undefined;
  WebView: { url: string } | undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- 声明合并，给 React Navigation 全局注册路由表
    interface RootParamList extends RootStackParamList {}
  }
}
