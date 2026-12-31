/**
 * m1325 ThemeLottieView 的网页版（原生版见 ThemeLottieView.tsx，接口一致）：Lottie 动画按主题着色。
 *
 * 用 lottie-web 的轻量版（只有 SVG 渲染，168 KB）。2026-12-24 前是 dotlottie：JS 500 KB 加 1.9 MB 的 wasm，全在首屏之前下，
 * 只为画启动图和下拉刷新两个小动画；它画在 canvas 上，祖先带缩放时还会糊。
 * - 本 App 的 Lottie（启动遮罩 m2054、下拉刷新 m2463）填充都是黑色，原生靠 colorFilters 换成 theme.colors.textPrimary。
 *   lottie-web 没有 colorFilters，这里在动画数据里直接改色：keypath '**.<名字>' = 任意层级名为 <名字> 的填充（ty 'fl'），本 App 只用这种写法
 * 支持的属性：source（动画 JSON）、autoPlay、loop、speed、progress、colorFilters、style、testID、
 * onAnimationLoaded / onAnimationFinish / onAnimationFailure；ref 上 play / pause / resume / reset。
 */
import type LottieView from 'lottie-react-native';
import type { LottieViewProps } from 'lottie-react-native';
import lottie, { type AnimationItem } from 'lottie-web/build/player/lottie_light';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

export type ThemeLottieViewProps = LottieViewProps & { ref?: Ref<LottieView> };

type ColorFilter = { keypath: string; color: string };
type Rgba = [number, number, number, number];

/** '#rgb' / '#rrggbb' / '#rrggbbaa' / 'rgb(…)' / 'rgba(…)' → Lottie 的 0~1 颜色；认不出返回 null */
function parseColor(color: string): Rgba | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim());
  if (hex) {
    let h = hex[1]!;
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
    return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(color.trim());
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255, rgb[4] != null ? Number(rgb[4]) : 1];
  return null;
}

/** 按 colorFilters 改色后的动画数据（复制一份，不改原对象） */
function recolor(source: object, filters: readonly ColorFilter[]): object {
  const byName = new Map<string, Rgba>();
  for (const f of filters) {
    const name = /^\*\*\.(.+)$/.exec(f.keypath)?.[1];
    const rgba = parseColor(f.color);
    if (name != null && rgba != null) byName.set(name, rgba);
    else if (__DEV__) console.warn(`ThemeLottieView(web)：不支持的 colorFilter ${f.keypath} / ${f.color}`);
  }
  const data = JSON.parse(JSON.stringify(source)) as unknown;
  if (byName.size === 0) return data as object;
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node == null || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    if (obj.ty === 'fl' && typeof obj.nm === 'string') {
      const rgba = byName.get(obj.nm);
      if (rgba) obj.c = { a: 0, k: rgba };
    }
    Object.values(obj).forEach(walk);
  };
  walk(data);
  return data as object;
}

export function ThemeLottieView({
  ref,
  source,
  colorFilters,
  autoPlay,
  loop,
  speed,
  progress,
  style,
  testID,
  onAnimationLoaded,
  onAnimationFinish,
  onAnimationFailure,
}: ThemeLottieViewProps) {
  const { theme } = useUnistyles();
  const filters = useMemo<ColorFilter[]>(
    () => (colorFilters as ColorFilter[] | undefined) ?? [{ keypath: '**.Fill 1', color: theme.colors.textPrimary }],
    [colorFilters, theme.colors.textPrimary],
  );
  // 动画数据换了对象会重新加载，只在来源 / 颜色变了时重算
  const filtersKey = JSON.stringify(filters);
  const data = useMemo(
    () => (source != null && typeof source === 'object' && !('uri' in source) ? recolor(source, filters) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters 按内容比较（filtersKey）
    [source, filtersKey],
  );

  const container = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<AnimationItem | null>(null);
  const callbacks = useRef({ onAnimationLoaded, onAnimationFinish, onAnimationFailure });
  callbacks.current = { onAnimationLoaded, onAnimationFinish, onAnimationFailure };

  useEffect(() => {
    if (data == null || container.current == null) return undefined;
    let item: AnimationItem;
    try {
      // 播放器会往动画数据里写东西，给它一份自己的
      item = lottie.loadAnimation({
        container: container.current,
        renderer: 'svg',
        autoplay: false,
        loop: false,
        animationData: JSON.parse(JSON.stringify(data)) as object,
      });
    } catch (error) {
      callbacks.current.onAnimationFailure?.(error instanceof Error ? error.message : 'load error');
      return undefined;
    }
    item.addEventListener('DOMLoaded', () => {
      setPlayer(item);
      callbacks.current.onAnimationLoaded?.();
    });
    item.addEventListener('data_failed', () => callbacks.current.onAnimationFailure?.('load error'));
    item.addEventListener('complete', () => callbacks.current.onAnimationFinish?.(false));
    return () => {
      setPlayer(null);
      item.destroy();
    };
  }, [data]);

  useEffect(() => {
    if (player == null) return;
    player.loop = loop === true;
    player.setSpeed(speed ?? 1);
  }, [player, loop, speed]);

  /** 整段动画（播 play() / autoPlay 时用；分段播放后要换回来） */
  const playWhole = (p: AnimationItem) => {
    p.resetSegments(true);
    p.goToAndPlay(0, true);
  };

  // progress：钉在这一帧（原生同语义）；autoPlay 由 false 变 true 时从头整段播放（启动遮罩的 fallback 段）
  useEffect(() => {
    if (player == null) return;
    if (progress != null) player.goToAndStop(Math.max(0, Math.min(1, progress)) * (player.totalFrames - 1), true);
    else if (autoPlay) playWhole(player);
  }, [player, progress, autoPlay]);

  useImperativeHandle(
    ref,
    () =>
      ({
        play: (from?: number, to?: number) => {
          if (player == null) return;
          if (from != null && to != null && from !== to) player.playSegments([from, to], true);
          else if (from != null) player.goToAndPlay(from, true);
          else playWhole(player);
        },
        pause: () => player?.pause(),
        resume: () => player?.play(),
        reset: () => player?.goToAndStop(0, true),
      }) as unknown as LottieView,
    [player],
  );

  if (data == null) return null;
  return (
    <View style={style} testID={testID} pointerEvents="none">
      <div ref={container} style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
