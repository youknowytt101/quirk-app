/**
 * 网页版：不设根视图底色。页面外框（居中 480 栏以外的区域）的底色由 public/index.html 和 platform/web/layout.ts 自己管，
 * 这里改了会把栏外也染成主题色。原生版说明见 rootBackground.ts。
 */
export function useRootViewBackground() {}
