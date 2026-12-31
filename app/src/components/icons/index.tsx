/** 图标路径原样取自参考版里打包的 lucide-react-native（m2135 等）。 */
import { createLucideIcon } from './createLucideIcon';

export const ArrowLeft = createLucideIcon('ArrowLeft', [
  ['path', { d: 'm12 19-7-7 7-7' }],
  ['path', { d: 'M19 12H5' }],
]);

/** m2156 UserRound（TabBarProfileIcon 无头像时的占位） */
export const UserRound = createLucideIcon('UserRound', [
  ['circle', { cx: '12', cy: '8', r: '5' }],
  ['path', { d: 'M20 21a8 8 0 0 0-16 0' }],
]);

/** m2142 ChevronDown（m2134 导出名 ChevronDownIcon，账户页国家字段右侧） */
export const ArrowDownIcon = createLucideIcon('ArrowDown', [
  ['path', { d: 'M12 5v14' }],
  ['path', { d: 'm19 12-7 7-7-7' }],
]);
export const ChevronDownIcon = createLucideIcon('ChevronDown', [['path', { d: 'm6 9 6 6 6-6' }]]);

/** m2154 TriangleAlert（m2134 导出名 AlertTriangle，改密码页的错误提示） */
export const AlertTriangle = createLucideIcon('TriangleAlert', [
  ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' }],
  ['path', { d: 'M12 9v4' }],
  ['path', { d: 'M12 17h.01' }],
]);

/** lucide Smartphone（首页侧边栏「iOS 下载」，2026-12-16） */
export const SmartphoneIcon = createLucideIcon('Smartphone', [
  ['rect', { width: '14', height: '20', x: '5', y: '2', rx: '2', ry: '2' }],
  ['path', { d: 'M12 18h.01' }],
]);

/** lucide CircleArrowDown（首页侧边栏「APK 下载」，2026-12-16） */
export const CircleArrowDownIcon = createLucideIcon('CircleArrowDown', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M12 8v8' }],
  ['path', { d: 'm8 12 4 4 4-4' }],
]);

/** m2144 Download（元素菜单 Save to camera roll） */
export const DownloadIcon = createLucideIcon('Download', [
  ['path', { d: 'M12 15V3' }],
  ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
  ['path', { d: 'm7 10 5 5 5-5' }],
]);

/** m2145 Flag（元素菜单 Report） */
export const FlagIcon = createLucideIcon('Flag', [
  [
    'path',
    {
      d: 'M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528',
    },
  ],
]);

export type { LucideProps } from './createLucideIcon';

/**
 * m2146 Globe（m2134 导出名 GlobeIcon）：参考版底栏「探索」标签用的地球图标（m3167 _temp2，只传 color / size，没有 focused 实心态）。
 * 本版 2026-11-28 用户要求：底栏 Club 标签改用它，替掉 m2098 ShopIcon；2026-12-16 起底栏探索标签（Discover）用它。
 */
export const GlobeIcon = createLucideIcon('Globe', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20' }],
  ['path', { d: 'M2 12h20' }],
]);

/** m2152 Lock（内容过滤页 explicit 未满 18 岁时标题旁的锁，size 14、surfaceInverted） */
/** lucide ArrowUpRight（元素页 metaRow 来源箭头 m2689 SourceLabel、链接元素 m2453 sourceArrow；原先放在已删除的 m2691 ShopButton 文件里） */
export const ArrowUpRight = createLucideIcon('ArrowUpRight', [
  ['path', { d: 'M7 7h10v10' }],
  ['path', { d: 'M7 17 17 7' }],
]);

export const Lock = createLucideIcon('Lock', [
  ['rect', { width: '18', height: '11', x: '3', y: '11', rx: '2', ry: '2' }],
  ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }],
]);

/** 【本版新增】lucide LockOpen（付费收藏集整理态底栏「设为免费」） */
export const LockOpen = createLucideIcon('LockOpen', [
  ['rect', { width: '18', height: '11', x: '3', y: '11', rx: '2', ry: '2' }],
  ['path', { d: 'M7 11V7a5 5 0 0 1 9.9-1' }],
]);

