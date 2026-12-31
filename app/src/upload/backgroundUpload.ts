/**
 * 后台上传任务（m1755：@kesha-antonov/react-native-background-downloader 的 createUploadTask / getExistingUploadTasks / completeHandler）。
 * 原生任务在 App 切后台、被系统杀掉后还会继续传，重启后用 getExistingUploadTasks 找回来（uploadQueue.reattachExistingMediaUploads）。
 *
 * 本版加的退路：原生模块不在（还没装新安装包、只收到热更新的旧包；单测）时，用 fetch 在前台传，接口一样。
 * 退路任务 App 被杀就断了，重启后记录还是 uploading、找不到原生任务，按参考版当成 stopped，用户点重试。
 */
import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

export type BackgroundUploadState = 'PENDING' | 'UPLOADING' | 'PAUSED' | 'DONE' | 'FAILED' | 'STOPPED';

export type BackgroundUploadDone = { responseCode?: number; responseBody?: string };
export type BackgroundUploadError = { error: string; errorCode?: number };

export type BackgroundUploadTask = {
  id: string;
  state: BackgroundUploadState;
  begin: (handler: (p: { expectedBytes: number }) => void) => BackgroundUploadTask;
  progress: (handler: (p: { bytesUploaded: number; bytesTotal: number }) => void) => BackgroundUploadTask;
  done: (handler: (p: BackgroundUploadDone) => void) => BackgroundUploadTask;
  error: (handler: (p: BackgroundUploadError) => void) => BackgroundUploadTask;
  start: () => void;
  stop: () => Promise<void>;
};

export type BackgroundUploadOptions = {
  id: string;
  url: string;
  /** file:// 地址或文件路径 */
  source: string;
  method: 'POST' | 'PUT';
  /** multipart 文件字段名（参考版 S3 POST 策略表单是 file） */
  fieldName: string;
  mimeType: string;
  fileName?: string;
  headers?: Record<string, string>;
  parameters?: Record<string, string>;
  metadata?: object;
};

type Library = typeof import('@kesha-antonov/react-native-background-downloader');

let library: Library | null | undefined;

/** 原 ensureNativeModuleInitialized：原生模块在才加载库（库在模块加载时就要原生实现） */
function nativeLibrary(): Library | null {
  if (library !== undefined) return library;
  try {
    const hasNative = TurboModuleRegistry.get('RNBackgroundDownloader') != null || NativeModules.RNBackgroundDownloader != null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- 原生模块不在时不能加载
    library = hasNative ? (require('@kesha-antonov/react-native-background-downloader') as Library) : null;
  } catch {
    library = null;
  }
  return library;
}

export const hasNativeBackgroundUpload = () => nativeLibrary() != null;

export function createBackgroundUploadTask(options: BackgroundUploadOptions): BackgroundUploadTask {
  const lib = nativeLibrary();
  if (lib == null) return createForegroundUploadTask(options);
  return lib.createUploadTask({
    id: options.id,
    url: options.url,
    source: options.source,
    method: options.method,
    fieldName: options.fieldName,
    mimeType: options.mimeType,
    headers: options.headers,
    parameters: options.parameters,
    metadata: options.metadata,
  }) as unknown as BackgroundUploadTask;
}

/** 原 getExistingUploadTasks：还活着的原生任务（重启后重新挂回调） */
export async function getExistingBackgroundUploadTasks(): Promise<BackgroundUploadTask[]> {
  const lib = nativeLibrary();
  if (lib == null) return [...foregroundTasks.values()];
  try {
    return (await lib.getExistingUploadTasks()) as unknown as BackgroundUploadTask[];
  } catch {
    return [];
  }
}

/** 原 completeHandler：任务处理完告诉原生可以丢掉 */
export function completeBackgroundUpload(id: string) {
  foregroundTasks.delete(id);
  try {
    nativeLibrary()?.completeHandler(id);
  } catch {
    // 原生没这个任务了也无所谓
  }
}

