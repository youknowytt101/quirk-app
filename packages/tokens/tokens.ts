/**
 * 设计变量：颜色、文字、间距、圆角、阴影、动效的数值只在这里定义（2026-12-23 用户要求建唯一来源）。
 * 怎么选、每个组件用哪个见仓库根目录 DESIGN.md；改这里的值要同一次提交里改那份。
 *
 * - 页面经 `theme.colors / spacing / borderRadius / shadows / typography` 取（组装见 theme.ts）；
 *   不跟主题走的地方（固定深色页、纯逻辑文件）直接从这里引。
 * - 颜色按用途命名，不按深浅命名：同一个色值派两种用场就是两个名字（正文文字和实心按钮底现在同色，以后可以分开调）。
 * - 只有数值、不引任何平台库，单测和网页版也能用。
 * - 标了「过渡」的是已定合并、还没改到界面上的旧值，新代码不要用；合并完就删。
 */

/* ---------------------------------- 颜色 ---------------------------------- */

/** 不跟主题走：压在图片 / 视频上的、第三方品牌 */
export const fixedColors = {
  /** 压在图片、视频、彩色底上的字和图标 */
  onMedia: '#FFFFFF',
  /** 图片、视频、游戏的底 */
  mediaBackground: '#000000',
  /** 图片、视频上托住白字的半透明黑底 */
  mediaScrim: '#00000080',
  /** 微信品牌绿 */
  brandWechat: '#07C160',
} as const;

const lightColors = {
  /** 主要文字和图标 */
  textPrimary: '#0D0D0D',
  /** 次要文字、未选中的图标 */
  textSecondary: '#6E6A69',
  /** 说明、时间、计数、占位 */
  textTertiary: '#9A9796',
  /** 链接、可点的 #话题 / @用户名、「显示更多」 */
  textLink: '#008BFF',

  /** 主操作：实心按钮、选中块、指示条、勾选圆的底 */
  actionPrimary: '#0D0D0D',
  /** 主操作底上的字和图标 */
  onAction: '#FFFFFF',

  /** 危险操作、报错 */
  danger: '#BD3C1F',
  /** 成功 */
  success: '#009539',
  /** 未读点、未读数的底 */
  unread: '#2965F6',

  /** 页面底 */
  surfacePage: '#FFFFFF',
  /** 设置类分组页的底 */
  surfaceGroupedPage: '#F2F1F0',
  /** 登录、注册、找回密码这类页面的底：暖白，输入框是 surfaceSheet */
  surfacePaper: '#F7F5F3',
  /** 页面上的卡片、胶囊、输入框 */
  surfaceCard: '#F2F1F0',
  /** surfaceCard 面板上再放的卡片、输入框、选中行（侧边栏、AI 操作卡片）：反过来用白，不和面板同色 */
  surfaceCardInner: '#FFFFFF',
  /** 底部弹层，以及分组页上的卡片 */
  surfaceSheet: '#FFFFFF',
  /** 弹层里的卡片、输入框 */
  surfaceSheetCard: '#F2F1F0',
  /** 次要按钮、分段切换、卡片里的控件。半透明的暖灰：放在白底上正好是 surfaceCard 的 #F2F1F0，放在卡片上再深一档 */
  surfaceControl: '#2211000F',
  /** 开关关着、滑块和进度条的轨道：上面压着白色圆钮或要看出比例，比 surfaceControl 深 */
  surfaceTrack: '#78787833',
  /** 浮在内容上的毛玻璃（底栏、评论胶囊、AI 输入框）：垫在模糊上面的半透明底色 */
  surfaceGlass: '#FFFFFFC7',
  /** 内容从下面滚过去的小圆钮、小胶囊（AI 页标题栏）：同上，底色是 surfaceCard */
  surfaceGlassCard: '#F2F1F0C7',
  /** 弹层的毛玻璃：背后先压了一层遮罩，不够实就会发灰，所以比 surfaceGlass 实 */
  surfaceGlassSheet: '#FFFFFFE6',

  /** 分割线、控件描边 */
  border: '#0000001A',
  /** 弹层和侧边栏后面的遮罩 */
  scrim: '#00000066',

  ...fixedColors,
};

