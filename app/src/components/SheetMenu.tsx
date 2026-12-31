/**
 * 底部弹层和里面的菜单（m2160 Sheet、SheetMenu）。2026-12-23 用户定：以时间线「…」弹窗为标准，全站弹层一个样子（DESIGN.md 3.6）。
 * - SheetFrame：底都是毛玻璃。缺省浮起（四边离屏幕 8、圆角 xxl、高度跟内容）；长内容传 detents（theme/sheetHeights 的两种），贴边、顶上圆角
 * - SheetMenu：一行一项（GlassMenuRow），图标在左；危险操作统一收到最后，和上面隔一条线
 * - 单选：选中的那行右边一个对勾（selected）；几组单选之间隔一条线
 * - confirm：点了先在同一个弹层里换成确认页（MenuConfirm），确认了才执行 onPress
 * - page：点了在同一个弹层里换成一页自定内容（举报那几步），不收起再弹另一个
 */
import { SHEET_HALF } from '../theme/sheetHeights';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { SheetDetent } from '@lodev09/react-native-true-sheet';
import { AppSheet, afterSheetsDismissed } from './AppSheet';
import { GlassMenu, GlassMenuDivider, GlassMenuRow } from './GlassMenu';
import { GlassSheetContext, useGlassSheetMorph } from './GlassSheet';
import { OverlaySheet } from './OverlaySheet';
import { SheetTitle } from './GlassSheetPage';
import { CheckIcon } from './icons';
import { MenuConfirm, type MenuConfirmContent } from './MenuConfirm';