// ---- 退路：前台 XMLHttpRequest ----
// 不能用全局 fetch：它是 Expo 的实现（expo/fetch），不认 RN 风格的 { uri, name, type } 文件字段，
// 一律抛 "Unsupported FormDataPart implementation"（2026-11-25 手机上传全部失败就是这个）。
// RN 自己的 XMLHttpRequest 走原生网络模块，multipart 里的 uri 字段由原生读文件。
// 网页版（2026-12-13 修）：浏览器的 FormData 不认 { uri, name, type }，会把它转成字符串 "[object Object]"
// （服务端 400 no file field，iPhone 网页版上传全部失败）；相册选出来的是 blob: / data: 地址，先读成 Blob 再放进表单。

const foregroundTasks = new Map<string, BackgroundUploadTask>();

/** multipart 文件名只用 ASCII：OkHttp 遇到非 ASCII 的 Content-Disposition 直接抛错（相册里常有中文文件名） */
export function safeUploadFileName(fileName: string | undefined, mimeType: string): string {
  const ext =
    mimeType
      .split('/')[1]
      ?.replace('jpeg', 'jpg')
      .replace(/[^a-z0-9]/gi, '') || 'bin';
  const base = (fileName ?? '').replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9_-]/g, '');
  return `${base || 'upload'}.${ext}`;
}

function createForegroundUploadTask(options: BackgroundUploadOptions): BackgroundUploadTask {
  let onBegin: ((p: { expectedBytes: number }) => void) | null = null;
  let onProgress: ((p: { bytesUploaded: number; bytesTotal: number }) => void) | null = null;
  let onDone: ((p: BackgroundUploadDone) => void) | null = null;
  let onError: ((p: BackgroundUploadError) => void) | null = null;
  const xhr = new XMLHttpRequest();
  const fail = (error: string) => {
    if (task.state === 'STOPPED') return;
    task.state = 'FAILED';
    foregroundTasks.delete(options.id);
    onError?.({ error });
  };
  const task: BackgroundUploadTask = {
    id: options.id,
    state: 'PENDING',
    begin: (h) => ((onBegin = h), task),
    progress: (h) => ((onProgress = h), task),
    done: (h) => ((onDone = h), task),
    error: (h) => ((onError = h), task),
    start() {
      task.state = 'UPLOADING';
      void buildForm(options).then(send, (e: unknown) => fail(String(e)));
    },
    async stop() {
      task.state = 'STOPPED';
      xhr.abort();
      foregroundTasks.delete(options.id);
    },
  };
  const send = (form: FormData) => {
    if (task.state === 'STOPPED') return;
    xhr.open(options.method, options.url);
    for (const [k, v] of Object.entries(options.headers ?? {})) xhr.setRequestHeader(k, v);
    let begun = false;
    xhr.upload.onprogress = (e) => {
      if (!begun) {
        begun = true;
        onBegin?.({ expectedBytes: e.total });
      }
      onProgress?.({ bytesUploaded: e.loaded, bytesTotal: e.total });
    };
    xhr.onload = () => {
      if (task.state === 'STOPPED') return;
      task.state = 'DONE';
      foregroundTasks.delete(options.id);
      onDone?.({ responseCode: xhr.status, responseBody: typeof xhr.responseText === 'string' ? xhr.responseText : '' });
    };
    xhr.onerror = () => fail('Network request failed');
    xhr.ontimeout = () => fail('Network request timed out');
    try {
      xhr.send(form);
    } catch (e) {
      fail(String(e));
    }
  };
  foregroundTasks.set(options.id, task);
  return task;
}

/** multipart 表单：其他字段照抄；文件字段原生用 RN 的 { uri, name, type }（原生读文件），网页版读成 Blob（见上面的说明） */
async function buildForm(options: BackgroundUploadOptions): Promise<FormData> {
  const form = new FormData();
  for (const [k, v] of Object.entries(options.parameters ?? {})) form.append(k, v);
  const name = safeUploadFileName(options.fileName, options.mimeType);
  if (Platform.OS === 'web') {
    const blob = await (await fetch(options.source)).blob();
    form.append(options.fieldName, blob.type ? blob : new Blob([blob], { type: options.mimeType }), name);
    return form;
  }
  const uri = /^[a-z]+:\/\//i.test(options.source) ? options.source : `file://${options.source}`;
  form.append(options.fieldName, { uri, name, type: options.mimeType } as unknown as Blob);
  return form;
}
