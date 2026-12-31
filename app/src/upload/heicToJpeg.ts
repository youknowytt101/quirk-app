/**
 * 【本版新增 2026-12-23】HEIC / HEIF 照片上传前先在本机转成 JPEG：服务端的 sharp 解不了 HEVC（预编译包不带这个解码器），
 * 传上去一定失败。iPhone 默认拍 HEIC，部分安卓手机也是。
 *
 * 长边压到服务端同样的上限（processImage MAX_EDGE 4096），反正服务端也会缩到这么大，还能省上传流量。
 * 一次只转一张：几千万像素的原图解开要上百 MB 内存，上传队列同时最多跑 4 个。
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { UploadMedia } from './uploadRecords';

const MAX_EDGE = 4096;
const JPEG_QUALITY = 0.92;

let last: Promise<unknown> = Promise.resolve();

/** 转好的媒体（新地址、JPEG 类型、实际宽高）；大小留空，登记上传时再读文件 */
export function convertHeicToJpeg(media: UploadMedia): Promise<UploadMedia> {
  const run = last.then(() => convert(media));
  last = run.catch(() => undefined);
  return run;
}

async function convert(media: UploadMedia): Promise<UploadMedia> {
  const context = ImageManipulator.manipulate(media.uri);
  let image = await context.renderAsync();
  if (Math.max(image.width, image.height) > MAX_EDGE) {
    context.resize(image.width >= image.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
    image = await context.renderAsync();
  }
  const saved = await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return {
    ...media,
    uri: saved.uri,
    width: saved.width,
    height: saved.height,
    mimeType: 'image/jpeg',
    fileName: media.fileName ? `${media.fileName.replace(/\.[^.]*$/, '')}.jpg` : null,
    fileSize: null,
  };
}
