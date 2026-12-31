/**
 * 频道管理面板的挂载点（本版 2026-11-29）。
 *
 * 面板是底部弹窗页（ChannelPanel → SheetFrame / TrueSheet，顶到屏幕顶），
 * 和 DynamicBar 一样挂在 MainNavigator 最外层：
 * 挂在 HomeScreen 里的话开着还能点底栏切页，而且要始终挂载，关闭动画才放得完。
 * 首页（HomeScreen）只负责开关和提供「当前频道 / 切到某频道」，频道数据本来就是全局的（channels.ts）。
 */
import { createStore } from '@quirk/core/createStore';
import { ChannelPanel } from './ChannelPanel';
import { useHomeChannels } from './channels';

type ChannelPanelState = {
  open: boolean;
  /**
   * 面板在屏幕上：从打开到收起动画放完（比 open 晚变 false）。首页在这段时间里不按「我的频道」重建分页
   * （HomeScreen：每次增删都重建会把已挂的几页 feed 整个卸了重挂，和面板里的飞行动画抢同一帧，2026-12-05 用户报卡）
   */
  shown: boolean;
  /** 当前频道（面板里标出来） */
  activeKey: string | null;
  /** 点面板里的频道：切过去 */
  select: ((key: string) => void) | null;
};

const useChannelPanelStore = createStore<ChannelPanelState>(() => ({ open: false, shown: false, activeKey: null, select: null }));

export const toggleChannelPanel = () => useChannelPanelStore.setState((s) => (s.open ? { open: false } : { open: true, shown: true }));
/** 打开（已开着就不动；首页频道栏长按，频道标签和整行可能同时报长按，要幂等） */
export const openChannelPanel = () => useChannelPanelStore.setState({ open: true, shown: true });
export const closeChannelPanel = () => useChannelPanelStore.setState({ open: false });
/** 首页每次相关状态变了就同步一遍，面板里拿到的始终是最新的回调 */
export const setChannelPanelHandlers = (activeKey: string | null, select: (key: string) => void) => useChannelPanelStore.setState({ activeKey, select });

export const useChannelPanelOpen = () => useChannelPanelStore((s) => s.open);
export const useChannelPanelShown = () => useChannelPanelStore((s) => s.shown);
/** 收起动画放完；收起途中又打开了就还算在屏幕上 */
const panelDidDismiss = () => useChannelPanelStore.setState((s) => ({ shown: s.open }));

export function GlobalChannelPanel() {
  const open = useChannelPanelStore((s) => s.open);
  const activeKey = useChannelPanelStore((s) => s.activeKey);
  const select = useChannelPanelStore((s) => s.select);
  const { mine, setMine } = useHomeChannels();

  // 面板始终挂载（受控 visible）：TrueSheet 的收起动画要放完才卸载；下拉 / 点遮罩 / 返回键关闭时回调 onClose
  return (
    <ChannelPanel
      visible={open}
      mine={mine}
      activeKey={activeKey}
      onSelect={(key) => {
        closeChannelPanel();
        select?.(key);
      }}
      onChange={setMine}
      onClose={closeChannelPanel}
      onDidDismiss={panelDidDismiss}
    />
  );
}
