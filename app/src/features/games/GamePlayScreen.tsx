/**
 * 游戏页（安卓，2026-12-20，docs/GAME_PUBLISHING.md 5.2）。路由 GamePlay，工具也在这里打开。
 * - 安装包带 react-native-webview 原生模块（2026-12-20 起打的包）：懒加载 host/NativeGameHost（WebView 宿主，逻辑和外壳同网页版）
 * - 老安装包没有：用应用内浏览器（Custom Tabs）打开网页版游戏页 `quirk.uniiapp.com/games/<slug>/play` 再退回上一页，不能直接崩。
 *   网页版和 App 的登录状态不通：没在网页版登录过的，开发者预览要在网页里再登录一次；正式游戏游客也能玩。
 */
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { lazy, Suspense, useEffect } from 'react';
import { TurboModuleRegistry, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { fixedColors } from '@quirk/tokens/tokens';
import { GAMES_WEB_URL_BASE } from '@quirk/core/links';
import { LogoSpinner } from '../../components/LogoSpinner';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { openInAppBrowser } from '../../utils/openInAppBrowser';
import type { GamePlayParams } from './host/useGameHost';

type Nav = { setOptions: (o: { orientation: 'portrait' | 'landscape' }) => void; goBack: () => void; navigate: (route: string, params?: object) => void };

/** 这个安装包带不带 WebView 原生模块 */
const HAS_WEBVIEW = TurboModuleRegistry.get('RNCWebViewModule') != null;
const NativeGameHost = HAS_WEBVIEW ? lazy(() => import('./host/NativeGameHost')) : null;

export function GamePlayScreen({ navigation, route }: { navigation: Nav; route: { params?: GamePlayParams } }) {
  // 整页覆盖：底栏收起来（同网页版 GamePlayScreen.web.tsx；12-20 v14 包实测 WebView 游戏页上底栏盖住了游戏下半截）
  useHideDynamicBar();
  const focused = useIsFocused();
  const p = route.params ?? {};
  if (NativeGameHost) {
    return (
      <>
        {focused ? <StatusBar style="light" hidden /> : null}
        <Suspense fallback={<Loading />}>
          <NativeGameHost navigation={navigation} params={p} />
        </Suspense>
      </>
    );
  }
  return <CustomTabsFallback navigation={navigation} params={p} />;
}

function CustomTabsFallback({ navigation, params: p }: { navigation: Nav; params: GamePlayParams }) {
  useEffect(() => {
    if (!p.slug) {
      navigation.goBack();
      return;
    }
    const query = p.preview ? `?preview=1${p.v ? `&v=${encodeURIComponent(p.v)}` : ''}` : '';
    void openInAppBrowser(`${GAMES_WEB_URL_BASE}${encodeURIComponent(p.slug)}/play${query}`).finally(() => navigation.goBack());
  }, [navigation, p.slug, p.preview, p.v]);
  return <Loading />;
}

function Loading() {
  return (
    <View style={styles.page}>
      <LogoSpinner size={24} tintColor={fixedColors.onMedia} />
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: fixedColors.mediaBackground },
}));
