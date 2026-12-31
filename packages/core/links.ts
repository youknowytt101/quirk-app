/**
 * 外部链接。结构取自参考版 常量模块（work/data/constants.json，参考版都指向 参考版站点 / 参考版 官方账号）；
 * 2026-11-24 改名 Unii 后全部指向自己的网站 uniiapp.com（2026-11-25 再改名 Quirk，域名先保留）（页面在 VPS 的 /srv/edge/sites/unii.caddy）。
 */
export const WEBSITE_URL = 'https://uniiapp.com';

export const TERMS_OF_SERVICE_URL = `${WEBSITE_URL}/terms`;
export const PRIVACY_POLICY_URL = `${WEBSITE_URL}/privacy`;
export const HELP_CENTER_URL = `${WEBSITE_URL}/help`;
/** App 下载页（官网扫码 / 按钮同一个，2026-11-26 起总是最新官网 APK）；首页侧边栏「邀请好友」分享它 */
export const DOWNLOAD_URL = `${WEBSITE_URL}/download`;

/** 分享链接前缀：主页 `/<用户名>`、合集 `/<用户名>/<合集 id>`、元素 `/e/<id>`、画布 `/canvas?e=|c=`（参考版是 参考版站点 同样的路径） */
export const PROFILE_URL_BASE = `${WEBSITE_URL}/`;
export const ELEMENT_URL_BASE = `${WEBSITE_URL}/e/`;
export const CANVAS_URL_BASE = `${WEBSITE_URL}/canvas`;

/**
 * 设置页 Join community、Follow @QUIRK，维护页的 Instagram / X，引导页的创作者工具（参考版的 Slack / IG / X / 参考版合作页）。
 * Quirk 还没有这些账号（2026-11-24 用户定先占位）：都指向 uniiapp.com 上的占位页，有了账号再换成真实地址。
 */
export const COMMUNITY_URL = `${WEBSITE_URL}/community`;
export const INSTAGRAM_URL = `${WEBSITE_URL}/instagram`;
export const X_URL = `${WEBSITE_URL}/x`;
export const PARTNER_TOOLS_URL = `${WEBSITE_URL}/partner`;

/**
 * 网页版（2026-12-10）和玩家游戏（2026-12-19，docs/GAME_PUBLISHING.md）：
 * - 游戏页 `/games/<slug>/play`（安卓旧包没有 WebView 时用应用内浏览器开它）、开发者后台 `/developer`、打包规范 `uniiapp.com/games/spec`
 */
export const WEB_APP_URL = 'https://quirk.uniiapp.com';
export const GAMES_WEB_URL_BASE = `${WEB_APP_URL}/games/`;
export const GAME_DEVELOPER_URL = `${WEB_APP_URL}/developer`;
export const GAME_SPEC_URL = `${WEBSITE_URL}/games/spec`;
/** 游戏站点域名：每个游戏 `https://<slug>.quirkygames.fun`（服务端 GAMES_SITE_DOMAIN，server/deploy/quirkygames.caddy） */
export const GAMES_SITE_DOMAIN = 'quirkygames.fun';
export const gameSiteHost = (slug: string) => `${slug}.${GAMES_SITE_DOMAIN}`;
