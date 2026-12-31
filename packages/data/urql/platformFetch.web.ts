/**
 * 浏览器的底层 fetch：直接用全局 fetch（nitro-fetch 的 web 入口本来也是转给它）。接口同 platformFetch.ts。
 */
export const fetch: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init);
