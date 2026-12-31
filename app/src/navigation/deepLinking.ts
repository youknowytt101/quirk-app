/**
 * 深链（m2219 useDeepLinking + m2226 handleDeepLink + m2242 linking 配置）。
 *
 * 参考版：
 * - 前缀（m2242）：'参考版 scheme'、'参考版站点'、'参考版站点'、'参考版短链'
 *   本版 2026-11-25 改名 Quirk（域名先保留 uniiapp.com）：'quirk://'、'https://uniiapp.com'（www.uniiapp.com 没有 DNS 记录，不列）
 * - m2226 handleDeepLink 返回 'handled' | 'blockedByAuth' | 未处理；m2219 对 blockedByAuth 的 URL 排队，
 *   登录后（isAuthenticated 变真、导航就绪）再处理一次（canResolveQueuedUrl）。
 * - external/accept-collaboration（m2226 handleExternalDeepLink）：已登录且有 inviteCode →
 *   navigate(MAIN, { screen: ACCEPT_INVITE, params: { inviteCode } })；未登录 → blockedByAuth；没有 inviteCode → 不处理。
 *
 * - reset-password?resetToken=&email=（m2226 navigateToResetPassword，canHandleDeepLinkWithoutAuth）：有 resetToken →
 *   navigate(RESET_PASSWORD, { resetToken, email })，登录与否都处理（重置页在根栈两组路由里都挂着）；没有 resetToken → 不处理。
 *
 * 本版原先只接了 accept-collaboration 这一条，2026-11-18 随协作者功能删除（用户要求）；社区分享链接 c/<社区 id>（2026-12-01）
 * 2026-12-05 随社区功能删除。现在只认 reset-password（2026-12-05 找回密码），其余只打开 App
 * （参考版其余几十种路径——用户名、合集、元素、搜索、设置等——没做）。
 * 网页 open.html 的「在 App 打开」按钮带着路径拉起 quirk://<路径>，以后接新路径在 handleDeepLink 里加。
 *
 * 2026-12-08 推送（features/push）：通知带 data.url 深链，点开走 openDeepLink，和外部链接同一套排队。新增四种路径，都要登录（没登录排队，登录后再处理），
 * 一律推进「消息」标签栈（通知页在那里，返回回到消息列表），initial: false 让消息列表留在底下：
 * - user/<用户 id> → 主页；cluster/<合集 id> → 合集页；element/<元素 id>[?comments=1] → 帖子页（带 comments=1 时滚到评论）；
 * - chat/<会话 id> → 聊天页。
 * 2026-12-13 游客浏览：user / cluster / element 不登录也打开（推进首页栈，游客的消息标签要登录）；只有 chat 没登录排队。
 * scheme：app.json `scheme: "quirk"` + AndroidManifest。https 域名的 App Links 需要域名验证（assetlinks.json），还没做，只认 quirk://；
 * 解析时仍按参考版接受 https 前缀，便于以后接自己的域名。
 */
import { type NavigationContainerRef } from '@react-navigation/native';
import { useCallback, useEffect } from 'react';
import { Linking } from 'react-native';

import { useSessionStore } from '@quirk/data/state/session';
import { elementViewerRouteParams, openElementViewer } from './openElementViewer';
import { navigationRef } from './navigationRef';
import { openSignIn } from './requireSignIn';

export type DeepLinkResult = 'handled' | 'blockedByAuth' | 'unhandled';

/** m2242 linking.prefixes */
export const DEEP_LINK_PREFIXES = ['quirk://', 'https://uniiapp.com'];

export type ParsedDeepLink = { segments: string[]; query: Record<string, string> };

