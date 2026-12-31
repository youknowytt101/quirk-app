/**
 * 游戏页（网页版宿主，2026-12-19，docs/GAME_PUBLISHING.md 5.1、5.3、5.4、6.1；本版自有，参考版没有）。路由 GamePlay，地址 /games/<slug>/play，
 * 开发者预览带 ?preview=1&v=<版本 id>。工具（category tool）也在这里打开。
 * 2026-12-20 起逻辑在 host/useGameHost.ts、外壳在 host/GameHostView.tsx（和安卓 WebView 宿主共用），这里只管 iframe 这一层：
 * - iframe：sandbox 只给 allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock，allow="autoplay; gamepad"（不给 fullscreen：游戏已经铺满，全屏接口能盖住右上角的胶囊）；
 *   不给 top-navigation / popups / forms / modals（游戏跳不走、弹不出窗）
 * - 桥：只认这个 iframe、这个游戏子域来源的消息；发回去也指定目标来源
 * - 浏览器切到后台发 pause、回来发 resume；浏览器返回（= 安卓返回键）交给 host.onBack
 * - 离开页面结束会话，关闭标签页用 pagehide 补报。支持文件分享时附带图片。
 */
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fixedColors } from '@quirk/tokens/tokens';
import { beaconGameExit } from '@quirk/data/queries/gamesQueries';
import { addPriorityBackListener } from '../../platform/web/backHandler';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { copyLink } from '../../utils/copyLink';
import { GameHostView } from './host/GameHostView';
import { useGameHost, type GamePlayParams } from './host/useGameHost';

type Nav = {
  goBack: () => void;
  navigate: (route: string, params?: object) => void;
  canGoBack: () => boolean;
  replace: (route: string, params?: object) => void;
};

export function GamePlayScreen({ navigation, route }: { navigation: Nav; route: { params?: GamePlayParams } }) {
  // 游戏铺满整页，安全区和右上角胶囊的位置交给游戏自己让
  const insets = useSafeAreaInsets();
  useHideDynamicBar();
  const focused = useIsFocused();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const params = route.params ?? {};

  const close = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('GameDetail', { slug: params.slug });
  }, [navigation, params.slug]);

  const host = useGameHost({
    params,
    focused,
    insets,
    // 横屏游戏在竖的页面里居中、上下留黑边，胶囊多半压不到它
    frameTop: () => frameRef.current?.getBoundingClientRect().top ?? 0,
    post: (msg, origin) => frameRef.current?.contentWindow?.postMessage(msg, origin),
    share: async ({ title, text, url, image }) => {
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (nav.share) {
        try {
          const data: ShareData = { title, text: text ?? undefined, url };
          if (image && nav.canShare) {
            // 图片解不出来（base64 坏了）就只分享文字和链接，不让整次分享失败
            try {
              const comma = image.indexOf(',');
              const mime = image.slice(5, image.indexOf(';'));
              const file = new File([Uint8Array.from(atob(image.slice(comma + 1)), (c) => c.charCodeAt(0))], 'game.' + mime.split('/')[1], { type: mime });
              if (nav.canShare({ ...data, files: [file] })) data.files = [file];
            } catch {
              // 不带图
            }
          }
          await nav.share(data);
          return true;
        } catch {
          return false;
        }
      }
      await copyLink(url);
      return true;
    },
    close,
  });
  const { gameOrigin, toGame } = host;

  // —— 收游戏的消息：只认这个 iframe、这个来源 ——
  const handleRef = useRef(host.handleMessage);
  handleRef.current = host.handleMessage;
  useEffect(() => {
    if (!gameOrigin) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || e.origin !== gameOrigin) return;
      handleRef.current(e.data);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [gameOrigin]);

  // —— 切后台：pause / resume ——
  useEffect(() => {
    if (!gameOrigin) return;
    const onVisibility = () => toGame(document.hidden ? 'pause' : 'resume', {});
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [gameOrigin, toGame]);

  // —— 返回键：先问游戏 ——
  const backRef = useRef(host.onBack);
  backRef.current = host.onBack;
  useEffect(() => {
    if (!focused) return;
    return addPriorityBackListener(() => backRef.current());
  }, [focused]);

  // —— 手机转了方向：游戏区域可能挪到胶囊下面去了，或者反过来 ——
  const layoutRef = useRef(host.sendLayout);
  layoutRef.current = host.sendLayout;
  useEffect(() => {
    // 等页面按新尺寸排好再量
    const onResize = () => requestAnimationFrame(() => layoutRef.current());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { session, currentSession } = host;
  useEffect(() => {
    if (!session) return;
    const onHide = (event: PageTransitionEvent) => {
      const latest = currentSession.current;
      if (!event.persisted && latest?.playId === session.playId) beaconGameExit(latest.sessionToken);
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [session, currentSession]);
  return (
    <GameHostView host={host} insets={insets} onOpenProfile={(userId) => navigation.navigate('Explore', { screen: 'Profile', params: { userId } })}>
      {session ? (
        <iframe
          key={session.playId}
          ref={frameRef}
          title={host.title}
          src={session.launchUrl}
          onLoad={host.onFrameLoad}
          sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock"
          allow="autoplay; gamepad"
          referrerPolicy="no-referrer"
          style={{
            position: 'absolute',
            inset: 0,
            margin: 'auto',
            width: '100%',
            // 横屏游戏在竖的 480 栏里按 16:9 居中、上下留黑边（vw 是整个窗口宽，大屏上不对，所以用宽高比）
            ...(session.orientation === 'landscape' ? { aspectRatio: '16 / 9', maxHeight: '100%', height: 'auto' } : { height: '100%' }),
            border: 0,
            background: fixedColors.mediaBackground,
          }}
        />
      ) : null}
    </GameHostView>
  );
}
