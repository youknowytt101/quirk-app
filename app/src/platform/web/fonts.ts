/**
 * 网页版注册 App 字体「Inter」（startApp.web.tsx 在第一次渲染前调用）。
 *
 * 安卓上字体由 app.json 的 expo-font 配置插件打进安装包：一个家族名 'Inter'，Regular 400 / Medium 500 / Bold 700，
 * 样式里写 fontFamily 'Inter' + fontWeight 选字重。这个插件对 web 不起作用，网页上没注册这个字体，浏览器退回默认的衬线体。
 * 这里按同样的家族名和字重写 @font-face（字体文件由 Metro 当静态资源发出），样式不用改。
 * 等字体下载完再渲染（font-display block + 等 document.fonts），首屏不先闪一下后备字体；下载失败也照常启动。
 */
import { Asset } from 'expo-asset';

import { FONT_FAMILY } from '@quirk/tokens/tokens';

/* eslint-disable @typescript-eslint/no-require-imports -- 字体文件由 Metro 当静态资源处理，只能 require */
const FACES: { weight: number; module: number }[] = [
  { weight: 400, module: require('../../../assets/fonts/Inter-Regular.woff2') as number },
  { weight: 500, module: require('../../../assets/fonts/Inter-Medium.woff2') as number },
  { weight: 700, module: require('../../../assets/fonts/Inter-Bold.woff2') as number },
];
/* eslint-enable @typescript-eslint/no-require-imports */

const STYLE_ID = 'quirk-app-fonts';

export function loadWebFonts(): Promise<void> {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID) != null) return Promise.resolve();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = FACES.map(
    ({ weight, module }) =>
      `@font-face{font-family:'${FONT_FAMILY}';src:url('${Asset.fromModule(module).uri}') format('woff2');font-weight:${weight};font-style:normal;font-display:block;}`,
  ).join('\n');
  document.head.appendChild(style);
  if (document.fonts == null) return Promise.resolve();
  return Promise.all(FACES.map(({ weight }) => document.fonts.load(`${weight} 16px '${FONT_FAMILY}'`))).then(() => undefined);
}
