/**
 * expo-image 的 web 替身（metro.config.js 在 web 构建里把 'expo-image' 换成本文件），导出和 expo-image 本身一致，只换掉 Image。
 *
 * unistyles 在 web 上把样式编译成 CSS class，样式表对象里的值展平（StyleSheet.flatten）后取不到；
 * expo-image 的 Image 会先展平 style 再交给 react-native-web 的 View，于是调用处传的 unistyles 样式（尺寸、铺满等）全部丢失，
 * 图片容器高度为 0、只剩占位底色（2026-12-10 网页版首页格子全是色块）。
 * 用 unistyles 给第三方组件准备的 withUnistyles 包一层：样式变成作用在组件根节点上的 class。普通样式对象照常生效。
 *
 * loading 缺省 'eager'（2026-12-12）：expo-image web 缺省给 <img> 加 loading="lazy"，交给浏览器判断什么时候加载。
 * 本版的列表本来就虚拟化（只渲染屏幕附近的格子），浏览器懒加载只会让格子晚一拍出图、让预取和首屏闸门打折扣；
 * iOS Safari 上放在带 transform 的容器里（主页标签横滑页、合集空态的滚动马赛克）的懒加载图还会一直不加载，
 * 只剩占位底色（2026-12-12 用户报 iPhone 网页版合集空态图标只剩几道缝）。调用处显式传 loading 的照用。
 * 代价：一次挂了很多页的地方会一起开始下载，和原生版行为一致（原生没有懒加载）。
 *
 * 所在页面不活跃时不挂图片地址（2026-12-12，iPhone 网页版用久了内存超限被系统重新载入）：导航栈下面两层以外的页面、后台标签，
 * 页面组件照旧挂着，只是图片不占解码内存，回到活跃时从 HTTP 缓存重新出图。判断规则见 screenActivity.tsx。
 */
import { withUnistyles } from 'react-native-unistyles';
import { Image as ExpoImage, type ImageProps } from 'expo-image';

import { useScreenActive } from './screenActivity';

export * from 'expo-image';

const Styled = withUnistyles(ExpoImage);

function WebImage(props: ImageProps & { ref?: unknown }) {
  const active = useScreenActive();
  if (active) return <Styled loading="eager" {...(props as object)} />;
  // 所在页面不活跃（离当前页两步以上、后台标签）：不挂图片地址，占位也去掉（有的占位就是缩略图地址），只剩容器（底色照常），
  // 让浏览器丢掉解码数据（见 screenActivity.tsx）。换 key 重挂：expo-image 网页版换图时会留着上一张直到新图加载好，
  // 只把 source 换成 null 的话旧图一直留着
  return <Styled key="inactive" {...(props as object)} source={null} placeholder={null} />;
}

// Image 的静态方法（prefetch、clearDiskCache、loadAsync 等）要挂回去
for (const key of Object.getOwnPropertyNames(ExpoImage)) {
  if (key === 'prototype' || key === 'length' || key === 'name' || key in WebImage) continue;
  const descriptor = Object.getOwnPropertyDescriptor(ExpoImage, key);
  if (descriptor) Object.defineProperty(WebImage, key, descriptor);
}

export const Image = WebImage as unknown as typeof Styled & typeof ExpoImage;
