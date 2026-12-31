/**
 * 网页版：用 Skia 的功能（画布页、分享面板）只从这一个文件按需加载，Skia 就只进这一块。
 * 分成两个 import() 时，打包器把两边共用的 Skia（约 430 KB）提到公共块，而公共块是首屏就下的。
 * 先 ensureCanvasKit() 再 import() 这里（platform/web/skiaLoader.ts）。原生不用它。
 */
export { InfiniteCanvasScreen } from '../features/canvas/InfiniteCanvasScreen';
export { ShareClusterSheet } from '../features/cluster/ShareClusterSheet';