export type ThemeColors = Record<keyof typeof lightColors, string>;

const darkColors: ThemeColors = {
  textPrimary: '#FFFFFF',
  textSecondary: '#AEABAB',
  textTertiary: '#918F8F',
  textLink: '#008BFF',

  actionPrimary: '#FFFFFF',
  onAction: '#141414',

  danger: '#EF7759',
  success: '#009539',
  unread: '#316AF4',

  surfacePage: '#141414',
  surfaceGroupedPage: '#141414',
  surfacePaper: '#141414',
  surfaceCard: '#212020',
  surfaceCardInner: '#323131',
  surfaceSheet: '#212020',
  surfaceSheetCard: '#323131',
  surfaceControl: '#78787833',
  surfaceTrack: '#78787833',
  surfaceGlass: '#2120208C',
  surfaceGlassCard: '#2120208C',
  surfaceGlassSheet: '#212020B3',

  border: '#FFFFFF1A',
  scrim: '#00000066',

  ...fixedColors,
};

export const colors: { light: ThemeColors; dark: ThemeColors } = { light: lightColors, dark: darkColors };

/* ------------------------------- 间距、圆角、阴影 ------------------------------ */

export const spacing = {
  /** 名字和副标题这种紧贴的两行、控件内的微调 */
  xxxs: 2,
  xxs: 4,
  /** 小图标和旁边的字；角标、小标签的左右内距 */
  iconGap: 6,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxxl: 32,
  xxxxl: 48,
};

export const borderRadius = {
  /** 瀑布流格子、图表的柱子 */
  element: 3,
  /** 骨架条、小缩略图 */
  xxs: 4,
  xs: 8,
  /** 列表里的缩略图、选中底、小标签 */
  sm: 12,
  /** 内容卡片、帖子里的图片 / 视频、表单输入框、底部弹层顶角 */
  md: 16,
  lg: 20,
  /** 设置分组卡片、弹层里的分组卡片 */
  xl: 24,
  /** 居中对话框、毛玻璃弹窗 */
  xxl: 32,
  /** 按钮、胶囊、头像、圆点 */
  full: 9999,
};

export const shadows = {
  /** 浮起的小东西：提示条、滑块、浮在图上的按钮 */
  raised: '0 4px 22px rgba(0, 0, 0, 0.06)',
  /** 浮在内容上的大块：底栏、毛玻璃弹窗、悬浮输入框 */
  floating: '0 6px 44px 0 rgba(0, 0, 0, 0.15), 0 4px 8px 0 rgba(0, 0, 0, 0.03)',
};

/** 列表行头像、缩略图和大控件的边长 */
export const size = {
  lg: 40,
  xl: 56,
};

/* ---------------------------------- 文字 ---------------------------------- */

/**
 * 字号 / 行高 / 字距按 X 安卓端的十档阶梯（title1 ~ subtext3），字体换成 Inter：字宽、x 高和 X 自用字体接近，
 * 支持越南语和等宽数字，SIL OFL 许可。上伸 + 下伸 1.21 和换之前的字体一样，不会整体挪位置。
 *
 * 比 X 多出或不同的：
 * - bodyXLarge / bodyLarge / reading：短文字帖和大输入框、帖子正文、AI 长回答
 * - subtext1 行高 18（X 是 16）、subtext3 行高 14（X 是 12）：中文字面更高，照 X 会挤
 *
 * 字重只有 400 / 500 / 700 三种：标题 700；其余档位默认 400，要强调用同一档的 Medium / Bold。
 */
export const FONT_FAMILY = 'Inter';
const MONO_FAMILY = 'monospace';

type FontWeight = '400' | '500' | '700';

export type TypographyStyle = {
  fontFamily: string;
  fontWeight: FontWeight;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
};