/** 【本版新增】lucide Heart（元素评论点赞，2026-11-27）；实心用 fill 同色 */
export const HeartIcon = createLucideIcon('Heart', [
  ['path', { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' }],
]);

/** 【本版新增】lucide LayoutList（首页侧边栏「首页样式」，2026-12-17） */
export const LayoutListIcon = createLucideIcon('LayoutList', [
  ['rect', { x: '3', y: '3', width: '7', height: '7', rx: '1' }],
  ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1' }],
  ['path', { d: 'M14 4h7' }],
  ['path', { d: 'M14 9h7' }],
  ['path', { d: 'M14 15h7' }],
  ['path', { d: 'M14 20h7' }],
]);

/** 【本版新增】lucide LayoutDashboard（首页侧边栏「首页样式」里的瀑布流，2026-12-18） */
export const LayoutDashboardIcon = createLucideIcon('LayoutDashboard', [
  ['rect', { x: '3', y: '3', width: '7', height: '9', rx: '1' }],
  ['rect', { x: '14', y: '3', width: '7', height: '5', rx: '1' }],
  ['rect', { x: '14', y: '12', width: '7', height: '9', rx: '1' }],
  ['rect', { x: '3', y: '16', width: '7', height: '5', rx: '1' }],
]);

/** 【本版新增】lucide Rows3（首页侧边栏「首页样式」里的时间线，2026-12-18） */
export const Rows3Icon = createLucideIcon('Rows3', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }],
  ['path', { d: 'M21 9H3' }],
  ['path', { d: 'M21 15H3' }],
]);

/** 【本版新增】lucide Newspaper（AI 页「写文章」，2026-12-22） */
export const ArticleIcon = createLucideIcon('Newspaper', [
  ['path', { d: 'M15 18h-5' }],
  ['path', { d: 'M18 14h-8' }],
  ['path', { d: 'M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2' }],
  ['rect', { width: '8', height: '4', x: '10', y: '6', rx: '1' }],
]);

