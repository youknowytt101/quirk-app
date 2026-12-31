/**
 * @react-navigation/native-stack 的 web 替身（metro.config.js 在 web 构建里换成本文件；替身自己引 native-stack 时不替换）。
 *
 * native-stack 在 web 上没有页面切换动画（转场靠 iOS / 安卓原生），网页版切页面是瞬间换掉。这里换成 JS 实现的
 * @react-navigation/stack（同一套导航接口），把 native-stack 的选项翻译过去：
 * - animation：两边同名的照传（fade / none / slide_from_* / fade_from_bottom；fade 另换成安卓原生的参数，见 NATIVE_FADE）；导航器一层没写、或写了 JS 版没有的
 *   （default / flip / simple_push / ios_from_*）一律从右滑入，手机浏览器里看起来和 App 的页面推进一致；Screen / Group 没写就继承
 * - contentStyle（页面底色）→ cardStyle
 * - presentation：modal / fullScreenModal → modal（从下往上）；transparentModal 照传；其余是普通卡片
 * - 不开 JS 版自带的边缘拖动返回（gestureEnabled false）：手机上系统返回手势 / Safari 边缘右滑本来就是浏览器返回，
 *   已接到 App 的返回（platform/web/backHandler.ts），再加一层会和系统手势打架
 * - 临时关动画：stackAnimationGate 打开时（iOS 浏览器返回退页那一下）所有页面配置最后都盖上 animation 'none'，Screen 上写了的也盖
 * 其余选项（headerShown、freezeOnBlur 等）照传。类型照用 native-stack 的（tsc 看到的是 native-stack 本身）。
 * 每个页面组件外面包一层 screenActivity 的 Provider：离当前页两步以上的页面、后台标签里的图片卸掉（2026-12-12，见 screenActivity.tsx）。
 */