export function SheetFrame({
  visible,
  onClose,
  title,
  bottomInset = true,
  detents,
  footer,
  onDidPresent,
  onDidDismiss,
  overlay = false,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  /** 顶上居中的标题 */
  title?: string;
  onDidPresent?: () => void;
  /** 面板完全收起（AppSheet 的同名属性） */
  onDidDismiss?: () => void;
  /**
   * 贴边时内容底部是否补底部安全区（AppSheet 的同名属性）。顶到屏幕顶、内容是长列表的面板传 false：
   * 补出来的那条底色会横在列表下面挡住最后一行（2026-12-02 用户要求去掉），留白交给列表自己的 contentContainerStyle
   */
  bottomInset?: boolean;
  /** 不传按内容高度（'auto'）；传比例档位（如 [1] = 顶到屏幕顶、只露状态栏）时贴边，内容撑满面板 */
  detents?: SheetDetent[];
  /**
   * 固定在面板底边的一行（AppSheet 的同名属性 → TrueSheet footer）：原生托在键盘上沿、跟键盘一起上下。
   * 面板底部的输入框（选择受众的搜索行）必须走这儿：面板内容里的输入框只有在滚动区里才会被原生滚到键盘上面，
   * 贴在滚动区下面的那一行会被键盘整条盖住。底部安全区和内容底部留白由调用方自己补
   */
  footer?: ReactElement;
  /** 盖在另一个面板上面、下面那个原地不动（只用于浮起的小面板，见 OverlaySheet） */
  overlay?: boolean;
  children: ReactNode;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const floating = detents == null;
  const fill = detents != null && !detents.includes('auto');
  // 弹层里的下一页登记返回键做什么；换页时高度由面板自己过渡，不用先按住
  const pageBack = useRef<(() => void) | null>(null);
  const setBack = useCallback((back: (() => void) | null) => {
    pageBack.current = back;
  }, []);
  const context = useMemo(() => ({ morph: (swap: () => void) => swap(), setBack }), [setBack]);
  const onBackPress = () => {
    if (pageBack.current == null) return false;
    pageBack.current();
    return true;
  };
  const content = (
    <GlassSheetContext.Provider value={context}>
      {title != null ? <SheetTitle title={title} /> : null}
      {floating ? (
        <ScrollView
          style={[styles.scroll, { maxHeight: windowHeight * SHEET_HALF }]}
          nestedScrollEnabled
          overScrollMode="never"
          bounces={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={fill ? styles.fill : null}>{children}</View>
      )}
    </GlassSheetContext.Provider>
  );
  if (overlay)
    return (
      <OverlaySheet visible={visible} onClose={onClose} onDidPresent={onDidPresent} onDidDismiss={onDidDismiss} onBackPress={onBackPress}>
        {content}
      </OverlaySheet>
    );
  return (
    <AppSheet
      visible={visible}
      onClose={onClose}
      floating={floating}
      onDidPresent={onDidPresent}
      onDidDismiss={onDidDismiss}
      detents={detents}
      bottomInset={bottomInset}
      footer={footer}
      onBackPress={onBackPress}
    >
      {content}
    </AppSheet>
  );
}

/** 菜单行图标大小（参考版逐像素对过：24） */
export const SHEET_MENU_ICON_SIZE = 24;
const CHECK_SIZE = 20;

export type SheetMenuItem = {
  key: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  /** 单选菜单里：是不是当前选中的。整组都要传（没选中传 false） */
  selected?: boolean;
  /** 行尾：开关、当前值 */
  trailing?: ReactNode;
  /** 点了弹层不关（开关、换页） */
  keepOpen?: boolean;
  /** 点了在弹层里换成下一页，高度跟着过渡 */
  morph?: boolean;
  /** 给了就先换到确认页 */
  confirm?: MenuConfirmContent;
  /** 给了就换到这一页（不执行 onPress）。allow 返回 false 就不换（游客先登录）；close 关掉整个弹层 */
  page?: { allow?: () => boolean; render: (back: () => void, close: () => void) => ReactNode };
  onPress: () => void;
  testID?: string;
};

/** 菜单内容，放在 SheetFrame / GlassSheet 里。top / bottom 是菜单上面、下面的东西，换到确认页时一起换掉 */
export function SheetMenu({ groups, top, bottom, onClose }: { groups: SheetMenuItem[][]; top?: ReactNode; bottom?: ReactNode; onClose?: () => void }) {
  const { theme } = useUnistyles();
  const morph = useGlassSheetMorph();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [cameBack, setCameBack] = useState(false);
  const items = groups.flat();
  const asked = confirming != null ? items.find((i) => i.key === confirming) : undefined;
  const back = () => {
    setConfirming(null);
    setCameBack(true);
  };
  if (asked?.page) return asked.page.render(back, () => onClose?.());
  if (asked?.confirm) return <MenuConfirm {...asked.confirm} onBack={back} onConfirm={asked.onPress} />;
  const row = (item: SheetMenuItem) => (
    <GlassMenuRow
      key={item.key}
      testID={item.testID}
      icon={item.icon}
      label={item.label}
      destructive={item.destructive}
      selected={item.selected}
      trailing={item.trailing ?? (item.selected ? <CheckIcon size={CHECK_SIZE} color={theme.colors.textPrimary} /> : null)}
      morph={item.morph}
      onPress={
        item.confirm || item.page
          ? () => {
              if (item.page?.allow?.() === false) return;
              morph(() => setConfirming(item.key));
            }
          : item.onPress
      }
    />
  );
  const normal = groups.map((g) => g.filter((i) => !i.destructive)).filter((g) => g.length > 0);
  const destructive = items.filter((i) => i.destructive);
  const choices = items.some((i) => i.selected != null);
  return (
    <GlassMenu fade={cameBack}>
      {top}
      {normal.map((group, i) => (
        <Fragment key={group[0].key}>
          {choices && i > 0 ? <GlassMenuDivider /> : null}
          {group.map(row)}
        </Fragment>
      ))}
      {destructive.length > 0 && normal.length > 0 ? <GlassMenuDivider /> : null}
      {destructive.map(row)}
      {bottom}
    </GlassMenu>
  );
}

/** 弹层 + 菜单的常用组合 */
export function SheetMenuModal({
  visible,
  onClose,
  groups,
  title,
  top,
  bottom,
  awaitDismiss = false,
  onDidDismiss,
  overlay,
}: {
  visible: boolean;
  onClose: () => void;
  groups: SheetMenuItem[][];
  title?: string;
  top?: ReactNode;
  bottom?: ReactNode;
  /**
   * 参考版菜单项 dismissOnPress false、动作里先 await safeDismissSheet 再执行（m2109 元素菜单、
   * m3084 合集 MoreMenu、m3028 ClusterMenuSheet）。开着时：按下先记动作并 onClose，面板关完再跑动作。
   * 关着时（原 SheetMenuItem 默认 dismissOnPress true）：动作立即执行，由调用方自己关面板。
   */
  awaitDismiss?: boolean;
  /** 面板完全收起（收起动画放完） */
  onDidDismiss?: () => void;
  /** 同 SheetFrame */
  overlay?: boolean;
}) {
  const later = useAfterDismiss(visible, onClose);
  const round = useOpenRound(visible);
  return (
    <SheetFrame visible={visible} onClose={onClose} title={title} onDidDismiss={onDidDismiss} overlay={overlay}>
      <SheetMenu
        key={round}
        groups={awaitDismiss ? groups.map((g) => g.map((item) => (item.keepOpen ? item : { ...item, onPress: later(item.onPress) }))) : groups}
        top={top}
        bottom={bottom}
        onClose={onClose}
      />
    </SheetFrame>
  );
}

/** 每次打开加一，当 key 用：菜单从第一页开始，收起途中内容不换 */
export function useOpenRound(visible: boolean) {
  const [state, setState] = useState({ visible, round: 0 });
  if (state.visible !== visible) setState({ visible, round: visible ? state.round + 1 : state.round });
  return state.round;
}

/** 包一个动作：先关弹层，关完再执行（免得在面板动画中途再开别的面板） */
export function useAfterDismiss(visible: boolean, onClose: () => void) {
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible || pending.current == null) return;
    const action = pending.current;
    pending.current = null;
    afterSheetsDismissed(action);
  }, [visible]);
  return (action: () => void) => () => {
    pending.current = action;
    onClose();
  };
}

const styles = StyleSheet.create(() => ({
  fill: { flex: 1 },
  scroll: { flexGrow: 0 },
}));