/** 【本版新增】lucide Columns3（主页「帖子」三列样式，2026-12-22） */
export const Columns3Icon = createLucideIcon('Columns3', [
  ['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }],
  ['path', { d: 'M9 3v18' }],
  ['path', { d: 'M15 3v18' }],
]);

/** 【本版新增】lucide Images（主页「帖子」标签，2026-12-22） */
export const ImagesIcon = createLucideIcon('Images', [
  ['path', { d: 'M18 22H4a2 2 0 0 1-2-2V6' }],
  ['path', { d: 'm22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18' }],
  ['circle', { cx: '12', cy: '8', r: '2' }],
  ['rect', { width: '16', height: '16', x: '6', y: '2', rx: '2' }],
]);

/** 【本版新增】lucide Folder（主页「合集」标签，2026-12-22） */
export const FolderIcon = createLucideIcon('Folder', [
  ['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }],
]);

/** 【本版新增】lucide Image（评论输入框加图片，2026-12-22） */
export const ImageIcon = createLucideIcon('Image', [
  ['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }],
  ['circle', { cx: '9', cy: '9', r: '2' }],
  ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }],
]);

/** 【本版新增】lucide Maximize2 / Minimize2（评论输入框放大 / 还原，2026-12-22） */
export const ExpandIcon = createLucideIcon('Maximize2', [
  ['path', { d: 'M15 3h6v6' }],
  ['path', { d: 'm21 3-7 7' }],
  ['path', { d: 'm3 21 7-7' }],
  ['path', { d: 'M9 21H3v-6' }],
]);
export const ShrinkIcon = createLucideIcon('Minimize2', [
  ['path', { d: 'm14 10 7-7' }],
  ['path', { d: 'M20 10h-6V4' }],
  ['path', { d: 'm3 21 7-7' }],
  ['path', { d: 'M4 14h6v6' }],
]);

/** 【本版新增】lucide Reply（评论输入框「回复谁」，2026-12-22） */
export const ReplyIcon = createLucideIcon('Reply', [
  ['path', { d: 'M20 18v-2a4 4 0 0 0-4-4H4' }],
  ['path', { d: 'm9 17-5-5 5-5' }],
]);

/** 【本版新增】lucide ArrowUpLeft（搜索联想：把这个词填进搜索框，2026-12-22） */
export const ArrowUpLeftIcon = createLucideIcon('ArrowUpLeft', [
  ['path', { d: 'M7 17V7h10' }],
  ['path', { d: 'M17 17 7 7' }],
]);

/** 【本版新增】lucide ArrowUp（评论发送按钮，2026-11-27） */
export const ArrowUpIcon = createLucideIcon('ArrowUp', [
  ['path', { d: 'm5 12 7-7 7 7' }],
  ['path', { d: 'M12 19V5' }],
]);

/** 【本版新增】lucide Bookmark（元素互动面板「收藏」，2026-11-28）；已收藏用 fill 同色 */
export const BookmarkIcon = createLucideIcon('Bookmark', [['path', { d: 'm19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z' }]]);

/** 【本版新增】lucide Frame（首页侧边栏「画布」，2026-12-22）：原来的六圆点标志是实心的，和其他线框图标不一套 */
export const FrameIcon = createLucideIcon('Frame', [
  ['path', { d: 'M22 6H2' }],
  ['path', { d: 'M22 18H2' }],
  ['path', { d: 'M6 2v20' }],
  ['path', { d: 'M18 2v20' }],
]);

/** 【本版新增】lucide ChartColumn（首页侧边栏「我的数据」，2026-11-28） */
export const ChartIcon = createLucideIcon('ChartColumn', [
  ['path', { d: 'M3 3v16a2 2 0 0 0 2 2h16' }],
  ['path', { d: 'M18 17V9' }],
  ['path', { d: 'M13 17V5' }],
  ['path', { d: 'M8 17v-3' }],
]);

/** 【本版新增】lucide Crown（首页侧边栏「Quirk Pro」，2026-11-28） */
export const CrownIcon = createLucideIcon('Crown', [
  [
    'path',
    {
      d: 'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z',
    },
  ],
  ['path', { d: 'M5 21h14' }],
]);

/** 【本版新增】lucide Zap / Layers / CalendarClock（加量包，2026-12-23） */
export const ZapIcon = createLucideIcon('Zap', [
  [
    'path',
    {
      d: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
    },
  ],
]);
export const LayersIcon = createLucideIcon('Layers', [
  ['path', { d: 'm12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z' }],
  ['path', { d: 'm22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65' }],
  ['path', { d: 'm22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65' }],
]);
export const CalendarClockIcon = createLucideIcon('CalendarClock', [
  ['path', { d: 'M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5' }],
  ['path', { d: 'M16 2v4' }],
  ['path', { d: 'M8 2v4' }],
  ['path', { d: 'M3 10h5' }],
  ['path', { d: 'M17.5 17.5 16 16.3V14' }],
  ['circle', { cx: '16', cy: '16', r: '6' }],
]);

/** 积分的唯一图标（自绘，2026-12-24 用户从候选里选的双圈币：圆圈 + C）：打赏、转账、侧边栏、套餐页、设置页都用它，要换只改这里 */
export const CreditsIcon = createLucideIcon('Credits', [
  ['circle', { cx: '12', cy: '12', r: '9.5' }],
  ['path', { d: 'M15 9.2a4.2 4.2 0 1 0 0 5.6' }],
]);

/** 【本版新增】lucide Lightbulb / Box（积分和套餐页，2026-12-23） */
export const LightbulbIcon = createLucideIcon('Lightbulb', [
  ['path', { d: 'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5' }],
  ['path', { d: 'M9 18h6' }],
  ['path', { d: 'M10 22h4' }],
]);
export const BoxIcon = createLucideIcon('Box', [
  ['path', { d: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z' }],
  ['path', { d: 'm3.3 7 8.7 5 8.7-5' }],
  ['path', { d: 'M12 22V12' }],
]);

/** 【本版新增】lucide Terminal（命令行提交游戏，2026-12-27） */
export const TerminalIcon = createLucideIcon('Terminal', [
  ['path', { d: 'm4 17 6-6-6-6' }],
  ['path', { d: 'M12 19h8' }],
]);

/** 【本版新增】lucide History（首页侧边栏「浏览历史」，2026-11-28） */
export const HistoryIcon = createLucideIcon('History', [
  ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
  ['path', { d: 'M3 3v5h5' }],
  ['path', { d: 'M12 7v5l4 2' }],
]);

/** lucide Crop（图片编辑页「裁剪」工具，2026-11-29） */
export const CropIcon = createLucideIcon('Crop', [
  ['path', { d: 'M6 2v14a2 2 0 0 0 2 2h14' }],
  ['path', { d: 'M18 22V8a2 2 0 0 0-2-2H2' }],
]);

/** lucide Blend（图片编辑页「滤镜」工具，2026-11-29） */
export const BlendIcon = createLucideIcon('Blend', [
  ['circle', { cx: '9', cy: '9', r: '7' }],
  ['circle', { cx: '15', cy: '15', r: '7' }],
]);

/** lucide Ghost（AI 页右上角「私密对话」，2026-12-22） */
export const GhostIcon = createLucideIcon('Ghost', [
  ['path', { d: 'M9 10h.01' }],
  ['path', { d: 'M15 10h.01' }],
  ['path', { d: 'M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z' }],
]);

/** lucide ShieldCheck（AI 侧边栏「操作权限」、AI 页右上角超管模式，2026-12-22） */
export const ShieldCheckIcon = createLucideIcon('ShieldCheck', [
  [
    'path',
    {
      d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    },
  ],
  ['path', { d: 'm9 12 2 2 4-4' }],
]);

/** 【本版新增】lucide ShieldOff（社区成员菜单「取消版主」，2026-12-01） */
export const ShieldOffIcon = createLucideIcon('ShieldOff', [
  ['path', { d: 'm2 2 20 20' }],
  ['path', { d: 'M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.9-3.71' }],
  ['path', { d: 'M9.309 3.652A12.252 12.252 0 0 0 11.24 2.28a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1v7a9.784 9.784 0 0 1-.08 1.264' }],
]);

/** lucide BookOpen（游戏开发者后台「打包规范」入口） */
export const BookOpenIcon = createLucideIcon('BookOpen', [
  ['path', { d: 'M12 7v14' }],
  ['path', { d: 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z' }],
]);

/** lucide Users（探索页「社区」分类，2026-12-16） */
export const UsersIcon = createLucideIcon('Users', [
  ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
  ['circle', { cx: '9', cy: '7', r: '4' }],
  ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }],
  ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }],
]);

/** lucide Gamepad2（探索页「游廊」分类，2026-12-19） */
export const Gamepad2Icon = createLucideIcon('Gamepad2', [
  ['path', { d: 'M6 11h4' }],
  ['path', { d: 'M8 9v4' }],
  ['path', { d: 'M15 12h.01' }],
  ['path', { d: 'M18 10h.01' }],
  [
    'path',
    {
      d: 'M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z',
    },
  ],
]);

/** lucide Eye（漫画 / 游廊卡片封面上的浏览量，2026-12-19） */
export const EyeIcon = createLucideIcon('Eye', [
  ['path', { d: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0' }],
  ['circle', { cx: '12', cy: '12', r: '3' }],
]);

/** lucide Mic（AI 页输入框语音输入，2026-12-17） */
export const MicIcon = createLucideIcon('Mic', [
  ['path', { d: 'M12 19v3' }],
  ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }],
  ['rect', { x: '9', y: '2', width: '6', height: '13', rx: '3' }],
]);

/** 聊天输入栏（2026-12-24，照微信的布局）：语音、键盘是自绘的圆圈图形，和 lucide 的 Smile / CirclePlus 一样大 */
export const VoiceIcon = createLucideIcon('Voice', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M8.5 12h.01' }],
  ['path', { d: 'M11.25 9.5a4 4 0 0 1 0 5' }],
  ['path', { d: 'M14 7.5a7 7 0 0 1 0 9' }],
]);
export const KeyboardIcon = createLucideIcon('KeyboardRound', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M8 9h.01' }],
  ['path', { d: 'M12 9h.01' }],
  ['path', { d: 'M16 9h.01' }],
  ['path', { d: 'M8 12h.01' }],
  ['path', { d: 'M12 12h.01' }],
  ['path', { d: 'M16 12h.01' }],
  ['path', { d: 'M9 15.5h6' }],
]);
export const SmileIcon = createLucideIcon('Smile', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M8 14s1.5 2 4 2 4-2 4-2' }],
  ['path', { d: 'M9 9h.01' }],
  ['path', { d: 'M15 9h.01' }],
]);
export const CirclePlusIcon = createLucideIcon('CirclePlus', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M8 12h8' }],
  ['path', { d: 'M12 8v8' }],
]);
/** lucide Delete（表情面板的删除键） */
export const DeleteBackIcon = createLucideIcon('Delete', [
  ['path', { d: 'M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z' }],
  ['path', { d: 'm12 9 6 6' }],
  ['path', { d: 'm18 9-6 6' }],
]);

