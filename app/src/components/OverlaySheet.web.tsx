/** 网页版的面板本来就是一层层叠着画，下面的不会被推走：直接用浮起的 AppSheet */
import type { ComponentProps } from 'react';

import { AppSheet } from './AppSheet';

export function OverlaySheet(
  props: Pick<ComponentProps<typeof AppSheet>, 'visible' | 'onClose' | 'onDidPresent' | 'onDidDismiss' | 'onBackPress' | 'children'>,
) {
  return <AppSheet floating {...props} />;
}
