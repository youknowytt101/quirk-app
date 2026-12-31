/**
 * App 里游戏页的 WebView 宿主（安卓、iOS）（2026-12-20，docs/GAME_PUBLISHING.md 5.2、5.4、4.1、4.3）。只在装了 react-native-webview 原生模块的安装包里由
 * GamePlayScreen.tsx 懒加载（老包一 import react-native-webview 就找不到原生模块，所以单独成文件、探测到了才加载）。
 * 逻辑在 useGameHost、外壳在 GameHostView（和网页版共用），这里只管 WebView 这一层：
 * - 只许加载这个游戏的来源（onShouldStartLoadWithRequest，别的一律拦下，不帮游戏打开外链）；关文件访问、不开多窗口、不开第三方 Cookie；
 *   摄像头 / 麦克风授权一律拒（mediaCapturePermissionGrantType deny）；mediaPlaybackRequiresUserAction=false；只有开发包开调试
 * - 页面开始加载时注入：去掉 RTCPeerConnection 等（4.3，WebRTC 能绕过 CSP 往外发数据）、document.cookie 改成空操作（4.1，子域能写父域 Cookie）。
 *   react-native-webview 13.16 在安卓上是 onPageStarted 里 evaluateJavascript：只到主框架（ForMainFrameOnly 那个开关安卓不认，iOS 认，子框架也注入），
 *   也不保证早于页面第一段脚本，所以只算尽力堵（GAME_PUBLISHING 4.3 本来就把 WebRTC 列为剩下的泄露口，靠第 1 节第 2 条兜底）
 * - 桥：游戏 → 宿主走 window.ReactNativeWebView.postMessage，只认顶层页面是这个游戏来源时发的（安卓的桥对页面里所有框架都可见，
 *   e.nativeEvent.url 是顶层地址；游戏页里嵌的框架也只能是同一来源，CSP 不许外站，再加上 useGameHost 的白名单、逐类型校验和限频）；
 *   宿主 → 游戏用 injectJavaScript 在 window 上派发 message 事件
 * - 安卓返回键交给 host.onBack；App 切后台发 pause、回来发 resume
 * - share：系统分享面板（文字 + 游戏链接）
 * 由原生导航栈设置游戏方向。
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Share, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { fixedColors } from '@quirk/tokens/tokens';
import { GameHostView } from './GameHostView';
import { useGameHost, type GamePlayParams } from './useGameHost';

type Nav = { setOptions: (o: { orientation: 'portrait' | 'landscape' }) => void; goBack: () => void; navigate: (route: string, params?: object) => void };

/** 页面脚本运行前：去掉 WebRTC、把 document.cookie 变成空操作（游戏读不到也写不了 Cookie） */
const GUARD_JS = `(function () {
  try {
    ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription', 'RTCIceCandidate'].forEach(function (k) {
      try { Object.defineProperty(window, k, { value: undefined, writable: false, configurable: false }); } catch (e) {}
    });
    Object.defineProperty(Document.prototype, 'cookie', { get: function () { return ''; }, set: function () {}, configurable: false });
  } catch (e) {}
})();
true;`;

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

const LINE_SEP = new RegExp(String.fromCharCode(0x2028), 'g');
const PARA_SEP = new RegExp(String.fromCharCode(0x2029), 'g');

/** 发给游戏的一条消息 → 注入的脚本（JSON 字面量；行 / 段分隔符转义，免得老引擎当成换行） */
const dispatchScript = (msg: unknown) => {
  const json = JSON.stringify(msg).replace(LINE_SEP, '\\u2028').replace(PARA_SEP, '\\u2029');
  return `(function(){window.dispatchEvent(new MessageEvent('message',{data:${json}}));})();true;`;
};

export default function NativeGameHost({ navigation, params }: { navigation: Nav; params: GamePlayParams }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const webRef = useRef<WebView<object>>(null);
  const [settled, setSettled] = useState(false);

  const host = useGameHost({
    params,
    focused,
    insets,
    settled,
    post: (msg) => webRef.current?.injectJavaScript(dispatchScript(msg)),
    share: async ({ title, text, url }) => {
      const r = await Share.share({ title, message: text ? `${text}\n${url}` : url });
      return r.action === Share.sharedAction;
    },
    close: navigation.goBack,
  });
  const { gameOrigin, toGame, session } = host;

  useEffect(() => {
    if (!focused) return;
    navigation.setOptions({ orientation: session?.orientation ?? 'portrait' });
    return () => navigation.setOptions({ orientation: 'portrait' });
  }, [navigation, focused, session?.orientation]);
  // —— 转好屏没有：方向对了、安全区不再变了。大屏上系统可能不听锁定方向，等一秒半也算好 ——
  const { width, height } = useWindowDimensions();
  const turned = session != null && width > height === (session.orientation === 'landscape');
  useEffect(() => {
    setSettled(false);
    if (session == null) return;
    const timer = setTimeout(() => setSettled(true), turned ? 200 : 1500);
    return () => clearTimeout(timer);
  }, [session, turned, insets.top, insets.right, insets.bottom, insets.left]);

  // —— 返回键 ——
  const backRef = useRef(host.onBack);
  backRef.current = host.onBack;
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, [focused]);

  // —— 切后台：pause / resume ——
  useEffect(() => {
    if (!gameOrigin) return;
    const sub = AppState.addEventListener('change', (state) => {
      // 计时器在后台不走：切走前先按现在的位置回开局参数，回来再有变化会补发
      if (state !== 'active') setSettled(true);
      toGame(state === 'active' ? 'resume' : 'pause', {});
    });
    return () => sub.remove();
  }, [gameOrigin, toGame]);

  const onMessage = (e: WebViewMessageEvent) => {
    // 只认这个游戏来源的页面（游戏跳不走，这里再兜一层）
    if (!gameOrigin || originOf(e.nativeEvent.url) !== gameOrigin) return;
    host.handleMessage(e.nativeEvent.data);
  };

  return (
    <GameHostView host={host} insets={insets} onOpenProfile={(userId) => navigation.navigate('Explore', { screen: 'Profile', params: { userId } })}>
      {session && gameOrigin ? (
        <WebView<object>
          key={session.playId}
          ref={webRef}
          source={{ uri: session.launchUrl }}
          originWhitelist={[gameOrigin]}
          onShouldStartLoadWithRequest={(req) => req.url === 'about:blank' || originOf(req.url) === gameOrigin}
          onMessage={onMessage}
          onLoadEnd={host.onFrameLoad}
          injectedJavaScriptBeforeContentLoaded={GUARD_JS}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          thirdPartyCookiesEnabled={false}
          mixedContentMode="never"
          mediaCapturePermissionGrantType="deny"
          mediaPlaybackRequiresUserAction={false}
          // 全屏接口能盖住右上角的胶囊，游戏本来就铺满了
          allowsFullscreenVideo={false}
          textZoom={100}
          overScrollMode="never"
          // iOS：不回弹、不让系统按安全区挪内容，视频在页面里放（默认会跳全屏播放器）
          bounces={false}
          contentInsetAdjustmentBehavior="never"
          allowsInlineMediaPlayback
          setBuiltInZoomControls={false}
          webviewDebuggingEnabled={__DEV__}
          style={{ flex: 1, backgroundColor: fixedColors.mediaBackground }}
          containerStyle={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
    </GameHostView>
  );
}