/** lucide Rocket（AI 页模型档位「Auto」，2026-12-17） */
export const RocketIcon = createLucideIcon('Rocket', [
  ['path', { d: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z' }],
  ['path', { d: 'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z' }],
  ['path', { d: 'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0' }],
  ['path', { d: 'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5' }],
]);

/** lucide ImagePlus（AI 页「创建图片」，2026-12-17） */
export const ImagePlusIcon = createLucideIcon('ImagePlus', [
  ['path', { d: 'M16 5h6' }],
  ['path', { d: 'M19 2v6' }],
  ['path', { d: 'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5' }],
  ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }],
  ['circle', { cx: '9', cy: '9', r: '2' }],
]);

/** lucide Brush（AI 页「编辑图片」，2026-12-17） */
export const BrushIcon = createLucideIcon('Brush', [
  ['path', { d: 'm11 10 3 3' }],
  ['path', { d: 'M6.5 21A3.5 3.5 0 1 0 3 17.5a2.62 2.62 0 0 1-.708 1.792A1 1 0 0 0 3 21z' }],
  ['path', { d: 'M9.969 17.031 21.378 5.624a1 1 0 0 0-3.002-3.002L6.967 14.031' }],
]);

/** lucide ScanSearch（AI 页「识别图片」，2026-12-17） */
export const ScanSearchIcon = createLucideIcon('ScanSearch', [
  ['path', { d: 'M3 7V5a2 2 0 0 1 2-2h2' }],
  ['path', { d: 'M17 3h2a2 2 0 0 1 2 2v2' }],
  ['path', { d: 'M21 17v2a2 2 0 0 1-2 2h-2' }],
  ['path', { d: 'M7 21H5a2 2 0 0 1-2-2v-2' }],
  ['circle', { cx: '12', cy: '12', r: '3' }],
  ['path', { d: 'm16 16-1.9-1.9' }],
]);

