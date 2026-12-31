/**
 * 频道管理面板（2026-11-29，排版参考同类产品 / 参考组件；字号 / 尺寸 / 颜色用本版自己的 token，用户要求不照抄）：点频道栏右端加号打开。
 * 2026-11-29 同日用户要求：和发布（CreateFlow）那种弹窗页一个做法——SheetFrame（AppSheet / TrueSheet 原生底部面板），
 * 顶部一条留白，可下拉 / 点遮罩 / 返回键关掉；档位 [1]（顶到屏幕顶，只露出手机自带的顶部 UI），内容从顶往下排。
 * 先试过自己画的整屏弹层（SlideInDown + 遮罩），用户要求换成和发布弹窗同一套。
 * 从上到下（2026-11-29 同日用户要求重排）：
 * - 面板顶部居中一行标题「频道」（收起只靠下拉 / 点遮罩 / 返回键，原来右上那个向下箭头去掉了）
 * - 搜索框（components/SearchInput，高 SEARCH_BAR_HEIGHT 40）：按频道名筛已置顶的格子和频道广场；
 *   筛着时格子按筛后的下标摆、不让拖（order 是全量，拖会错位）。关掉面板清空关键字
 * - 「已置顶」+ 右边胶囊按钮「进入编辑 / 完成编辑」（原来是「我的频道」+「点击进入频道」小字，用户要求去掉小字）
 * - 格子：2 列（2026-11-30 用户要求，原来 4 列），高 CELL_HEIGHT 40，sheetElevated 实底；编辑中右上角删除角标。广场、关注（常驻，channels.ts FIXED_CHANNELS）固定：不显示角标、不能拖、别的也拖不到它们前面
 * 交互（同类产品同样）：平时点我的频道 = 进这个频道并收起；长按 = 进编辑并开始拖动；编辑中点（常驻以外的）= 删掉。
 * 拖动排序：每格按 order（共享值）里的位置摆，拖着的那格跟手，手指经过哪一格就把 order 里的顺序挪过去，松手写回。
 * 2026-11-30：格子板（拖动、搜索）抽成 PinBoardPanel；这里只剩频道的数据和规则（常驻）。标题行以下放进了滚动区。
 *
 * 频道广场（2026-12-04 用户要求，原名话题广场）：全部 #话题按热度排，每列最多 5 个、横向滑（TopicSquare）；
 * 没加的点了加进我的频道末尾，已加的点了直接进去。搜索框的关键字也筛这一区。
 * 2026-12-05 用户要求：面板标题「话题」改回「频道」；「推荐话题」区（官方频道删掉后去的地方）和官方频道一起去掉，
 * 已置顶下面直接是频道广场；删掉的 #话题回频道广场。常驻之外的都能删（原来至少留一个）。
 */
import { useTranslation } from 'react-i18next';

import { channelTitle, isFixedChannel, isTopicChannel, topicChannelKey, topicOfChannel } from './channels';
import { PinBoardPanel } from './PinBoardPanel';
import { TopicSquare } from './TopicSquare';
import { useTopicLabels } from './topicTranslationPrefs';

export function ChannelPanel({
  visible,
  mine,
  activeKey,
  onSelect,
  onChange,
  onClose,
  onDidDismiss,
}: {
  visible: boolean;
  mine: string[];
  /** 当前频道（文字标出来） */
  activeKey: string | null;
  onSelect: (key: string) => void;
  onChange: (next: string[]) => void;
  onClose: () => void;
  /** 面板完全收起 */
  onDidDismiss?: () => void;
}) {
  const { t } = useTranslation();
  // 热门关键词开着译文时已置顶的话题也显示译文（2026-12-15 用户要求）；热门关键词共用这一份，话题集合和分类栏相同时也是同一份请求
  const topicLabels = useTopicLabels(mine, visible);
  const remove = (key: string) => onChange(mine.filter((k) => k !== key));
  return (
    <PinBoardPanel
      visible={visible}
      onClose={onClose}
      onDidDismiss={onDidDismiss}
      title={t('home.channelPanel.title')}
      mine={mine}
      titleOf={(key) => channelTitle(key, t, topicLabels.label)}
      // 显示译文时原文也能搜到（同热门关键词）
      searchTextsOf={(key) => (isTopicChannel(key) ? [topicOfChannel(key)] : [])}
      isFixed={isFixedChannel}
      activeKey={activeKey}
      onSelect={onSelect}
      onRemove={remove}
      onReorder={onChange}
      renderExtra={(keyword) => (
        <TopicSquare
          visible={visible}
          keyword={keyword}
          mine={mine}
          topicLabels={topicLabels}
          onAdd={(topic) => onChange([...mine, topicChannelKey(topic)])}
          onSelect={(topic) => onSelect(topicChannelKey(topic))}
        />
      )}
    />
  );
}
