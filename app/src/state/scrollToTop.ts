/**
 * 点屏幕顶部回到列表最顶上（2026-12-19 用户要求：每个页面都要有；本版自有，参考版没有）。
 *
 * 安卓的状态栏归系统界面，点在上面的触摸 App 收不到（模拟器实测：状态栏范围内放一层感应区，一次都没触发），
 * 做不成 iOS 那样「点状态栏回顶」。本版的「屏幕顶部」= 状态栏下面的顶栏：
 * - 各顶栏（TabTitleHeader、ScreenHeader、合集页 / 主页这类自绘顶栏）按钮以外的地方点一下 → scrollActiveToTop()
 * - 随滚动收起的顶栏收起后，状态栏下面留一条透明感应带接住（TabTitleHeader collapsedTapBand）
 * - 首页频道栏 / 探索分类栏点当前那一项也回顶
 *
 * 哪条列表回顶：页面把自己的主列表登记进来（useScrollToTopTarget），只有聚焦页面里 active 的那条算数；
 * 同时有几条（不该有）就取最后登记的。useTabListReselect 已经自动登记，各底栏标签页不用另外接。
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { Dimensions } from 'react-native';

import type { ScrollableHandle } from './tabReselect';

type Entry = { scrollToTop: () => void };

const entries: Entry[] = [];

/** 离顶超过这么多屏：先跳到 JUMP_TO 屏处再滚。整段滚回去要飞过几十屏没画出来的格子，慢，途中列表重排也容易把动画打断 */
const JUMP_BEYOND = 2;
const JUMP_TO = 1;
/** 每隔这么久看一眼到顶没有；两次看都停在同一处（动画被打断）就直接归位，最多看 SETTLE_CHECKS 次 */
const SETTLE_CHECK_MS = 200;
const SETTLE_CHECKS = 10;

/**
 * 列表实例滚到最顶（FlashList / FlatList 用 scrollToOffset，ScrollView 用 scrollTo），带动画，保证停在最顶上。
 * 2026-12-23 用户报点首页回不到顶：主因是顶栏对齐把列表又滚下去（components/collapsibleHeader）；另外动画途中列表重排也可能打断它，所以滚完再核对一次。
 * 能读滚动位置的（FlashList）才核对。
 */
export function scrollListToTop(list: ScrollableHandle | null | undefined) {
  if (!list?.scrollToOffset) {
    list?.scrollTo?.({ y: 0, animated: true });
    return;
  }
  const offsetNow = () => list.getAbsoluteLastScrollOffset?.() ?? 0;
  const screen = Dimensions.get('window').height;
  if (offsetNow() > screen * JUMP_BEYOND) list.scrollToOffset({ offset: screen * JUMP_TO, animated: false });
  requestAnimationFrame(() => list.scrollToOffset?.({ offset: 0, animated: true }));

  let last = -1;
  let left = SETTLE_CHECKS;
  const check = () => {
    const now = offsetNow();
    if (now <= 0.5) return;
    // 比上次离顶更远：手指已经在往下滑了，不抢
    if (last >= 0 && now > last + 1) return;
    if (Math.abs(now - last) <= 1) {
      list.scrollToOffset?.({ offset: 0, animated: false });
      return;
    }
    last = now;
    left -= 1;
    if (left > 0) setTimeout(check, SETTLE_CHECK_MS);
  };
  setTimeout(check, SETTLE_CHECK_MS);
}

/** 当前页面的主列表回顶；没有登记的列表返回 false */
export function scrollActiveToTop(): boolean {
  const entry = entries[entries.length - 1];
  if (entry == null) return false;
  entry.scrollToTop();
  return true;
}

/**
 * 登记本页主列表。target：列表实例的 ref，或自己回顶的函数（一页里几条列表按当前分栏挑的，比如主页）。
 * active：pager 里的页传「是不是当前页」，其他传 true（缺省）；页面失焦自动退出。
 */
export function useScrollToTopTarget(target: MutableRefObject<ScrollableHandle | null> | (() => void), active = true) {
  const focused = useIsFocused();
  const targetRef = useRef(target);
  targetRef.current = target;
  useEffect(() => {
    if (!focused || !active) return;
    const entry: Entry = {
      scrollToTop: () => {
        const current = targetRef.current;
        if (typeof current === 'function') current();
        else scrollListToTop(current.current);
      },
    };
    entries.push(entry);
    return () => {
      const i = entries.indexOf(entry);
      if (i >= 0) entries.splice(i, 1);
    };
  }, [active, focused]);
}
