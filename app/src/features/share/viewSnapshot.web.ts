/**
 * 截一个 View 成 Skia 图的 web 实现（原生版见 viewSnapshot.ts，用 Skia makeImageFromView）。
 * 本版自有，没有对应的参考版模块（画布分享是 2026-11-23 用户要求加的，参考版 m2717 的分享钮只分享链接）。
 *
 * Skia 的 makeImageFromView 在 web 上不截图：必须传回调自己实现，不传就直接失败（2026-12-12 以前网页版画布分享一点就报
 * 「暂时无法分享」就是这个）。浏览器也没有「把一块 DOM 渲染成位图」的接口，这里按 DOM 自己画到 2D 画布上：
 * - 按 DOM 顺序走一遍子树，记下每个节点此刻在屏幕上的位置（getBoundingClientRect，已含画布的平移 / 缩放）、
 *   不透明度（沿祖先连乘）、裁剪（overflow 不是 visible 的祖先，带圆角）：
 *   背景色画圆角矩形，<img> 按 object-fit 画进去，节点里直接的文字按它的字体颜色画一行；display none / 透明 / visibility hidden 不画
 * - 图片另起 crossOrigin=anonymous 重新加载再画：页面上 expo-image 的 <img> 没带 crossorigin，直接画会污染画布、导不出像素。
 *   媒体域名对 /media/* 回 Access-Control-Allow-Origin: *（server/src/http/webClient.ts）。某张加载失败就只留占位底色
 * - 先同步记下所有位置再等图片：等图期间画布被拖动也不影响截到的画面（截的是点分享那一刻）
 * - 像素密度按设备（最多 MAX_PIXEL_RATIO），同原生截图按物理像素
 * 只覆盖画布这类「色块 + 图片 + 少量文字」的视图；SVG、阴影、渐变不画。
 */
import { Skia, type SkImage } from '@shopify/react-native-skia';
import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';

const MAX_PIXEL_RATIO = 3;
const IMAGE_LOAD_TIMEOUT_MS = 8000;

type Box = { x: number; y: number; w: number; h: number };
type Clip = Box & { r: number };
type Op =
  | { kind: 'rect'; box: Box; r: number; color: string; opacity: number; clip: Clip | null }
  | { kind: 'image'; box: Box; r: number; src: string; fit: string; opacity: number; clip: Clip | null }
  | { kind: 'text'; x: number; y: number; text: string; font: string; color: string; opacity: number; clip: Clip | null };

const isTransparent = (color: string) => color === '' || color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color);

function intersect(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

function collect(root: HTMLElement): { ops: Op[]; width: number; height: number } {
  const origin = root.getBoundingClientRect();
  const frame: Box = { x: 0, y: 0, w: origin.width, h: origin.height };
  const ops: Op[] = [];

  const walk = (el: Element, parentOpacity: number, clip: Clip | null) => {
    const style = getComputedStyle(el);
    if (style.display === 'none') return;
    const opacity = parentOpacity * Number.parseFloat(style.opacity || '1');
    if (!(opacity > 0.01)) return;
    const rect = el.getBoundingClientRect();
    const box: Box = { x: rect.left - origin.left, y: rect.top - origin.top, w: rect.width, h: rect.height };
    // 画布整层有缩放：圆角、字号是缩放前的值，按实际宽 / 布局宽换算
    const layoutWidth = el instanceof HTMLElement ? el.offsetWidth : 0;
    const scale = layoutWidth > 0 ? rect.width / layoutWidth : 1;
    const r = (Number.parseFloat(style.borderTopLeftRadius) || 0) * scale;
    const visible = style.visibility !== 'hidden' && intersect(box, clip ?? frame) != null;
    if (visible) {
      if (!isTransparent(style.backgroundColor)) ops.push({ kind: 'rect', box, r, color: style.backgroundColor, opacity, clip });
      if (el instanceof HTMLImageElement) {
        const src = el.currentSrc || el.src;
        if (src) ops.push({ kind: 'image', box, r, src, fit: style.objectFit, opacity, clip });
      }
      for (const child of Array.from(el.childNodes)) {
        const text = child.nodeType === Node.TEXT_NODE ? child.textContent?.trim() : '';
        if (!text) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        const textRect = range.getBoundingClientRect();
        if (textRect.width <= 0) continue;
        const size = (Number.parseFloat(style.fontSize) || 14) * scale;
        ops.push({
          kind: 'text',
          x: textRect.left - origin.left,
          y: textRect.top - origin.top + textRect.height / 2,
          text,
          font: `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`,
          color: style.color,
          opacity,
          clip,
        });
      }
    }
    let childClip = clip;
    if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
      const clipped = intersect(box, clip ?? frame);
      if (clipped == null) return;
      childClip = { ...clipped, r };
    }
    for (const child of Array.from(el.children)) walk(child, opacity, childClip);
  };

  for (const child of Array.from(root.children)) walk(child, 1, null);
  return { ops, width: origin.width, height: origin.height };
}

