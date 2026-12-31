/**
 * 截一个 View 成 Skia 图（画布分享卡片用，见 features/canvas/InfiniteCanvasScreen）。
 * 本版自有，没有对应的参考版模块（画布分享是 2026-11-23 用户要求加的，参考版 m2717 的分享钮只分享链接）。
 * 原生直接用 Skia 的 makeImageFromView（按视图 tag 截原生层）；web 版见 viewSnapshot.web.ts。
 */
import { makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import type { Component, RefObject } from 'react';
import type { ViewInstance } from 'react-native';

export function snapshotView(ref: RefObject<ViewInstance | null>): Promise<SkImage | null> {
  // Skia 的类型还按类组件写，运行时只拿它查视图 tag，宿主实例可用
  return makeImageFromView(ref as unknown as RefObject<Component>);
}
