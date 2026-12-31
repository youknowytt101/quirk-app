/**
 * 网页版：页面被系统杀掉后重新载入时，报一条记录到 Sentry（2026-12-12 用户报 iPhone 网页版前台用久了仍会被强制刷新）。
 *
 * iOS 内存紧张时会直接杀掉网页进程，Safari 随后自动重新载入页面。网页拿不到被杀的通知，也看不到自己占了多少内存
 * （Safari 没有 performance.memory），所以这里换个办法：
 * - 页面活着时每 BEAT_MS 把一份快照写进 sessionStorage：当前地址、挂着的图片 / 视频 / 画布 / DOM 节点数、图片解码大约占多少。
 *   sessionStorage 不在网页进程里，进程被杀也还在（刷新后回到原页面靠的也是它，见 navigation/webNavigationState.web.ts）。
 * - 正常离开（刷新、关标签、跳到别的站）都会触发 pagehide，这时标上「正常退出」；进程被杀不会有 pagehide。
 * - 启动时读到上一份记录没标「正常退出」，就是上一个页面被杀了：把它最后一分钟的快照、去过的页面、活了多久报上去。
 *   被杀时页面在前台（visibilityState visible）记 foreground，在后台记 background（iOS 回收后台页面，网页拦不住）。
 *
 * 不是被杀却会误报的情况：用 window.open 开的新标签（浏览器会把 sessionStorage 抄一份过去）——有 opener 时不报；
 * Safari「复制标签页」同样会抄，量很少，报上去的 navigationType 能看出来。
 * Sentry 只在发布包、配了 DSN 时启用（observability/sentry.ts），开发时只在控制台打一行。
 */
import { captureWarning } from './sentry';

const STORAGE_KEY = 'quirk:page-life';
/** 快照间隔：被杀前最后一份快照最多晚这么久 */
const BEAT_MS = 5_000;
/** 留最近几份快照（约一分钟，看被杀前在涨什么） */
const KEEP_BEATS = 12;
/** 留最近去过的几个页面 */
const KEEP_PATHS = 15;

type Beat = {
  /** 页面载入后第几秒 */
  t: number;
  path: string;
  images: number;
  /** 原图级别（宽 > 600）的图片张数 */
  largeImages: number;
  /** 挂着的图片按原始像素算的解码大小（MB，每像素 4 字节；只算已经加载好的） */
  imageMB: number;
  videos: number;
  playingVideos: number;
  canvases: number;
  canvasMB: number;
  domNodes: number;
  /** 只有 Chromium 有 */
  jsHeapMB?: number;
};

type PageLife = {
  v: 1;
  startedAt: number;
  navigationType: string;
  cleanExit: boolean;
  visible: boolean;
  lastBeatAt: number;
  /** 连续被杀了几次（上一页也是被杀后重新载入的） */
  killsInRow: number;
  beats: Beat[];
  paths: string[];
  peak: { imageMB: number; domNodes: number; largeImages: number; videos: number };
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** 地址里的 id 换成 :id（归类用，也不把别人的 id 报上去） */
function normalizedPath(): string {
  return window.location.pathname.replace(UUID, ':id');
}

function read(): PageLife | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as PageLife;
    return record?.v === 1 ? record : null;
  } catch {
    return null;
  }
}

