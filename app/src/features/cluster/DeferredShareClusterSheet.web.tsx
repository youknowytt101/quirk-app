/**
 * 网页版的分享面板入口（m3122 ShareClusterScreen 的入口包装）：第一次打开（visible 变 true）时才加载 CanvasKit 和面板代码，之后一直挂着（同 App 端常驻）。
 *
 * 分享卡片用 Skia 画，Skia 要先加载 CanvasKit（7 MB wasm，加载后一直占内存；按需加载的原因见 platform/web/skiaLoader.ts）。
 * App 端面板常驻挂载、一进页面就建字体；网页版改成按需，代价是第一次打开要等 CanvasKit 下载 / 编译完面板才出来，之后和 App 端一样。
 *
 * 2026-12-12 审查：不用 React.lazy——它把加载失败也缓存下来、在渲染时抛出，App 没有错误边界会整页白屏，而且之后再也不重试。
 * 改成自己管加载：CanvasKit 或面板代码加载失败时提示「分享失败」、调 onClose 让页面把 visible 复位，下次打开重新加载。
 */
import i18n from '@quirk/i18n';
import { useEffect, useState, type ComponentProps, type ComponentType } from 'react';

import { ensureCanvasKit } from '../../platform/web/skiaLoader';
import { useToastStore } from '../../state/toastStore';
import type { ShareClusterSheet } from './ShareClusterSheet';

type Props = ComponentProps<typeof ShareClusterSheet>;

/** 加载好的面板组件（模块级：主页、合集页共用，加载一次） */
let loadedSheet: ComponentType<Props> | null = null;
let loadingSheet: Promise<ComponentType<Props>> | null = null;

function loadSheet(): Promise<ComponentType<Props>> {
  loadingSheet ??= ensureCanvasKit()
    .then(() => import('../../navigation/skiaFeatures'))
    .then((m) => (loadedSheet = m.ShareClusterSheet))
    .catch((error: unknown) => {
      loadingSheet = null;
      throw error;
    });
  return loadingSheet;
}

export function DeferredShareClusterSheet(props: Props) {
  const { visible, onClose } = props;
  const [Sheet, setSheet] = useState<ComponentType<Props> | null>(() => loadedSheet);

  useEffect(() => {
    if (!visible || Sheet != null) return;
    let cancelled = false;
    loadSheet().then(
      (component) => {
        if (!cancelled) setSheet(() => component);
      },
      (error: unknown) => {
        console.error('分享面板加载失败', error);
        if (cancelled) return;
        useToastStore.getState().showError({ text: i18n.t('toast.shareFailed') });
        onClose();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [visible, Sheet, onClose]);

  return Sheet == null ? null : <Sheet {...props} />;
}
