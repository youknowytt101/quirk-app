/**
 * 网页版：主导航里「不是第一屏」的页面按需加载（原生端和页面清单见 lazyScreens.tsx）。
 * 每个页面是一个 import()，Metro 导出网页版时打成单独的块；第一次进页面时下载（期间 Suspense 显示空白，页面自己的背景随后出来），
 * 首屏渲染完后 preloadLazyScreens 在浏览器空闲时把所有块预取下来，之后进页面不再等。
 * 2026-12-12 拆包前主 JS 7.1MB（gzip 1.87MB），首屏要整份下完、解析完才开始渲染。
 * 画布页例外：要先加载 CanvasKit（Skia 按需加载，见 platform/web/skiaLoader.ts），也不在空闲时预取。
 */
import { lazy, Suspense, type ComponentType } from 'react';

import { ensureCanvasKit } from '../platform/web/skiaLoader';
import { scheduleIdle } from '../utils/idleCallback';

type AnyScreen = ComponentType<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const loaders: (() => Promise<unknown>)[] = [];

/** preload false：不在空闲时预取（会连带加载别的大资源的页面，例如画布页要先加载 CanvasKit） */
function lazyScreen<T extends AnyScreen>(load: () => Promise<T>, { preload = true }: { preload?: boolean } = {}): T {
  let pending: Promise<T> | null = null;
  // 预取和真正渲染共用同一次下载；下载失败（断网）清掉，下次进页面重下
  const once = () =>
    (pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    }));
  if (preload) loaders.push(once);
  const Lazy = lazy<AnyScreen>(() => once().then((component) => ({ default: component })));
  const Screen = (props: object) => (
    <Suspense fallback={null}>
      <Lazy {...props} />
    </Suspense>
  );
  return Screen as unknown as T;
}

