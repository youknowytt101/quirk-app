/**
 * react-native-screens 的 Screen（web 实现）的替身（metro.config.js 按文件路径换掉 react-native-screens 的 components/Screen.web）。
 * 栈（JS 版 stack，见 nativeStack.tsx）经它藏压在下面的页面（CardStack 看到 react-native-screens 就用它，enabled = detachInactiveScreens）。
 * 底栏标签不经它：web 上 screensEnabled() 为 false（只有 iOS / 安卓 / Windows 默认开），bottom-tabs 的 MaybeScreen 退成普通 View，
 * 后台标签本来就保持布局。@react-navigation/elements 的 ResourceSavingView 当前的 stack / bottom-tabs 都不用，不需要替身。
 *
 * 库里的 web 实现给后台页面设 display: none。藏起来后布局尺寸变成 0，onLayout 报 0 宽 0 高，
 * 和原生行为不一样（原生的后台页面一直保持原尺寸）：
 * - 首页横向分页器（HorizontalPager.web.tsx）宽度为 0 时不渲染各页，切到别的页面再回来，首页所有分类列表整个卸载重挂，
 *   看着就是「每次回首页都重新刷新」、滚动位置丢失
 * - 列表（FlashList / 瀑布流）按 0 宽重新排版，回来时再排一次，图片重新加载
 * 这里改成和原生一致：后台页面保持布局，只是看不见（visibility hidden + opacity 0，同时不能点、读屏不读），切回来原样还在。
 * 其余（activityState / active 的含义、导出）和库里的 web 实现一致；唯一不同是 enabled false 时库里丢掉了 style，这里保留。
 */
import { Component, createContext, type ReactElement } from 'react';
import { Animated, View, type ViewProps } from 'react-native';
import { screensEnabled } from 'react-native-screens';

type ScreenProps = ViewProps & {
  active?: 0 | 1 | Animated.AnimatedInterpolation<0 | 1>;
  activityState?: 0 | 1 | 2 | Animated.AnimatedInterpolation<0 | 1 | 2>;
  enabled?: boolean;
};

export const InnerScreen = View;

/**
 * 后台页面：保持布局，只是看不见（visibility 是 web 专有样式，RN 的类型里没有）。
 * 另加 opacity 0：visibility 能被子孙自己的 visibility: visible 覆盖，Reanimated web 放 entering 时会给节点写内联
 * visibility: initial 且一直留着，只靠 visibility 的话这些元素在后台页里照样可见；opacity 子孙改不回来
 */
const HIDDEN = { visibility: 'hidden', opacity: 0 } as unknown as ViewProps['style'];

// 同库里的实现用 class：Reanimated 的 createAnimatedComponent 不支持函数组件
export class NativeScreen extends Component<ScreenProps> {
  render(): ReactElement {
    const { active, style, enabled = screensEnabled(), ...rest } = this.props;
    let { activityState } = this.props;
    delete (rest as { activityState?: unknown }).activityState;

    if (enabled) {
      if (active !== undefined && activityState === undefined) {
        activityState = active !== 0 ? 2 : 0;
      }
      const hidden = activityState === 0;
      return <View {...rest} aria-hidden={hidden || undefined} pointerEvents={hidden ? 'none' : rest.pointerEvents} style={[style, hidden ? HIDDEN : null]} />;
    }

    return <View {...rest} style={style} />;
  }
}

const Screen = Animated.createAnimatedComponent(NativeScreen);

export const ScreenContext = createContext(Screen);

export default Screen;
