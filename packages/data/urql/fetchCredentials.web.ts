/**
 * web 版 API 请求的 credentials：API 和页面不同源，要带上 / 接收刷新令牌的 httpOnly cookie
 * （server/src/http/webClient.ts），跨域请求得显式 include。
 */
export const API_CREDENTIALS: RequestInit | null = { credentials: 'include' };
