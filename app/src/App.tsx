import { NavigationContainer } from '@react-navigation/native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Dimensions, PixelRatio } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as UrqlProvider } from 'urql';

import { AppAlertHost } from './components/AppAlert';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppToast } from './components/AppToast';
import { ReportSheetHost } from './features/shared/ReportSheet';
import { LaunchSplashOverlay } from './components/LaunchSplashOverlay';
import { tokenStore } from '@quirk/data/api/tokenStore';
import { getUrqlClientSnapshot, subscribeToUrqlClientChanges } from '@quirk/data/urql/client';
import { navigationRef, useDeepLinking } from './navigation/deepLinking';
import { installWebBack } from './navigation/webBack';
import { onNavigationStateChange, readInitialNavigationState } from './navigation/webNavigationState';
import { MaintenancePage } from './features/gate/MaintenancePage';
import { UpdateVersionPage } from './features/gate/UpdateVersionPage';
import { WebAutofillStyle } from './components/WebAutofillStyle';
import { useIsMaintenanceEnabled, useRequiredAppUpdate } from './features/gate/useAppGates';
import { useEmbeddedLaunchUpdate } from './features/gate/useEmbeddedLaunchUpdate';
import { useStaleInstallPrompt } from './features/gate/useStaleInstallPrompt';
import { RootNavigator } from './navigation/RootNavigator';
import { KeyboardSafeArea } from './platform/KeyboardSafeArea';
import { prewarmFeedImages } from './state/feedImageUrlCache';
import { setGridThumbnailPixelsProvider } from '@quirk/core/imageUrl';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS } from './theme/barConstants';
import { startEndpointProbes } from '@quirk/data/endpoints';
import { currentViewerId } from '@quirk/data/state/session';
import { useReattachMediaUploads } from './features/upload/useReattachMediaUploads';
import { usePushNotifications } from './features/push/usePushNotifications';
import { CreditsEmptySheetHost } from './features/credits/CreditsEmptySheet';
import { useAppStatusBarStyle } from './theme/statusBar';
import { useNavigationTheme } from './theme/navigationTheme';
import { useRootViewBackground } from './theme/rootBackground';

