/**
 * 分享面板（ShareClusterSheet）的入口。App 端就是它本身；网页版第一次打开时才加载 CanvasKit 和面板代码（DeferredShareClusterSheet.web.tsx）。
 * 主页、合集页引这个，别直接引 ShareClusterSheet（网页版那两个页面会被空闲预取并求值，直接引会在 CanvasKit 加载前求值 Skia）。
 */
export { ShareClusterSheet as DeferredShareClusterSheet } from './ShareClusterSheet';
