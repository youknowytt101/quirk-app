/**
 * 从相似内容一路点进来的几层帖子页 / 看图页（栈顶往下连着的）：右上角给一个关闭，一次全退掉。
 * 从搜索、设置进来时整个栈只有这几层（Explore 导航器直接从看图页开始），要连外层一起退，只在栈里 pop 会剩下最底下那张。
 */
import { StackActions, useNavigation, useNavigationState, useRoute, type NavigationProp, type ParamListBase } from '@react-navigation/native';

import { Routes } from '../../navigation/routes';

const isViewerRoute = (name: string | undefined) => name === Routes.ELEMENTS_VIEWER || name === Routes.ELEMENT_MEDIA;

export function useViewerStack() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { key } = useRoute();
  // 从自己这一页往下数：上面又开了图片页时不变
  const depth = useNavigationState((s) => {
    let count = 0;
    for (let i = s?.routes.findIndex((route) => route.key === key) ?? -1; i >= 0 && isViewerRoute(s.routes[i]?.name); i--) count++;
    return count;
  });
  const closeAll = () => {
    const parent = navigation.getParent();
    if (depth === navigation.getState().routes.length && parent?.canGoBack()) parent.goBack();
    else navigation.dispatch(StackActions.pop(depth));
  };
  return { depth, closeAll };
}
