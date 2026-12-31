/**
 * 【本版新增，2026-12-21】匀速出字的钩子（规则见 reveal.ts）。
 * 只对「看着它出来」的回答生效：挂载时就已经答完的（历史对话）、系统开了「减少动画」的直接给全文；停止 / 失败时马上给全文。
 */
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { FADE_CHARS, revealDone, revealedText, stepReveal, type Reveal } from './reveal';

/** 多久放一次字 */
const TICK_MS = 33;

/**
 * live = 还在收；snap = 不用再慢慢放（停止 / 失败）。
 * settled：最后面已经变实了几个字（0 ~ FADE_CHARS，等于 FADE_CHARS 就是不用淡入）；typing = 还没放完
 */
export function useRevealedText(full: string, live: boolean, snap: boolean): { text: string; settled: number; typing: boolean } {
  const reduced = useReducedMotion();
  const [animated] = useState(live && !reduced);
  const [reveal, setReveal] = useState<Reveal>(() => ({ head: full.length, speed: 0 }));
  const input = useRef({ total: full.length, live });
  useEffect(() => {
    input.current = { total: full.length, live };
  }, [full.length, live]);

  const running = animated && !snap && !revealDone(reveal, full.length);
  useEffect(() => {
    if (!running) return;
    let at = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = now - at;
      at = now;
      const { total, live: receiving } = input.current;
      setReveal((r) => stepReveal(r, total, dt, receiving));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  if (!running) return { text: full, settled: FADE_CHARS, typing: false };
  return { text: revealedText(full, reveal.head), settled: Math.max(0, Math.floor(reveal.head - full.length)), typing: true };
}
