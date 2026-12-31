/**
 * 在当前栈压一层某人的主页（2026-12-22 从 useElementViewerMenu 抽出来，帖子卡片、评论弹窗、帖子页共用）。
 * 主页栈（ProfileNavigator）里没有 Profile 路由，只有 ProfileRoot：在那里 navigate('Profile') 会冒泡到外层，
 * 在「我的」标签就是切到当前标签、原地不动。其余栈 navigate 遇到已有的 Profile 会退回去，所以都用 push。
 * 搜索页直接在主栈上，主栈没有主页路由：经 Explore 导航器打开（同 SearchScreen，2026-12-22）。
 */
type Nav = {
  push?: (route: string, params: object) => void;
  navigate: (route: string, params: object) => void;
  getState?: () => { routeNames: readonly string[] } | undefined;
};

export function pushProfile(navigation: unknown, userId: string) {
  const nav = navigation as Nav;
  const routes = nav.getState?.()?.routeNames;
  if (routes?.includes('Explore')) return nav.navigate('Explore', { screen: 'Profile', params: { userId } });
  const target = routes?.includes('ProfileRoot') ? 'ProfileRoot' : 'Profile';
  (nav.push ?? nav.navigate)(target, { userId });
}