SplashScreen.preventAutoHideAsync().catch(() => {});
// 【本版 2026-12-12】缩略图分档（@quirk/core/imageUrl gridThumbnailWidth）：网格一列要多少像素 = 两列瀑布流列宽 × 像素密度
// （网页版窗口宽已封顶到 480 栏，见 platform/web/dimensions）；第一次出缩略图时才算
setGridThumbnailPixelsProvider(
  () => ((Dimensions.get('window').width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS) * PixelRatio.get(),
);
// m540：启动屏收起前落盘预取上次 For You 首屏前 4 张图（键按缓存的用户 id，S6 / F6）
prewarmFeedImages(currentViewerId() ?? undefined);
// 【本版新增】C-01 地址池：有备用地址才在后台探测，不挡启动（data/endpoints）
startEndpointProbes();

/** 最外层兜底：页面以外的地方（导航、底栏、浮层）渲染出错时画错误页，不闪退。启动遮罩可能还没机会关原生启动图，这里关掉 */
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardSafeArea>
          <ErrorBoundary where="root" onError={() => void SplashScreen.hideAsync().catch(() => {})}>
            <AppContent />
          </ErrorBoundary>
        </KeyboardSafeArea>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppContent() {
  // 原生启动图现在由 LaunchSplashOverlay 关（m2053 t1：挂载 500ms 后兜底 hideAsync，
  // 退场时也会提前关），这里不再自己关。
  // 字体族 "Inter" 由 app.json 的 expo-font 安卓配置装进 res/font，不需要在 JS 侧加载

  // m2053 props.appReady 来自 app 启动准备（会话恢复等）。
  // 批 2 起本版也有会话恢复：登录态和偏好走同步存储（挂载前就已读好），
  // 令牌走 expo-secure-store（异步），所以等它水合完再置 appReady，
  // 免得启动遮罩退场后第一批请求漏带令牌。失败也要放行，不能卡在遮罩上。
  const [appReady, setAppReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  useEffect(() => {
    let active = true;
    tokenStore
      .hydrate()
      .catch(() => undefined)
      .finally(() => {
        if (active) setAppReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  // 【本版新增】跑安装包内置 JS 时，遮罩等原生启动检查：有新版就下完立刻重载成最新版（见 useEmbeddedLaunchUpdate）
  const updateGateOpen = useEmbeddedLaunchUpdate();
  const onSplashFinish = useCallback(() => setSplashDone(true), []);
  // m1999：状态栏跟应用当前主题走而不是跟系统；取值统一在 theme/statusBar.ts，页面里要「跟随主题」也取那个
  const statusBarStyle = useAppStatusBarStyle();
  // 本版 2026-12-11：根视图底色和导航主题底色同样跟应用主题（fade 转场半透明的那几帧不泛白，见 theme/rootBackground.ts）
  useRootViewBackground();
  const navigationTheme = useNavigationTheme();
  // m2219 useDeepLinking（本版目前不处理任何路径，只留解析与排队机制，见 navigation/deepLinking.ts）
  const onDeepLinkingReady = useDeepLinking();
  // 网页版：浏览器返回 = 安卓返回键（navigation/webBack.web.ts；App 端是空函数）
  const onNavigationReady = useCallback(() => {
    installWebBack();
    // 网页版：启动后就把地址栏换成当前页面的路径（之后每次导航由 onStateChange 更新）
    onNavigationStateChange?.(navigationRef.getRootState());
    onDeepLinkingReady();
  }, [onDeepLinkingReady]);
  // 网页版：刷新 / 被系统杀掉后重新载入时回到原来的页面（navigation/webNavigationState.web.ts；App 端是 undefined）
  const [initialNavigationState] = useState(readInitialNavigationState);
  // 推送（2026-12-08，features/push）：渠道、前台不弹、登录后登记令牌、点开通知走深链
  usePushNotifications();
  // m539 AppContent：按快照取 urql 客户端，clearUrqlCache（登出）后换新客户端（见 data/urql/client.ts）
  const urqlClient = useSyncExternalStore(subscribeToUrqlClientChanges, getUrqlClientSnapshot).client;
  // m539 AppContent：useRequiredAppUpdate → RequiredUpdateGate（m1312，要更新时整个换成 UpdateVersionPage m1313）；
  // useIsMaintenanceEnabled → MaintenancePage（m1088）盖在最上层。本版开关和最低版本由自有后端下发（Q-11）
  const isUpdateRequired = useRequiredAppUpdate();
  const isMaintenance = useIsMaintenanceEnabled();
  // 本版 2026-12-11：安装包收不到热更新时弹一次「去官网下新版」（可关闭；启动遮罩退场后、没被强制更新 / 维护页盖住时）
  useStaleInstallPrompt(splashDone && !isUpdateRequired && !isMaintenance);
  // m539 → m1753 useReattachMediaUploads：令牌水合完、登录了就对一遍上传队列（后台上传任务重连、继续收尾）
  useReattachMediaUploads(appReady);

  return (
    <KeyboardProvider>
      <StatusBar style={statusBarStyle} />
      {/* 网页版：浏览器自动填充的输入框不用浅黄底（components/WebAutofillStyle.web.tsx；App 端渲染空） */}
      <WebAutofillStyle />
      {isUpdateRequired ? (
        <UpdateVersionPage />
      ) : (
        <>
          <UrqlProvider value={urqlClient}>
            <NavigationContainer
              ref={navigationRef}
              theme={navigationTheme}
              initialState={initialNavigationState}
              onStateChange={onNavigationStateChange}
              onReady={onNavigationReady}
            >
              <RootNavigator />
            </NavigationContainer>
          </UrqlProvider>
          {/* m2207 AppToast：全局提示，盖在导航之上 */}
          <AppToast />
          {/* 本版：应用内提示框（替代系统 Alert.alert） */}
          <AppAlertHost />
          {/* 游客点举报、登录回来接着做的那个弹层 */}
          <ReportSheetHost />
          {/* AI 积分用完（2026-12-23，openCreditsEmpty 在哪都能调） */}
          <CreditsEmptySheetHost />
          {isMaintenance ? <MaintenancePage /> : null}
        </>
      )}
      {/* m2053 LaunchSplashOverlay：盖在最上层，退场动画跑完后卸载 */}
      {splashDone ? null : <LaunchSplashOverlay appReady={appReady && updateGateOpen} onFinish={onSplashFinish} />}
    </KeyboardProvider>
  );
}
