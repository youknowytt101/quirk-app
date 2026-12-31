/**
 * 画布格子调度（2026-12-24，本版自有）：挂哪些、先挂哪些、哪些先加载图、哪些可以卸。纯函数，单测直接跑。
 *
 * 原来的做法是「镜头所在桶四周固定外扩」，四个方向一样多，格子一进范围就下图。改成按镜头运动来排：
 * - 落点预测：松手时惯性的终点就已知（canvasMotion planFling），终点那一屏提前挂上、优先下图，停下时图已经在了
 * - 沿途铺底：到落点的路上几屏先挂好色块，滑得再快也不露白
 * - 快速移动时只下「终点那一屏」和已经下过的图，路过的格子只画平均色，不为一闪而过的东西占带宽和解码
 * - 进出范围有回差（进：near；出：keep），来回拖动不反复拆建
 * - 屏幕上的格子立即全挂；屏外新格子每帧最多 MOUNT_BATCH 个，按优先级分几帧挂完，单次提交短、拖动不掉帧
 * - 总数有上限，超了先丢离屏幕最远的
 */
import { CULLING_BUCKET_SIZE, MIN_SCALE, isInstanceInRect, type CanvasInstance } from './canvasLayout';

/** 四周进场外扩（视口比例，另加半个桶：镜头在桶里的偏移） */
export const NEAR_MARGIN = 0.15;
/** 运动方向最多多铺多少（视口比例） */
export const LEAD_MAX = 0.6;
/** 出场回差（视口比例） */
export const KEEP_MARGIN = 0.25;
/** 落点那一屏的外扩 */
export const DEST_MARGIN = 0.1;
/** 沿途最多铺几屏（更远的滑到跟前再挂），每隔多少屏取一个点 */
export const PATH_MAX_VIEWS = 3;
export const PATH_STEP_VIEWS = 0.75;
/** 屏幕上 + 落点那一屏 + 进场范围大约 200 个，沿途的排在它们后面（快滑时只画色块，便宜） */
export const MAX_TILES = 320;
export const MOUNT_BATCH = 16;

export type CameraSample = {
  x: number;
  y: number;
  scale: number;
  /** 预计停下的位置（没在动就等于当前位置） */
  restX: number;
  restY: number;
  /** 快到格子一闪而过 */
  fast: boolean;
};

export type TileState = {
  elementId: string;
  /** 这一格现在就下图 / 解码（一旦开始就不撤） */
  load: boolean;
  /** 屏幕上或落点那一屏 */
  high: boolean;
};

type Rect = { left: number; top: number; right: number; bottom: number };

const rectAt = (x: number, y: number, w: number, h: number): Rect => ({ left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 });
const inflate = (r: Rect, dx: number, dy: number): Rect => ({ left: r.left - dx, right: r.right + dx, top: r.top - dy, bottom: r.bottom + dy });
const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

export function getPlanRects(sample: CameraSample, width: number, height: number) {
  // 采样只在换档时来，缩放按可能的最小值算
  const s = Math.max(sample.scale - 0.125, MIN_SCALE);
  const w = width / s;
  const h = height / s;
  const view = rectAt(sample.x, sample.y, w, h);
  const leadX = clamp(sample.restX - sample.x, w * LEAD_MAX);
  const leadY = clamp(sample.restY - sample.y, h * LEAD_MAX);
  const near = inflate(view, w * NEAR_MARGIN + CULLING_BUCKET_SIZE / 2, h * NEAR_MARGIN + CULLING_BUCKET_SIZE / 2);
  if (leadX < 0) near.left += leadX;
  else near.right += leadX;
  if (leadY < 0) near.top += leadY;
  else near.bottom += leadY;
  const keep = inflate(near, w * KEEP_MARGIN, h * KEEP_MARGIN);
  const dest = inflate(rectAt(sample.restX, sample.restY, w, h), w * DEST_MARGIN, h * DEST_MARGIN);
  // 沿途的取样矩形（不含起点和落点，它们各有自己的）
  const dx = sample.restX - sample.x;
  const dy = sample.restY - sample.y;
  const views = Math.max(Math.abs(dx) / w, Math.abs(dy) / h);
  const reach = views > PATH_MAX_VIEWS ? PATH_MAX_VIEWS / views : 1;
  const steps = Math.ceil((views * reach) / PATH_STEP_VIEWS);
  const path: Rect[] = [];
  for (let i = 1; i < steps; i++) {
    const t = (reach * i) / steps;
    path.push(inflate(rectAt(sample.x + dx * t, sample.y + dy * t, w, h), w * DEST_MARGIN, h * DEST_MARGIN));
  }
  return { view, near, keep, dest, path, diagonal: Math.hypot(w, h) };
}

export function planCanvasTiles({
  sample,
  width,
  height,
  query,
  previous,
  isImageLoaded,
}: {
  sample: CameraSample;
  width: number;
  height: number;
  query: (rect: Rect) => CanvasInstance[];
  /** 上一次挂着的格子 */
  previous: ReadonlyMap<string, TileState>;
  isImageLoaded: (elementId: string) => boolean;
}) {
  const { view, near, keep, dest, path, diagonal } = getPlanRects(sample, width, height);
  const found = new Map<string, CanvasInstance>();
  for (const rect of [keep, dest, ...path]) for (const it of query(rect)) found.set(it.instanceKey, it);

  // 名次：屏幕上 0；落点 1~2；进场范围 2~3；沿途 3~4；回差带 4~5（只留已经挂着的）
  const ranked: { it: CanvasInstance; rank: number; inDest: boolean }[] = [];
  for (const it of found.values()) {
    const inDest = isInstanceInRect(it, dest);
    const cx = it.worldX + it.width / 2;
    const cy = it.worldY + it.height / 2;
    const distance = (x: number, y: number) => Math.min(0.999, Math.hypot(cx - x, cy - y) / diagonal);
    let rank: number;
    if (isInstanceInRect(it, view)) rank = 0;
    else if (inDest) rank = 1 + distance(sample.restX, sample.restY);
    else if (isInstanceInRect(it, near)) rank = 2 + distance(sample.x, sample.y);
    else if (path.some((rect) => isInstanceInRect(it, rect))) rank = 3 + distance(sample.x, sample.y);
    else if (previous.has(it.instanceKey)) rank = 4 + distance(sample.x, sample.y);
    else continue;
    ranked.push({ it, rank, inDest });
  }
  ranked.sort((a, b) => a.rank - b.rank);

  const instances: CanvasInstance[] = [];
  const states = new Map<string, TileState>();
  // 快滑时屏外的格子多半只画色块，一帧多挂些才赶得上镜头
  const batch = sample.fast ? MOUNT_BATCH * 3 : MOUNT_BATCH;
  let mounting = 0;
  let pending = false;
  for (const { it, rank, inDest } of ranked) {
    if (rank > 0 && instances.length >= MAX_TILES) break;
    const before = previous.get(it.instanceKey);
    if (before == null && rank > 0) {
      if (mounting >= batch) {
        pending = true;
        continue;
      }
      mounting++;
    }
    const elementId = it.element.id;
    const load = (before?.load === true && before.elementId === elementId) || !sample.fast || inDest || isImageLoaded(elementId);
    instances.push(it);
    states.set(it.instanceKey, { elementId, load, high: rank === 0 || inDest });
  }
  return { instances, states, pending };
}