/** lucide SquarePen（AI 页右上角「新对话」，2026-12-17） */
export const SquarePenIcon = createLucideIcon('SquarePen', [
  ['path', { d: 'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' }],
  ['path', { d: 'M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z' }],
]);

/** lucide Copy（AI 页回答下面的复制，2026-12-17） */
export const CopyIcon = createLucideIcon('Copy', [
  ['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }],
  ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }],
]);

/** lucide Gauge（AI 页右上角「额度」，2026-12-17） */
export const GaugeIcon = createLucideIcon('Gauge', [
  ['path', { d: 'm12 14 4-4' }],
  ['path', { d: 'M3.34 19a10 10 0 1 1 17.32 0' }],
]);

/** lucide Send（AI 页「发布内容」卡片，2026-12-17） */
export const SendIcon = createLucideIcon('Send', [
  ['path', { d: 'M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z' }],
  ['path', { d: 'm21.854 2.147-10.94 10.939' }],
]);

/** lucide FolderPlus（AI 页「新建合集」卡片，2026-12-17） */
export const FolderPlusIcon = createLucideIcon('FolderPlus', [
  ['path', { d: 'M12 10v6' }],
  ['path', { d: 'M9 13h6' }],
  ['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }],
]);

/** lucide ThumbsUp / ThumbsDown（AI 回答下面的赞 / 踩，2026-12-18） */
export const ThumbsUpIcon = createLucideIcon('ThumbsUp', [
  ['path', { d: 'M7 10v12' }],
  [
    'path',
    {
      d: 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z',
    },
  ],
]);
export const ThumbsDownIcon = createLucideIcon('ThumbsDown', [
  ['path', { d: 'M17 14V2' }],
  [
    'path',
    {
      d: 'M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z',
    },
  ],
]);

/** lucide RotateCcw（AI 回答下面的「重新回答」，2026-12-18） */
export const RotateCcwIcon = createLucideIcon('RotateCcw', [
  ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
  ['path', { d: 'M3 3v5h5' }],
]);

/** lucide Check（复制后按钮短暂变成对勾，2026-12-18） */
export const CheckIcon = createLucideIcon('Check', [['path', { d: 'M20 6 9 17l-5-5' }]]);

/** lucide Wrench（探索页「工具」分类、开发者后台的工具，2026-12-20） */
export const WrenchIcon = createLucideIcon('Wrench', [
  [
    'path',
    {
      d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z',
    },
  ],
]);

/** lucide Upload（开发者后台传包，2026-12-20） */
export const UploadIcon = createLucideIcon('Upload', [
  ['path', { d: 'M12 3v12' }],
  ['path', { d: 'm17 8-5-5-5 5' }],
  ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
]);

// 页内标签栏（ExpandingIconTabBar，2026-12-23 各页统一成主页那种）：探索、当前趋势、热门、视频、游戏信息、排行榜
/** lucide Compass */
export const CompassIcon = createLucideIcon('Compass', [
  ['path', { d: 'm16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z' }],
  ['circle', { cx: '12', cy: '12', r: '10' }],
]);
/** lucide TrendingUp */
export const TrendingUpIcon = createLucideIcon('TrendingUp', [
  ['path', { d: 'M16 7h6v6' }],
  ['path', { d: 'm22 7-8.5 8.5-5-5L2 17' }],
]);
/** lucide Flame */
export const FlameIcon = createLucideIcon('Flame', [
  [
    'path',
    {
      d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z',
    },
  ],
]);
/** lucide Video */
export const VideoIcon = createLucideIcon('Video', [
  ['path', { d: 'm16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5' }],
  ['rect', { x: '2', y: '6', width: '14', height: '12', rx: '2' }],
]);
/** lucide Info */
export const InfoIcon = createLucideIcon('Info', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M12 16v-4' }],
  ['path', { d: 'M12 8h.01' }],
]);
/** lucide Trophy */
export const TrophyIcon = createLucideIcon('Trophy', [
  ['path', { d: 'M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978' }],
  ['path', { d: 'M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978' }],
  ['path', { d: 'M18 9h1.5a1 1 0 0 0 0-5H18' }],
  ['path', { d: 'M4 22h16' }],
  ['path', { d: 'M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z' }],
  ['path', { d: 'M6 9H4.5a1 1 0 0 1 0-5H6' }],
]);

/** 【本版新增】lucide SlidersHorizontal / CirclePlay（视频页菜单的「质量」「自动前进」，2026-12-24） */
export const SlidersIcon = createLucideIcon('SlidersHorizontal', [
  ['path', { d: 'M21 5h-7' }],
  ['path', { d: 'M10 5H3' }],
  ['path', { d: 'M21 12h-9' }],
  ['path', { d: 'M8 12H3' }],
  ['path', { d: 'M21 19h-5' }],
  ['path', { d: 'M12 19H3' }],
  ['path', { d: 'M14 3v4' }],
  ['path', { d: 'M8 10v4' }],
  ['path', { d: 'M16 17v4' }],
]);
export const CirclePlayIcon = createLucideIcon('CirclePlay', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'm10 8 6 4-6 4Z' }],
]);