import { createStackNavigator, type StackNavigationOptions } from '@react-navigation/stack';
import type { createNativeStackNavigator as createNativeStackNavigatorType } from '@react-navigation/native-stack';
import { Children, cloneElement, isValidElement, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { withScreenActivity } from './screenActivity';

import { useStackAnimationDisabled } from './stackAnimationGate';

export * from '@react-navigation/native-stack';

type AnyOptions = Record<string, unknown>;
type OptionsInput = AnyOptions | ((props: unknown) => AnyOptions) | undefined;

/**
 * 每个导航器的缺省选项（导航器上写了的照写的）：
 * - gestureEnabled false：见文件头
 * - headerMode 'float'：JS 版 stack 在栈正好占满浏览器窗口时（手机上就是）会切到「整页滚动」模式（CardContent：页面
 *   minHeight 100%、由 document.body 滚动，为了让手机浏览器滚动时收起地址栏），而本 App 的 body 是 overflow hidden、
 *   列表自己滚动，结果手机上所有列表都滑不动。stack 只在 headerMode 为 float 时不开这个模式；本 App 所有导航器都
 *   headerShown false，float 不画任何东西
 */
const STACK_DEFAULTS = { gestureEnabled: false, headerMode: 'float' } as const;

const SAME_NAME_ANIMATIONS = new Set(['fade', 'none', 'slide_from_right', 'slide_from_left', 'slide_from_bottom', 'fade_from_bottom']);

/**
 * fade 照安卓 native-stack（react-native-screens 的 rns_fade_in / rns_fade_out：新页 alpha 0→1、旧页 1→0，
 * 各 150ms 同时放，Android 动画缺省插值器 AccelerateDecelerate，没有遮罩）。
 * JS 版 stack 同名的 fade 是 ModalFadeTransition：250ms、前半程几乎不透明（进度 0.5 时才 0.25），下层再压 50% 黑遮罩，
 * 中间有一段明显的半透明发暗（2026-12-11 用户：首页 ↔ 搜索页切换多了渐变）。
 * 下层页面在过渡中用上层页面的转场配置（stack 的 CardStack 按 next 的选项算），所以同一个插值器里：
 * 有 next（自己是下层）就随 next 进度淡出，没有（自己是上层）就随自己的进度淡入
 */
const NATIVE_FADE_SPEC = {
  animation: 'timing',
  config: { duration: 150, easing: (t: number) => Math.cos((t + 1) * Math.PI) / 2 + 0.5 },
} as const;
const NATIVE_FADE: StackNavigationOptions = {
  transitionSpec: { open: NATIVE_FADE_SPEC, close: NATIVE_FADE_SPEC },
  cardStyleInterpolator: ({ current, next }) => ({
    cardStyle: { opacity: next ? next.progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : current.progress },
  }),
  cardOverlayEnabled: false,
};

/** 透明弹层的 fade：下面那一页一直看得见（图片页往外拖时露出来），只有弹层自己淡入淡出 */
const NATIVE_FADE_OVER: StackNavigationOptions = {
  ...NATIVE_FADE,
  cardStyleInterpolator: ({ current, next }) => ({ cardStyle: { opacity: next ? 1 : current.progress } }),
};

/**
 * isRoot：导航器那一层的 screenOptions。只有这一层在没写 animation 时补「从右滑入」；Screen / Group 没写就不设，
 * 照常继承上层（不然会盖掉导航器上设的 animation）
 */
function mapOptions(options: AnyOptions | undefined, isRoot: boolean): StackNavigationOptions {
  const { animation, presentation, contentStyle, ...rest } = options ?? {};
  const mapped: AnyOptions = { ...rest };
  if (typeof animation === 'string') {
    mapped.animation = SAME_NAME_ANIMATIONS.has(animation) ? animation : 'slide_from_right';
    if (animation === 'fade') Object.assign(mapped, NATIVE_FADE);
  } else if (isRoot) mapped.animation = 'slide_from_right';
  // native-stack 的页面底色是 contentStyle，JS 版叫 cardStyle
  if (contentStyle !== undefined) mapped.cardStyle = contentStyle;
  if (presentation === 'modal' || presentation === 'fullScreenModal' || presentation === 'formSheet' || presentation === 'pageSheet') {
    mapped.presentation = 'modal';
    if (animation == null) mapped.animation = 'slide_from_bottom';
  } else if (presentation === 'transparentModal' || presentation === 'containedTransparentModal') {
    mapped.presentation = 'transparentModal';
    if (animation === 'fade') Object.assign(mapped, NATIVE_FADE_OVER);
  }
  return mapped as StackNavigationOptions;
}

function mapOptionsInput(input: OptionsInput, isRoot = false): OptionsInput {
  if (input == null) return input;
  if (typeof input === 'function') return (props: unknown) => mapOptions(input(props), isRoot);
  return mapOptions(input, isRoot) as AnyOptions;
}

const NO_ANIMATION = { animation: 'none' } as const;

/** 临时关动画时在已翻译的配置最后盖上 animation 'none'（见文件头） */
function withoutAnimation(input: OptionsInput, disabled: boolean): OptionsInput {
  if (!disabled || input == null) return input;
  if (typeof input === 'function') return (props: unknown) => ({ ...input(props), ...NO_ANIMATION });
  return { ...input, ...NO_ANIMATION };
}

export function createNativeStackNavigator(...args: unknown[]) {
  const stack = (createStackNavigator as (...a: unknown[]) => ReturnType<typeof createStackNavigator>)(...args);
  const { Screen, Group } = stack;

  // Screen / Group 是给导航器读配置的占位组件，不能包一层（导航器按类型认），只能把它们的 options 改写后照原类型克隆
  const mapChildren = (children: ReactNode, noAnimation: boolean): ReactNode =>
    Children.map(children, (child) => {
      if (!isValidElement(child)) return child;
      const el = child as ReactElement<{ options?: OptionsInput; screenOptions?: OptionsInput; component?: ComponentType<any>; children?: ReactNode }>; // eslint-disable-line @typescript-eslint/no-explicit-any
      if (el.type === Screen) {
        return cloneElement(el, {
          options: withoutAnimation(mapOptionsInput(el.props.options), noAnimation),
          // 页面组件外包一层「是否活跃」（离当前页远的页面卸图片，见 screenActivity.tsx）
          ...(el.props.component ? { component: withScreenActivity(el.props.component) } : null),
        });
      }
      if (el.type === Group) {
        return cloneElement(el, {
          ...(el.props.screenOptions !== undefined ? { screenOptions: withoutAnimation(mapOptionsInput(el.props.screenOptions), noAnimation) } : null),
          children: mapChildren(el.props.children, noAnimation),
        });
      }
      if (el.props.children != null) return cloneElement(el, { children: mapChildren(el.props.children, noAnimation) });
      return child;
    });

  const BaseNavigator = stack.Navigator as unknown as (props: AnyOptions & { screenOptions?: OptionsInput; children?: ReactNode }) => ReactElement;
  function Navigator({ screenOptions, children, ...rest }: AnyOptions & { screenOptions?: OptionsInput; children?: ReactNode }) {
    const noAnimation = useStackAnimationDisabled();
    const base = mapOptionsInput(screenOptions ?? {}, true);
    const withDefaults: OptionsInput =
      typeof base === 'function' ? (props: unknown) => ({ ...STACK_DEFAULTS, ...base(props) }) : { ...STACK_DEFAULTS, ...(base ?? {}) };
    return (
      <BaseNavigator {...rest} screenOptions={withoutAnimation(withDefaults, noAnimation)}>
        {mapChildren(children, noAnimation)}
      </BaseNavigator>
    );
  }

  return { ...stack, Navigator } as unknown as ReturnType<typeof createNativeStackNavigatorType>;
}
