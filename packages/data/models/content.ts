/**
 * 页面通用的图片来源类型（本地资源编号或远程 uri）。
 * 结构上兼容 React Native 的 ImageSourcePropType 和 expo-image 的 source，数据层不为了一个类型去引 react-native。
 */
export type ImageUriSource = {
  uri?: string;
  /** 没有地址时用 blurhash 画模糊图（expo-image 认；游客看擦边 / 露骨内容服务端不发原图，2026-12-13） */
  blurhash?: string;
  width?: number;
  height?: number;
  headers?: Record<string, string>;
};

/** number：打包进 App 的本地图片（Metro 的图片 require 返回的资源编号） */
export type ImageSource = number | ImageUriSource | ImageUriSource[];