/** 截图底色：最近一个有背景色的祖先（含自己），同页面上看到的底 */
function backdropColor(root: HTMLElement): string | null {
  for (let el: HTMLElement | null = root; el != null; el = el.parentElement) {
    const color = getComputedStyle(el).backgroundColor;
    if (!isTransparent(color)) return color;
  }
  return null;
}

function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), IMAGE_LOAD_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function boxPath(ctx: CanvasRenderingContext2D, box: Box, r: number) {
  ctx.beginPath();
  const radius = Math.min(r, box.w / 2, box.h / 2);
  if (radius > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(box.x, box.y, box.w, box.h, radius);
  else ctx.rect(box.x, box.y, box.w, box.h);
}

function drawImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, box: Box, fit: string) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (fit === 'fill') {
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    return;
  }
  // cover（缺省）裁掉多余的；contain 整张放进去
  const scale = fit === 'contain' ? Math.min(box.w / iw, box.h / ih) : Math.max(box.w / iw, box.h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, box.x + (box.w - dw) / 2, box.y + (box.h - dh) / 2, dw, dh);
}

function canvasToBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob == null) resolve(null);
      else
        blob.arrayBuffer().then(
          (buf) => resolve(new Uint8Array(buf)),
          () => resolve(null),
        );
    }, 'image/png');
  });
}

export async function snapshotView(ref: RefObject<ViewInstance | null>): Promise<SkImage | null> {
  const root = ref.current as unknown as HTMLElement | null;
  if (root == null || typeof root.getBoundingClientRect !== 'function') return null;
  const { ops, width, height } = collect(root);
  if (width <= 0 || height <= 0) return null;
  const background = backdropColor(root);

  const sources = [...new Set(ops.flatMap((op) => (op.kind === 'image' ? [op.src] : [])))];
  const loaded = new Map<string, HTMLImageElement | null>();
  await Promise.all(sources.map(async (src) => loaded.set(src, await loadCorsImage(src))));

  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  if (ctx == null) return null;
  ctx.scale(ratio, ratio);
  if (background != null) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  for (const op of ops) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, op.opacity);
    if (op.clip != null) {
      boxPath(ctx, op.clip, op.clip.r);
      ctx.clip();
    }
    if (op.kind === 'rect') {
      boxPath(ctx, op.box, op.r);
      ctx.fillStyle = op.color;
      ctx.fill();
    } else if (op.kind === 'image') {
      const img = loaded.get(op.src);
      if (img != null) {
        boxPath(ctx, op.box, op.r);
        ctx.clip();
        drawImage(ctx, img, op.box, op.fit);
      }
    } else {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textBaseline = 'middle';
      ctx.fillText(op.text, op.x, op.y);
    }
    ctx.restore();
  }

  const bytes = await canvasToBytes(canvas);
  if (bytes == null) return null;
  return Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
}
