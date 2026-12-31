/**
 * 主导航里「不是第一屏」的页面（2026-12-12，网页版拆包）：原生直接导出页面组件，行为和以前在 MainNavigator 里直接 import 一样；
 * 网页版（lazyScreens.web.tsx）改成按需加载，主 JS 包不再带这些页面，首屏下载更少，首屏渲染完后空闲时再预取。
 * 第一屏（首页、登录页）和常驻挂载的组件（底栏、侧边栏、新建面板）不放这里。
 */
export { UserClusterScreen } from '../features/cluster/UserClusterScreen';
export { PostScreen } from '../features/element/post/PostScreen';
export { MediaScreen } from '../features/element/media/MediaScreen';
export { SelectClusterElementsScreen } from '../features/cluster/SelectClusterElementsScreen';
export { ProfileConnectionsScreen } from '../features/profile/ProfileConnectionsScreen';
export { ProfileScreen } from '../features/profile/ProfileScreen';
export { ActivityScreen } from '../features/activity/ActivityScreen';
export { NearbyPeopleScreen } from '../features/chat/nearby/NearbyPeopleScreen';
export { ChatGroupSettingsScreen } from '../features/chat/ChatGroupSettingsScreen';
export { ChatNewScreen } from '../features/chat/ChatNewScreen';
export { ChatScreen } from '../features/chat/ChatScreen';
export { ChatThreadScreen } from '../features/chat/ChatThreadScreen';
export { InfiniteCanvasScreen } from '../features/canvas/InfiniteCanvasScreen';
export { ChangeCoverScreen } from '../features/cluster/ChangeCoverScreen';
export { EditClusterScreen } from '../features/cluster/EditClusterScreen';
export { AllElementsScreen } from '../features/settings/allElements/AllElementsScreen';
export { PlansScreen } from '../features/premium/PlansScreen';
export { CreditsScreen } from '../features/credits/CreditsScreen';
export { CreatorStatsScreen } from '../features/creator/CreatorStatsScreen';
export { ElementHistoryScreen } from '../features/creator/ElementHistoryScreen';
export { EditProfileScreen } from '../features/settings/profile/EditProfileScreen';
export { AccountDetailsScreen } from '../features/settings/account/AccountDetailsScreen';
export { UpdatePasswordScreen } from '../features/settings/account/UpdatePasswordScreen';
export { BlockedAccountsScreen } from '../features/settings/BlockedAccountsScreen';
export { ContentFilteringScreen } from '../features/settings/ContentFilteringScreen';
export { LanguageScreen } from '../features/settings/LanguageScreen';
export { SettingsScreen } from '../features/settings/SettingsScreen';
export { CropPictureScreen } from '../features/settings/CropPictureScreen';
export { SearchScreen } from '../features/search/SearchScreen';
export { DiscoverScreen } from '../features/discover/DiscoverScreen';
export { AssistantScreen } from '../features/assistant/AssistantScreen';
export { AssistantSettingsScreen } from '../features/settings/AssistantSettingsScreen';
export { AssistantPermissionsScreen } from '../features/settings/AssistantPermissionsScreen';
export { GameDetailScreen } from '../features/games/GameDetailScreen';
export { GamePlayScreen } from '../features/games/GamePlayScreen';
export { GameDeveloperScreen } from '../features/games/developer/GameDeveloperScreen';
export { GameDeveloperGameScreen } from '../features/games/developer/GameDeveloperGameScreen';
export { CommandLineConnectScreen } from '../features/games/developer/CommandLineConnectScreen';
export { GameRepositoryScreen } from '../features/games/developer/GameRepositoryScreen';
export { GameRepositoryGameScreen } from '../features/games/developer/GameRepositoryGameScreen';

/** 预取这些页面的代码（原生已经在包里，什么都不做；网页版见 lazyScreens.web.tsx） */
export function preloadLazyScreens() {}
