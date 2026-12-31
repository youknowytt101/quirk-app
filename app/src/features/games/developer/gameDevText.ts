/**
 * 开发者后台共用的小工具：类型列表（同服务端 modules/games/catalog.ts GAME_GENRES / TOOL_GENRES）、字节数显示、错误 detail → 文案。
 */
import i18n from '@quirk/i18n';
import { toAppError } from '@quirk/data/appError';

import type { GameCategory } from '@quirk/data/queries/gamesQueries';

export const GAME_GENRES = ['puzzle', 'io', 'shooter', 'word', 'party', 'board', 'sandbox', 'arcade', 'geo'] as const;
/** 工具的类型（同服务端 catalog.ts TOOL_GENRES，文案 games.toolGenres.<键>） */
export const TOOL_GENRES = ['productivity', 'calculator', 'converter', 'writing', 'image', 'education', 'developer', 'other'] as const;

export const genresOf = (category: GameCategory): readonly string[] => (category === 'tool' ? TOOL_GENRES : GAME_GENRES);
/** 类型键 → 文案（游戏 games.genres.<键>，工具 games.toolGenres.<键>） */
export const genreText = (category: GameCategory, genre: string) =>
  i18n.t(category === 'tool' ? `games.toolGenres.${genre}` : `games.genres.${genre}`, { defaultValue: genre });

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

/** 服务端拒绝的原因（extensions.detail，如 GAME_URL_NOT_PACKAGE）→ 文案；没登记的给通用提示 */
export function gameErrorText(e: unknown): string {
  const err = toAppError(e);
  const key = err.detail ?? (err.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : null);
  if (key) {
    const text = i18n.t(`games.developer.errors.${key}`, { defaultValue: '' });
    if (text) return text;
  }
  if (err.field === 'slug') return i18n.t('games.developer.errors.GAME_SLUG_INVALID');
  return i18n.t('errors.pleaseTryAgain');
}
