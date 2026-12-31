/** 格子里的视频地址用来起播时，签名至少还要能用这么久（播放列表和密钥在起播时取，之后分片是公开地址） */
const MIN_TTL_SECONDS = 10 * 60;

/**
 * 来源页格子带的视频地址能不能直接拿来播，省掉等详情的那个往返。地址是签名的（exp，秒，至少在签出后 12 小时），
 * 列表数据放久了可能过期：离过期太近的返回 null，等详情给新的。不带 exp 的照用
 */
export function usableSeedVideoUri(value: unknown, nowMs: number): string | null {
  if (typeof value !== 'string' || value === '') return null;
  const exp = /[?&]exp=(\d+)/.exec(value)?.[1];
  if (exp != null && Number(exp) - nowMs / 1000 < MIN_TTL_SECONDS) return null;
  return value;
}
