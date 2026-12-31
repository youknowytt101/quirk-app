/**
 * 主栈外面那层 BlurTargetView（navigation/MainNavigator）。安卓毛玻璃只能模糊 BlurTargetView 里画的东西，
 * 底栏和浮起的弹层（components/AppSheet floating）都模糊它；弹层在哪个页面里打开都一样，不用逐页传。
 */
import { createRef } from 'react';
import type { ViewInstance } from 'react-native';

export const rootBlurTarget = createRef<ViewInstance>();
