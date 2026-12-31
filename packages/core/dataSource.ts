/**
 * 后端连接配置（端点、超时、环境档位）。页面不读这里。
 * 2026-12-05 起只有自有后端一种数据源（用户定删掉 mock 数据层），EXPO_PUBLIC_DATA_SOURCE / _OVERRIDES / MOCK_* 都不再认。
 *
 * 用 Expo 的 EXPO_PUBLIC_* 环境变量控制（构建时内联，改完要重启 metro：`npx expo start -c`）：
 *
 * - EXPO_PUBLIC_API_URL       GraphQL 端点（自有后端），**必填**，没配启动即报错；不再回退到参考版地址
 *     （否则登录会把用户输入的账号密码发给第三方 api.参考版站点，见 docs/integration/BACKEND_INTEGRATION_PLAN.md A-1）。
 *     【C-01 新增】可以写逗号分隔的多个端点：第一个是主地址，其余是备用（data/endpoints 冷启动竞速、连续失败自动换）。
 * - EXPO_PUBLIC_MEDIA_ORIGINS  【C-01 新增】媒体域名池，逗号分隔；第一个必须等于服务端 MEDIA_PUBLIC_BASE_URL（签名 URL 用的域名），
 *     其余是备用（签名不含域名，客户端直接换 origin）。没配或只有一个就不换。
 * - EXPO_PUBLIC_ENDPOINT_BLOCK 【C-01 新增，只给开发包实测用，production 忽略】逗号分隔的 origin，当成「被封」：
 *     探测一律不通、发往它的 API 请求直接抛网络错误。用来在模拟器上验证地址池切换。
 *
 * 本版新增（BACKEND_INTEGRATION_PLAN 第四节，A-2 / A-6）：
 * - EXPO_PUBLIC_APP_ENV       'development' | 'staging' | 'production'；没配时开发包是 development、发布包是 production。
 *     production 忽略调试用的变量（EXPO_PUBLIC_ENDPOINT_BLOCK）
 * - EXPO_PUBLIC_API_TIMEOUT_MS 每个请求的超时（毫秒），缺省 15000
 * 档位的落地：Expo CLI 按 NODE_ENV 读 app/.env.development / .env.production（及 .local），staging 在启动 / 构建时显式指定变量。
 * .env* 里不放任何密钥（EXPO_PUBLIC_* 会被打进包里）。
 */

export type AppEnv = 'development' | 'staging' | 'production';

// m1762 / m1400 的 config.apiUrl（生产环境）是 参考版 GraphQL 端点，只作取证记录；
// 2026-11-24 改名 Unii 时删掉了这个没人用的常量（不让参考版域名留在包里）

function pick<T extends string>(raw: string | undefined, allowed: readonly T[], fallback: T): T {
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/** RN 里有 __DEV__；node 单测里没有，当作开发环境 */
const IS_DEV_BUILD = typeof __DEV__ === 'undefined' ? true : __DEV__;

export const APP_ENV: AppEnv = pick(process.env.EXPO_PUBLIC_APP_ENV, ['development', 'staging', 'production'], IS_DEV_BUILD ? 'development' : 'production');
export const IS_PRODUCTION = APP_ENV === 'production';

const DEFAULT_API_TIMEOUT_MS = 15000;
/** 每个请求的超时（A-2）；配错（非正整数）用缺省 15 秒 */
export const API_TIMEOUT_MS: number = (() => {
  const n = Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_API_TIMEOUT_MS;
})();

function splitList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/** GraphQL 端点池（C-01）：第一个是主地址 */
export const API_URLS: readonly string[] = splitList(process.env.EXPO_PUBLIC_API_URL);

/** 主 GraphQL 端点。请求实际发到哪个看 data/endpoints currentApiUrl() */
export const API_URL: string = (() => {
  // 安全要求（本版的选择，不是参考版行为）：必须显式配置端点，没配就让启动直接失败，
  // 不能悄悄把请求（含登录密码）发到参考版生产地址。node 单测在 scripts/test/register.mjs 里给了占位地址。
  const first = API_URLS[0];
  if (first == null) throw new Error('必须配置 EXPO_PUBLIC_API_URL（不再默认参考版地址），改完重启 metro：npx expo start -c');
  return first;
})();

/** 媒体域名池（C-01）：第一个是服务端签名 URL 用的域名；没配为空（不换域名） */
export const MEDIA_ORIGINS: readonly string[] = splitList(process.env.EXPO_PUBLIC_MEDIA_ORIGINS);

/** 开发包模拟封锁的 origin（C-01 实测用）；生产包恒为空 */
export const ENDPOINT_BLOCK: readonly string[] = IS_PRODUCTION ? [] : splitList(process.env.EXPO_PUBLIC_ENDPOINT_BLOCK);
