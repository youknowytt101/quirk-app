/**
 * 客户端身份：每个请求都带的 x-client-name / x-client-version（以及原生端的 User-Agent）。
 * 共享包不知道自己跑在哪个 App 里，由宿主（app/src/platform/hostBindings.ts）启动时设置一次；
 * 请求发出前一定已经设置过（宿主入口 app/index.ts 在引 App 之前导入它，之前的模块加载期不发请求）。
 */
export type ClientInfo = {
  /** quirk-android / quirk-ios / quirk-web */
  name: string;
  /** 「版本 (构建号)」 */
  version: string;
  /** 原生端自定义 UA；浏览器禁止脚本设置这个头，web 不设 */
  userAgent?: string;
};

let info: ClientInfo | null = null;

export function setClientInfo(next: ClientInfo) {
  info = next;
}

export function getClientInfo(): ClientInfo {
  if (!info) throw new Error('客户端身份还没设置：宿主入口要先调用 setClientInfo（@quirk/core/clientInfo）');
  return info;
}
