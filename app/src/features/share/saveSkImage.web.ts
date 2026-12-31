/**
 * Skia 图 → 文件 / 系统分享的 web 实现（原生版见 saveSkImage.ts：expo-image-manipulator 落文件、expo-sharing 调系统分享）。
 * 本版自有，没有对应的参考版模块（画布分享是 2026-11-23 用户要求加的，参考版 m2717 的分享钮只分享链接）。
 *
 * 原生那条路在浏览器里走不通：expo-sharing 的 web 版只会 navigator.share({ url })，把图片地址当网址分享（data: / blob: 地址分享不出去）。
 * - saveSkImageToFile：编码成 PNG 放进 Blob，返回对象地址（给 saveToCameraRoll.web 下载；一分钟后释放）
 * - shareSkImage：PNG 包成 File 走 Web Share 的文件分享（iPhone 上就是系统分享面板，可「存储图像」/ 发给别人），
 *   同原生只发图片不带链接；浏览器不支持分享文件就退回分享链接（Share 替身：没有 Web Share 时复制链接）。
 *   从点击到 navigator.share 必须同步：Safari 要求分享在用户手势里发起，中间 await 过就会被拒（NotAllowedError）。
 *   用户在面板里取消不算失败（同安卓）。
 */
import { ImageFormat, type SkImage } from '@shopify/react-native-skia';
import { Share } from 'react-native';

const OBJECT_URL_TTL_MS = 60_000;

const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

function toPngBytes(image: SkImage): Uint8Array<ArrayBuffer> {
  // 拷一份到普通 ArrayBuffer：CanvasKit 给的视图可能指向 wasm 内存，Blob / File 构造要求独立的缓冲
  return new Uint8Array(image.encodeToBytes(ImageFormat.PNG, 100));
}

export async function saveSkImageToFile(image: SkImage): Promise<{ uri: string; width: number; height: number }> {
  const uri = URL.createObjectURL(new Blob([toPngBytes(image)], { type: 'image/png' }));
  setTimeout(() => URL.revokeObjectURL(uri), OBJECT_URL_TTL_MS);
  return { uri, width: image.width(), height: image.height() };
}

export function shareSkImage(image: SkImage | null, fallbackLink: string, dialogTitle?: string): Promise<void> {
  try {
    if (image != null && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      const file = new File([toPngBytes(image)], `quirk-${Date.now()}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: dialogTitle }).catch((error: unknown) => {
          if (!isAbort(error)) throw error;
        });
      }
    }
    return Share.share({ message: fallbackLink }).then(() => undefined);
  } catch (error) {
    return Promise.reject(error);
  }
}