export function parseDeepLink(url: string): ParsedDeepLink | null {
  const prefix = DEEP_LINK_PREFIXES.find((p) => url.toLowerCase().startsWith(p));
  if (prefix == null) return null;
  const rest = url.slice(prefix.length);
  const [pathPart, queryPart = ''] = rest.split('#')[0].split('?');
  const segments = pathPart
    .split('/')
    .filter((s) => s.length > 0)
    .map((s) => decodeURIComponent(s));
  const query: Record<string, string> = {};
  for (const pair of queryPart.split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return { segments, query };
}

type Nav = Pick<NavigationContainerRef<ReactNavigation.RootParamList>, 'navigate'>;

/**
 * 推进某个标签栈的某一页（标签根页留在底下）。登录后推进「消息」栈；游客的消息标签要登录，推进首页栈
 */
function pushInTab(navigation: Nav, tab: 'Chat' | 'Home', screen: string, params: object) {
  (navigation.navigate as (route: string, params: object) => void)('Main', {
    screen: 'MainTabs',
    params: { screen: tab, params: { screen, params, initial: false } },
  });
}

/** 认得的路径（推送点开 / 外部链接）：user / cluster / element / chat；chat 要登录，其余游客也能看（2026-12-13 游客浏览） */
const LINK_PATHS = new Set(['user', 'cluster', 'element', 'chat']);
const AUTH_PATHS = new Set(['chat']);

/** 认得的路径：reset-password、user / cluster / element / chat；其余只打开 App */
export function handleDeepLink(url: string, navigation: Nav, isAuthenticated: boolean): DeepLinkResult {
  const parsed = parseDeepLink(url);
  if (parsed == null) return 'unhandled';
  const [first, id] = parsed.segments;
  if (first === 'reset-password') {
    const resetToken = parsed.query.resetToken;
    if (!resetToken) return 'unhandled';
    navigation.navigate('ResetPassword', { resetToken, email: parsed.query.email || undefined });
    return 'handled';
  }
  if (first == null || !LINK_PATHS.has(first) || !id) return 'unhandled';
  if (!isAuthenticated && AUTH_PATHS.has(first)) return 'blockedByAuth';
  const tab = isAuthenticated ? 'Chat' : 'Home';
  if (first === 'user') pushInTab(navigation, tab, 'Profile', { userId: id });
  else if (first === 'cluster') pushInTab(navigation, tab, 'UserClusterRoot', { clusterId: id });
  else if (first === 'chat') pushInTab(navigation, tab, 'ChatThread', { conversationId: id });
  else {
    const openComments = parsed.query.comments === '1';
    openElementViewer({ id }, (params) => pushInTab(navigation, tab, 'ElementsViewer', elementViewerRouteParams({ ...params, openComments })));
  }
  return 'handled';
}

// ---- m2219 useDeepLinking：冷启 URL + 运行中 URL；未登录排队，登录后再处理 ----
// navigationRef 挪到 ./navigationRef（2026-12-13：登录门卫 requireSignIn 要用它，本文件又要调登录门卫，放这里成了循环引用），这里转出去保持原引用路径
export { navigationRef };

// 排队的链接放模块级：推送点开（features/push）和外部链接共用一个队列
let queuedUrl: string | null = null;

function flushQueuedDeepLink() {
  const url = queuedUrl;
  if (url == null || !navigationRef.isReady()) return;
  const result = handleDeepLink(url, navigationRef, useSessionStore.getState().status === 'signedIn');
  // blockedByAuth 留在队列里，登录后再试（m2219 canResolveQueuedUrl）；其余结果出队。
  // 2026-12-13 游客浏览：没登录时停在首页而不是登录页，要登录的链接（私信）弹登录页，不然看起来像点了没反应
  if (result === 'blockedByAuth') openSignIn();
  else queuedUrl = null;
}

/** 打开一个深链（导航没就绪 / 没登录时排队，就绪 / 登录后处理）；推送点开用 */
export function openDeepLink(url: string | null | undefined) {
  if (!url) return;
  queuedUrl = url;
  flushQueuedDeepLink();
}

export function useDeepLinking() {
  const isAuthenticated = useSessionStore((s) => s.status === 'signedIn');
  const flush = useCallback(() => flushQueuedDeepLink(), []);
  const open = useCallback((url: string | null | undefined) => openDeepLink(url), []);

  useEffect(() => {
    Linking.getInitialURL()
      .then(open)
      .catch(() => undefined);
    const sub = Linking.addEventListener('url', ({ url }) => open(url));
    return () => sub.remove();
  }, [open]);

  // 登录后再处理排队的（要登录的）链接；等一帧让登录弹层收起
  useEffect(() => {
    if (!isAuthenticated) return;
    const id = requestAnimationFrame(flush);
    return () => cancelAnimationFrame(id);
  }, [isAuthenticated, flush]);

  /** 交给 NavigationContainer onReady：冷启时导航还没就绪的链接在这里补处理 */
  return flush;
}
