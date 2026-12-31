/**
 * react-native-web 的 Dimensions 替身（metro.config.js 在 web 构建里把 RNW 内部的 exports/Dimensions 换成本文件，
 * Dimensions.get / useWindowDimensions / ScrollView 都经过它）。
 *
 * web 版在大屏上把整个 App 放在居中的手机宽度栏里（public/index.html 的 #root 限宽）。页面按「窗口宽度」排版的地方很多
 * （瀑布流列宽、横滑页宽、轮播、画布……），所以这里让 window.width = min(视口宽, WEB_COLUMN_MAX_WIDTH)，
 * 和 #root 的实际宽度一致；手机浏览器视口本来就窄，不受影响。screen 照实报浏览器屏幕尺寸。
 * window 的高宽都量 #root（见 measureRoot）；resize 时通知 change 监听照 RNW 原实现。
 */
import { WEB_COLUMN_MAX_WIDTH } from './layout';

type DisplayMetrics = { fontScale: number; height: number; scale: number; width: number };
type DimensionsValue = { window: DisplayMetrics; screen: DisplayMetrics };
type Handler = (dims: DimensionsValue) => void;

const canUseDOM = typeof window !== 'undefined' && typeof document !== 'undefined';

const dimensions: DimensionsValue = {
  window: { fontScale: 1, height: 0, scale: 1, width: 0 },
  screen: { fontScale: 1, height: 0, scale: 1, width: 0 },
};
const listeners: Record<string, Handler[]> = {};
let shouldInit = canUseDOM;

/**
 * 窗口尺寸直接量 App 的外框 #root（public/index.html），不取 visualViewport / innerHeight（2026-12-11 起）：
 * App 实际排在 #root 里，弹层、面板按窗口高度定位，两者必须同一个来源。iOS 主屏幕模式 + 透明状态栏时，
 * 浏览器报的视口高度比屏幕短一个状态栏高（WebKit bug 301108），外框改用 100lvh 铺满后，
 * 如果这里还读视口高度，首页频道面板等弹层就会错位。键盘弹出不改变 #root 高度，窗口高度也就不随键盘变，
 * 同原生 iOS 的 Dimensions。量不到 #root（还没挂上）时退回视口尺寸。
 */
function measureRoot(): { width: number; height: number } | null {
  const root = document.getElementById('root');
  if (!root) return null;
  const rect = root.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { width: Math.round(rect.width), height: Math.round(rect.height) };
}

function update() {
  if (!canUseDOM) return;
  let height: number;
  let width: number;
  const vv = window.visualViewport;
  const root = measureRoot();
  if (root) {
    height = root.height;
    width = root.width;
  } else if (vv) {
    height = Math.round(vv.height * vv.scale);
    width = Math.round(vv.width * vv.scale);
  } else {
    height = document.documentElement.clientHeight;
    width = document.documentElement.clientWidth;
  }
  const scale = window.devicePixelRatio || 1;
  dimensions.window = { fontScale: 1, height, scale, width: Math.min(width, WEB_COLUMN_MAX_WIDTH) };
  dimensions.screen = { fontScale: 1, height: window.screen.height, scale, width: window.screen.width };
}

function handleResize() {
  update();
  listeners.change?.forEach((handler) => handler(dimensions));
}

export default class Dimensions {
  static get(dimension: keyof DimensionsValue): DisplayMetrics {
    if (shouldInit) {
      shouldInit = false;
      update();
    }
    const value = dimensions[dimension];
    if (!value) throw new Error(`No dimension set for key ${String(dimension)}`);
    return value;
  }

  static set(initial?: Partial<DimensionsValue>) {
    if (!initial) return;
    if (canUseDOM) throw new Error('Dimensions cannot be set in the browser');
    if (initial.screen) dimensions.screen = initial.screen;
    if (initial.window) dimensions.window = initial.window;
  }

  static addEventListener(type: string, handler: Handler) {
    (listeners[type] ??= []).push(handler);
    return { remove: () => Dimensions.removeEventListener(type, handler) };
  }

  static removeEventListener(type: string, handler: Handler) {
    if (listeners[type]) listeners[type] = listeners[type].filter((h) => h !== handler);
  }
}

if (canUseDOM) {
  if (window.visualViewport) window.visualViewport.addEventListener('resize', handleResize, false);
  else window.addEventListener('resize', handleResize, false);
  // 外框尺寸变了（转屏、外框样式切换）就通知；visualViewport 的 resize（键盘、缩放）照旧触发，但量的是 #root，尺寸没变不通知
  const root = document.getElementById('root');
  if (root && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const before = dimensions.window;
      update();
      if (before.width !== dimensions.window.width || before.height !== dimensions.window.height) {
        listeners.change?.forEach((handler) => handler(dimensions));
      }
    }).observe(root);
  }
}