const style = (fontSize: number, lineHeight: number, fontWeight: FontWeight, letterSpacing = 0): TypographyStyle => ({
  fontFamily: FONT_FAMILY,
  fontWeight,
  fontSize,
  lineHeight,
  letterSpacing,
});

export const typography = {
  /** 大标题：积分余额、套餐每月积分 */
  title1: style(34, 40, '700', -0.4),
  /** 整页标题、个人主页的名字、文章标题 */
  title3: style(26, 32, '700', -0.1),
  /** AI 回答里的一级标题 */
  title4: style(23, 28, '700', -0.05),
  /** 标签页大标题 */
  headline1: style(20, 24, '700'),
  /** 顶栏、弹窗、分区标题、空状态标题 */
  headline2: style(17, 20, '700'),

  /** 没配图的短文字帖、注册流程的大输入框 */
  bodyXLarge: style(23, 28, '400', -0.05),
  /** 帖子页正文、文章正文 */
  bodyLarge: style(17, 24, '400'),
  /** AI 回答：长段连续阅读 */
  reading: style(17, 28, '400'),
  /** 正文、评论、消息、弹窗说明 */
  body: style(15, 20, '400'),
  /** 菜单行、设置行、侧边栏行、输入框 */
  bodyMedium: style(15, 20, '500'),
  /** 用户名、卡片标题 */
  bodyBold: style(15, 20, '700'),

  /** 说明、次要信息 */
  subtext1: style(14, 18, '400'),
  /** 胶囊 */
  subtext1Medium: style(14, 18, '500'),
  /** 按钮 */
  subtext1Bold: style(14, 18, '700'),
  /** 时间、计数、注释 */
  subtext2: style(13, 16, '400', 0.2),
  subtext2Medium: style(13, 16, '500', 0.2),
  /** 角标、条款 */
  subtext3: style(11, 14, '400', 0.2),

  /** 代码块 */
  code: { ...style(14, 20, '400'), fontFamily: MONO_FAMILY },

  /** 段落里嵌的强调：只换字重，字号行高跟着段落 */
  medium: { fontWeight: '500' as FontWeight },
  bold: { fontWeight: '700' as FontWeight },
};

/* ---------------------------------- 动效 ---------------------------------- */

/**
 * 时长和弹簧（2026-12-22）。缓动曲线要引动画库，写在 app/src/theme/motion.ts，页面从那里引。
 *
 * 归并前参考版量到的值（留作出处，不再逐处照抄）：
 * - 居中对话框 进 140 / 出 100（m2778 DialogTsx1 / DialogTsx2），缩放弹簧就是下面的 dialog
 * - 贴底对话框 遮罩 160 / 120、面板 220 / 180（m3435 ContactsDataDisclosureDialog）
 * - 提示条 170 / 140（AppToastTsx1）；网格换位 265（m2459）；搜索框取消位 150（m2256 _closure0_slot9）；封面淡入 150
 * - 展开收起弹簧 275 / 1（collapsibleHeader、ClusterDescription），长按回弹 220 / 0.8（m2465 PressScaleContainer）
 * - 底栏 尺寸弹簧 stiffness 340 damping 30、内容切换 275、收起 100 / 露出 160（m1747）
 */
/** 时长（ms） */
export const MOTION_DURATION = {
  fast: 120,
  base: 200,
  slow: 300,
} as const;

/** 弹簧 */
export const MOTION_SPRING = {
  /** 默认：侧边栏、顶栏、底栏、展开收起、标签页松手吸附。不回弹 */
  settle: { duration: 275, dampingRatio: 1 },
  /** 只给被直接按住 / 选中的小东西：长按脉冲、画布历史缩略图、套餐选中。轻微回弹 */
  lively: { duration: 275, dampingRatio: 0.8 },
  /** 居中对话框内容的缩放；网页版按这组参数采样成关键帧（dialogMotion.web），所以写成物理参数 */
  dialog: { stiffness: 850, damping: 60, mass: 0.7, overshootClamping: true },
} as const;