export const UserClusterScreen = lazyScreen(() => import('../features/cluster/UserClusterScreen').then((m) => m.UserClusterScreen));
export const PostScreen = lazyScreen(() => import('../features/element/post/PostScreen').then((m) => m.PostScreen));
export const MediaScreen = lazyScreen(() => import('../features/element/media/MediaScreen').then((m) => m.MediaScreen));
export const SelectClusterElementsScreen = lazyScreen(() =>
  import('../features/cluster/SelectClusterElementsScreen').then((m) => m.SelectClusterElementsScreen),
);
export const ProfileConnectionsScreen = lazyScreen(() => import('../features/profile/ProfileConnectionsScreen').then((m) => m.ProfileConnectionsScreen));
export const ProfileScreen = lazyScreen(() => import('../features/profile/ProfileScreen').then((m) => m.ProfileScreen));
export const ActivityScreen = lazyScreen(() => import('../features/activity/ActivityScreen').then((m) => m.ActivityScreen));
export const NearbyPeopleScreen = lazyScreen(() => import('../features/chat/nearby/NearbyPeopleScreen').then((m) => m.NearbyPeopleScreen));
export const ChatGroupSettingsScreen = lazyScreen(() => import('../features/chat/ChatGroupSettingsScreen').then((m) => m.ChatGroupSettingsScreen));
export const ChatNewScreen = lazyScreen(() => import('../features/chat/ChatNewScreen').then((m) => m.ChatNewScreen));
export const ChatScreen = lazyScreen(() => import('../features/chat/ChatScreen').then((m) => m.ChatScreen));
export const ChatThreadScreen = lazyScreen(() => import('../features/chat/ChatThreadScreen').then((m) => m.ChatThreadScreen));
// 画布页整页用 Skia：先加载 CanvasKit 再求值它的模块（platform/web/skiaLoader.ts）；不预取，免得只逛首页的人也加载 CanvasKit
export const InfiniteCanvasScreen = lazyScreen(() => ensureCanvasKit().then(() => import('./skiaFeatures').then((m) => m.InfiniteCanvasScreen)), {
  preload: false,
});
export const ChangeCoverScreen = lazyScreen(() => import('../features/cluster/ChangeCoverScreen').then((m) => m.ChangeCoverScreen));
export const EditClusterScreen = lazyScreen(() => import('../features/cluster/EditClusterScreen').then((m) => m.EditClusterScreen));
export const AllElementsScreen = lazyScreen(() => import('../features/settings/allElements/AllElementsScreen').then((m) => m.AllElementsScreen));
export const PlansScreen = lazyScreen(() => import('../features/premium/PlansScreen').then((m) => m.PlansScreen));
export const CreditsScreen = lazyScreen(() => import('../features/credits/CreditsScreen').then((m) => m.CreditsScreen));
export const CreatorStatsScreen = lazyScreen(() => import('../features/creator/CreatorStatsScreen').then((m) => m.CreatorStatsScreen));
export const ElementHistoryScreen = lazyScreen(() => import('../features/creator/ElementHistoryScreen').then((m) => m.ElementHistoryScreen));
export const EditProfileScreen = lazyScreen(() => import('../features/settings/profile/EditProfileScreen').then((m) => m.EditProfileScreen));
export const AccountDetailsScreen = lazyScreen(() => import('../features/settings/account/AccountDetailsScreen').then((m) => m.AccountDetailsScreen));
export const UpdatePasswordScreen = lazyScreen(() => import('../features/settings/account/UpdatePasswordScreen').then((m) => m.UpdatePasswordScreen));
export const BlockedAccountsScreen = lazyScreen(() => import('../features/settings/BlockedAccountsScreen').then((m) => m.BlockedAccountsScreen));
export const ContentFilteringScreen = lazyScreen(() => import('../features/settings/ContentFilteringScreen').then((m) => m.ContentFilteringScreen));
export const LanguageScreen = lazyScreen(() => import('../features/settings/LanguageScreen').then((m) => m.LanguageScreen));
export const SettingsScreen = lazyScreen(() => import('../features/settings/SettingsScreen').then((m) => m.SettingsScreen));
export const CropPictureScreen = lazyScreen(() => import('../features/settings/CropPictureScreen').then((m) => m.CropPictureScreen));
export const SearchScreen = lazyScreen(() => import('../features/search/SearchScreen').then((m) => m.SearchScreen));
export const DiscoverScreen = lazyScreen(() => import('../features/discover/DiscoverScreen').then((m) => m.DiscoverScreen));
export const AssistantScreen = lazyScreen(() => import('../features/assistant/AssistantScreen').then((m) => m.AssistantScreen));
export const AssistantSettingsScreen = lazyScreen(() => import('../features/settings/AssistantSettingsScreen').then((m) => m.AssistantSettingsScreen));
export const AssistantPermissionsScreen = lazyScreen(() => import('../features/settings/AssistantPermissionsScreen').then((m) => m.AssistantPermissionsScreen));
export const GameDetailScreen = lazyScreen(() => import('../features/games/GameDetailScreen').then((m) => m.GameDetailScreen));
export const GamePlayScreen = lazyScreen(() => import('../features/games/GamePlayScreen').then((m) => m.GamePlayScreen));
export const GameDeveloperScreen = lazyScreen(() => import('../features/games/developer/GameDeveloperScreen').then((m) => m.GameDeveloperScreen));
export const GameDeveloperGameScreen = lazyScreen(() => import('../features/games/developer/GameDeveloperGameScreen').then((m) => m.GameDeveloperGameScreen));
export const CommandLineConnectScreen = lazyScreen(() =>
  import('../features/games/developer/CommandLineConnectScreen').then((m) => m.CommandLineConnectScreen),
);
export const GameRepositoryScreen = lazyScreen(() => import('../features/games/developer/GameRepositoryScreen').then((m) => m.GameRepositoryScreen));
export const GameRepositoryGameScreen = lazyScreen(() =>
  import('../features/games/developer/GameRepositoryGameScreen').then((m) => m.GameRepositoryGameScreen),
);

let preloaded = false;

/** 浏览器空闲时依次下载所有页面块（只做一次；失败的等真正进页面时再下） */
export function preloadLazyScreens() {
  if (preloaded) return;
  preloaded = true;
  scheduleIdle(
    () => {
      void loaders.reduce<Promise<unknown>>((chain, load) => chain.then(() => load().catch(() => undefined)), Promise.resolve());
    },
    { timeout: 3000, fallbackDelayMs: 1500 },
  );
}
