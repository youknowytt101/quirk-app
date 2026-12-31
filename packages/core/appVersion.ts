/**
 * 对应m1361：版本号比较（MinimalAppVersion 强制更新用）。
 * isAppOutdated(installed, minimal)：两边先去掉 `-` / `+` 后面的部分，按 `.` 拆成 3 段（不足补 0、parseInt 失败当 0），
 * 逐段比较，装的比最低版本小就是过期。minimal 为空不算过期。
 * 参考版还有 resolveInstalledAppVersion（原生版本号优先），本版直接用 config/appInfo 的 APP_VERSION（来自 app.json）。
 */
const PART_COUNT = 3;

function versionParts(version: string): number[] {
  const core = version.split(/[-+]/)[0] ?? '';
  const parts = core.split('.');
  return Array.from({ length: PART_COUNT }, (_, i) => {
    const n = parseInt(parts[i] ?? '', 10);
    return Number.isNaN(n) ? 0 : n;
  });
}

/**
 * 【本版 2026-12-11】安装包是不是已经收不到热更新（提示去官网下新版，app features/gate/useStaleInstallPrompt）。
 * runtime 是原生指纹（app.json updates.runtimeVersion.policy = fingerprint），原生一变旧包就收不到新 JS。
 * - 服务端没有发布、或本机拿不到 runtime（开发包 / 网页版 / 没开 expo-updates）：不算
 * - runtime 和服务端现在发热更新的一样：不算
 * - runtime 不一样，还要那份发布比本机在跑的 JS 新：新安装包刚发到官网、热更新还没切到它的 runtime 时，
 *   服务端那份是给旧包的、比新包内置 JS 早，不能让新包用户也去下载
 */
export function isStaleInstall(
  local: { runtimeVersion: string; runningCreatedAt: Date | null } | null,
  server: { runtimeVersion: string | null | undefined; publishedAt: string | null | undefined },
): boolean {
  if (local == null || !server.runtimeVersion || !server.publishedAt) return false;
  if (local.runtimeVersion === server.runtimeVersion) return false;
  const published = Date.parse(server.publishedAt);
  if (Number.isNaN(published)) return false;
  // 拿不到本机 JS 的时间就不提示（宁可漏提示，不误报让新包用户去重装）
  return local.runningCreatedAt != null && local.runningCreatedAt.getTime() < published;
}

export function isAppOutdated(installed: string, minimal: string | null | undefined): boolean {
  if (minimal == null) return false;
  const a = versionParts(installed);
  const b = versionParts(minimal);
  for (let i = 0; i < PART_COUNT; i++) {
    if (a[i]! < b[i]!) return true;
    if (a[i]! > b[i]!) return false;
  }
  return false;
}