function write(record: PageLife) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // 无痕模式 / 存满了：这一页就不记了
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function takeBeat(startedAt: number): Beat {
  let images = 0;
  let largeImages = 0;
  let imagePixels = 0;
  for (const image of Array.from(document.images)) {
    images += 1;
    if (!image.complete || image.naturalWidth === 0) continue;
    imagePixels += image.naturalWidth * image.naturalHeight;
    if (image.naturalWidth > 600) largeImages += 1;
  }
  let videos = 0;
  let playingVideos = 0;
  for (const video of Array.from(document.getElementsByTagName('video'))) {
    videos += 1;
    if (!video.paused) playingVideos += 1;
  }
  let canvases = 0;
  let canvasPixels = 0;
  for (const canvas of Array.from(document.getElementsByTagName('canvas'))) {
    canvases += 1;
    canvasPixels += canvas.width * canvas.height;
  }
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return {
    t: Math.round((Date.now() - startedAt) / 1000),
    path: normalizedPath(),
    images,
    largeImages,
    imageMB: round((imagePixels * 4) / 1e6),
    videos,
    playingVideos,
    canvases,
    canvasMB: round((canvasPixels * 4) / 1e6),
    domNodes: document.getElementsByTagName('*').length,
    ...(memory ? { jsHeapMB: round(memory.usedJSHeapSize / 1e6) } : null),
  };
}

function navigationType(): string {
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  return entry?.type ?? 'unknown';
}

function report(previous: PageLife, now: number) {
  const kind = previous.visible ? 'foreground' : 'background';
  const last = previous.beats[previous.beats.length - 1];
  const details = {
    tags: { kind, path: last?.path ?? 'unknown', killsInRow: String(previous.killsInRow + 1) },
    extra: {
      aliveSeconds: Math.round((previous.lastBeatAt - previous.startedAt) / 1000),
      /** 最后一份快照到重新载入隔了多久（前台被杀通常在 BEAT_MS 以内） */
      secondsSinceLastBeat: Math.round((now - previous.lastBeatAt) / 1000),
      navigationType: navigationType(),
      previousNavigationType: previous.navigationType,
      peak: previous.peak,
      beats: previous.beats,
      paths: previous.paths,
      viewport: `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`,
      standalone: window.matchMedia('(display-mode: standalone)').matches,
    },
  };
  if (__DEV__) console.info('[pageKillReport] 上一个页面被系统杀掉后重新载入', details);
  captureWarning(kind === 'foreground' ? '网页版页面在前台被系统杀掉后重新载入' : '网页版页面在后台被系统杀掉后重新载入', details);
}

function start() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const now = Date.now();
  const previous = read();
  const killed = previous != null && !previous.cleanExit && window.opener == null;
  if (killed) report(previous, now);

  const record: PageLife = {
    v: 1,
    startedAt: now,
    navigationType: navigationType(),
    cleanExit: false,
    visible: document.visibilityState === 'visible',
    lastBeatAt: now,
    killsInRow: killed ? previous.killsInRow + 1 : 0,
    beats: [],
    paths: [],
    peak: { imageMB: 0, domNodes: 0, largeImages: 0, videos: 0 },
  };

  const beat = () => {
    const snapshot = takeBeat(record.startedAt);
    record.lastBeatAt = Date.now();
    record.visible = document.visibilityState === 'visible';
    record.beats = [...record.beats, snapshot].slice(-KEEP_BEATS);
    if (record.paths[record.paths.length - 1] !== snapshot.path) record.paths = [...record.paths, snapshot.path].slice(-KEEP_PATHS);
    record.peak = {
      imageMB: Math.max(record.peak.imageMB, snapshot.imageMB),
      domNodes: Math.max(record.peak.domNodes, snapshot.domNodes),
      largeImages: Math.max(record.peak.largeImages, snapshot.largeImages),
      videos: Math.max(record.peak.videos, snapshot.videos),
    };
    write(record);
  };

  beat();
  setInterval(() => {
    // 后台时浏览器本来就会停掉或放慢定时器；这里再跳过，不在后台做无用功
    if (document.visibilityState === 'visible') beat();
  }, BEAT_MS);

  document.addEventListener('visibilitychange', () => {
    record.visible = document.visibilityState === 'visible';
    // 切到后台时记一份最新快照（之后可能再也没机会）
    beat();
  });
  window.addEventListener('pagehide', () => {
    record.cleanExit = true;
    write(record);
  });
  // 从往返缓存（bfcache）恢复：页面还是原来那个，没被杀，取消「正常退出」接着记
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    record.cleanExit = false;
    beat();
  });
}

start();
