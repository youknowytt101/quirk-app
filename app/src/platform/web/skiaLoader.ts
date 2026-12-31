/**
 * 网页版：Skia 的 CanvasKit（canvaskit.wasm）按需加载（2026-12-12 起；以前在第一次渲染之前就加载，见 platform/startApp.web.tsx 的旧说明）。
 *
 * 为什么按需：CanvasKit 是 7 MB 的 wasm，编译后的代码加上它的堆（只会变大、不会缩回去）一直占着内存；
 * iPhone 网页版用久了内存超限会被系统杀掉重新载入。网页版只有画布页和分享卡片（主页 / 合集 / 画布的分享面板）用 Skia，
 * 只逛首页、看图的人根本用不到。
 *
 * 用法：要用 Skia 的模块一律经 ensureCanvasKit() 之后再 import()（画布页的代码块见 navigation/lazyScreens.web.tsx，
 * 分享面板见 features/cluster/DeferredShareClusterSheet.web.tsx）。原因：Skia.web.ts 在模块求值时就用 global.CanvasKit
 * 建 Skia 对象并一直沿用，CanvasKit 没加载好之前求值，Skia.Typeface / Skia.Image 等工厂里的 CanvasKit 永远是 undefined
 *（控制台 Cannot read properties of undefined (reading 'Typeface' / 'MakeImageFromEncoded')）。
 * 所以 App 的静态依赖里不能有任何模块引 @shopify/react-native-skia（Metro 的模块第一次被 require 时才求值，只是打进公共块不要紧）。
 *
 * 加载失败（断网）时下次调用重试；失败的那次照样放行，Skia 功能用不了，错误打到控制台。
 * 更正（2026-12-12 审查）：「失败照样放行」会让调用方接着 import() 用 Skia 的模块，Skia.web 在 CanvasKit 为 undefined 时求值、
 * 被模块缓存记住，之后 CanvasKit 再加载成功也一直坏到刷新。所以失败时 reject，调用方不求值 Skia 模块（分享面板关掉提示失败，下次打开重试）。
 *
 * wasm 由 Metro 当静态资源发出（metro.config.js assetExts 加了 wasm）。
 */
import { Asset } from 'expo-asset';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const CANVASKIT_WASM = require('canvaskit-wasm/bin/full/canvaskit.wasm') as number;

/**
 * 不用 Skia 的 LoadSkiaWeb：它把第一次 CanvasKitInit 的 promise 存在模块变量里，失败了也永远复用，断网一次之后再也加载不上（2026-12-12 审查）。
 * 这里直接调 CanvasKitInit（同一个 full 版本，每次调用新建一个 wasm 模块），成功后挂到 global.CanvasKit（和 LoadSkiaWeb 做的一样，Skia.web 从这里取）
 */
type CanvasKitInit = (opts: { locateFile: (file: string) => string }) => Promise<unknown>;
async function initCanvasKit(): Promise<unknown> {
  const loaded = (await import('canvaskit-wasm/bin/full/canvaskit')) as unknown as CanvasKitInit | { default: CanvasKitInit };
  const init = typeof loaded === 'function' ? loaded : loaded.default;
  return init({ locateFile: () => Asset.fromModule(CANVASKIT_WASM).uri });
}

/**
 * CanvasKit 模块对象上的 wasm 堆视图（HEAPU8 / HEAP32 / HEAPF32 …，每个都铺满整块 wasm 内存，几十到几百 MB）改成不可枚举。
 * 每个 SkImage / SkFont 都挂着 CanvasKit 对象；React 19.2 开发版的性能轨道会把组件「变了的 props」逐层展开记下来（最多 3 层），
 * SkImage 当顶层 prop 时第 3 层就是这些堆视图，for...in 逐个下标展开、几亿条，渲染进程直接被撑爆
 * （2026-12-12：画布分享面板一打开开发页就崩，合集分享面板的头像同理）。生产包没有这段展开，但改成不可枚举对谁都无害：
 * CanvasKit 自己按属性名读写（内存增长时重新赋值，属性特性保持不可枚举）
 */
function hideCanvasKitHeaps() {
  const canvasKit = (globalThis as unknown as { CanvasKit?: Record<string, unknown> }).CanvasKit;
  if (canvasKit == null) return;
  for (const key of Object.keys(canvasKit)) {
    const value = canvasKit[key];
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer || (typeof WebAssembly !== 'undefined' && value instanceof WebAssembly.Memory)) {
      Object.defineProperty(canvasKit, key, { enumerable: false });
    }
  }
}

let loading: Promise<void> | null = null;

/** 加载 CanvasKit（只加载一次）；resolve 之后才能 import() 用 Skia 的模块。失败时 reject（下次调用重新加载） */
export function ensureCanvasKit(): Promise<void> {
  if ((globalThis as { CanvasKit?: unknown }).CanvasKit != null) return Promise.resolve();
  loading ??= initCanvasKit()
    .then((canvasKit) => {
      if (canvasKit == null) throw new Error('CanvasKitInit 返回空');
      (globalThis as { CanvasKit?: unknown }).CanvasKit = canvasKit;
      hideCanvasKitHeaps();
    })
    .catch((error: unknown) => {
      loading = null;
      console.error('CanvasKit 加载失败，Skia 功能不可用', error);
      throw error;
    });
  return loading;
}
