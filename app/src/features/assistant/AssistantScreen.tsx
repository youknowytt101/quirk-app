/**
 * 【本版新增，2026-12-17 用户要求】底栏中间格的 AI 页（标签 Assistant），参考版没有。排版参考同类产品内置 AI 助手的首页：
 * - 顶栏：左边三道杠（开侧边栏），右边「新对话」「额度」「历史」三个图标
 *   （2026-12-17 用户要求：原来的「新对话」换成额度，点开 AssistantUsageSheet 看今天用量，新对话挪到历史面板顶部；
 *   2026-12-18 用户要求：左边头像换成三道杠，新对话从历史面板挪回顶栏、放在额度左边）
 *   2026-12-21 用户要求：标题栏全透明（消息从下面滚过去），左边按钮是圆形、右边三个图标合成一个胶囊，都是毛玻璃底
 * - 没有对话时（欢迎页）：中间一个淡色的大标志（QuirkMark），底部一排可以横滑的功能卡片（创建图片 / 编辑图片 / 识别图片 / 语音对话）
 * - 有对话时：消息列表（AssistantMessageItem，新消息在下面，在底部时自动跟随、滚到顶加载更早的，规则见 useStickyList）
 * - 输入框：「随便问点什么」，左下 附件圆钮 + 模式药丸（默认 Auto；点开 AssistantModelSheet 选 Auto / 快速 / 深度思考和模型），
 *   右下 麦克风圆钮 + 发言圆钮（波形图标）；有字（或有附图）时换成发送圆钮，回答中换成停止圆钮；有每日上限时下面一行「今天还能问 N 次」
 *   输入框是毛玻璃（2026-12-21 用户要求）：消息列表铺满整屏、包在 BlurTargetView 里，标题栏按钮和输入框浮在它外面（见 GlassBackdrop）；
 *   列表上下按标题栏和底部浮层的实测高度留白。「今天还能问 N 次」因此挪进输入框里（底下会滚过文字）
 * - 往上翻离开底部后，输入框右上方出现「回到底部」圆钮，回到底部自己淡出（2026-12-21 用户要求）；发送时也滚回底部
 * 文字对话 2026-12-17 已接（docs/ASSISTANT_PLAN.md，状态在 @quirk/data/state/assistantStore）；语音还没接，点了提示即将上线。
 * 识图 / 生图 / 改图（第 3 批）：
 * - 附件圆钮 / 「识别图片」卡片：从相册选图（最多 ASSISTANT_IMAGES_MAX 张），输入框上面一排小图（可移除），和文字一起发
 * - 「创建图片」卡片：输入框进生图模式（上面一个「创建图片 ×」标签、占位换成「描述你想要的图片」），发出去生成一张图
 * - 「编辑图片」卡片：先选一张图再进改图模式；生成的图下面「编辑这张图」也进改图模式（沿用服务端那张，不用重新上传）
 * - 附图、生图要登录（游客点了弹登录）；生图没配（平台的和自带的都没有）时两张卡片置灰，点了提示「暂未开放」
 * - 点消息里的图看大图（ImageViewer）
 * 被拒的处理：次数用完（游客弹登录、免费用户弹开通 Pro）、平台接口没配（即将上线）、自带接口用不了、网络问题、图传不上去，
 * 都弹提示并把字和图放回输入框。
 * 键盘：react-native-keyboard-controller 的 KeyboardAvoidingView 顶起底部；键盘开着时收起底栏（tabBarStore.requestHide），输入框贴着键盘。
 * 游客也能用文字对话（每天限次，服务端另按 IP 合计）。
 * AI 操作（2026-12-17，docs/ASSISTANT_PLAN.md 第 9 节）：发帖页的胶囊、超管页的卡片，点了进对应模式
 * （输入框上面一个模式标签，发出去带 intent；发布可直接写文字，图片从附件选）。直接说话也行。AI 起草的操作在回答下面出卡片（AssistantActionCard），
 * 要登录（游客点了弹登录）。
 *
 * 2026-12-22 用户要求重做，上面和这里冲突的以这里为准：
 * - 右上角圆钮循环切换模式：普通（幽灵图标）→ 私密（幽灵，实心底）→ 超管（盾牌，实心底，只有超级管理员有）→ 普通
 * - 普通模式标题栏中间切两页（AssistantSpaceTabs，清单在 assistantSpaces）：提问（案例问题，AssistantQuestions）/ 发帖（胶囊）；
 *   私密、超管（卡片）中间写名字。私密对话不进历史，离开就删，聊过的先问一句（leavePrivate）。每页有自己的对话（assistantStore chats）和自己没发出去的字、图、模式（composers）
 * - 右上角三个图标搬进 AI 页自己的侧边栏（AssistantDrawerMenu），左上角三道杠和右滑带出来的都是它
 * - 语音对话卡片去掉
 * - 附件（同日第二次调整，参考同类 AI 助手的通行做法）：加号菜单只分「图从哪来」（拍照 / 相册）和「创建图片」，不先问要识别还是编辑；
 *   图加进来默认是问这张图，只有一张时旁边有「编辑图片」胶囊，点了进改图模式，点 × 退回问图、图还在。原来识别和编辑两项点开都是同一个相册
 * - 右下只有一个钮：空着是麦克风（语音还没接，提示即将上线），有字或有图换成发送，回答中换成停止。原来的发言钮和麦克风重复，去掉
 * - 标题栏中间的切换改成文字 + 滑动气泡（AssistantSpaceTabs）；有对话时标题栏下面垫一层渐变，免得字和滚过去的消息叠在一起
 * - 发帖、超管两页发消息要登录
 * - 提问 / 发帖 左右滑切换（useSpaceSwipe）；停在提问时右滑还是带出侧边栏
 */
import { useIsFocused } from '@react-navigation/native';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, Text, useWindowDimensions, View, type ViewInstance, type TextInputInstance } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { DraftThumb } from '../../components/DraftThumb';
import { ComposerIconButton, ComposerInput, SendButton } from '../../components/Composer';
import { CustomPressable } from '../../components/CustomPressable';
import { GlassBackdrop } from '../../components/GlassBackdrop';
import { ArrowDownIcon, BrushIcon, GhostIcon, ImagePlusIcon, MicIcon, RocketIcon, ShieldCheckIcon } from '../../components/icons';
import { CloseIcon } from '../../components/icons/AppIcons';
import { CameraIcon, CameraRollIcon, HamburgerIcon, PlusIcon } from '../../components/icons/SvgIcons';
import { QuirkMark } from '../../components/icons/QuirkMark';
import { SHEET_MENU_ICON_SIZE, SheetMenuModal } from '../../components/SheetMenu';
import type { AssistantImage, AssistantMessage } from '@quirk/data/queries/assistantQueries';
import { refreshCredits } from '@quirk/data/queries/creditQueries';
import { useIsSuperAdmin } from '@quirk/data/queries/superAdminQueries';
import {
  clearAssistantFailure,
  loadOlderAssistantMessages,
  refreshAssistantStatus,
  retryAssistantAnswer,
  sendAssistantMessage,
  setAssistantSpace,
  stopAssistant,
  useAssistantStore,
  type AssistantIntent,
  type AssistantSpace,
} from '@quirk/data/state/assistantStore';
import { useSessionStore } from '@quirk/data/state/session';
import { requireSignIn } from '../../navigation/requireSignIn';
import { useTabBarStore } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import {
  BAR_BLUR_REDUCTION,
  BAR_PILL_RADIUS,
  getBarReservedSpace,
  HEADER_CONTENT_HEIGHT,
  HEADER_CONTROL_SIZE,
  HEADER_HORIZONTAL_INSET,
  HEADER_ICON_SIZE,
} from '../../theme/barConstants';
import { ImageViewer } from '../../components/ImageViewer';
import { openAssistantDrawer, useDrawerSwipeTarget } from '../home/HomeDrawerLayout';
import { closeAssistantUsage, useAssistantPanelStore } from './assistantPanel';
import { AssistantQuestions } from './AssistantQuestions';
import { AssistantSpaceTabs } from './AssistantSpaceTabs';
import { nextModeSpace, spaceDef, TAB_SPACES, type SpaceItem } from './assistantSpaces';
import { HAS_CAMERA, pickImages, type ImageFrom } from './pickImages';
import { showAssistantFailure } from './showAssistantFailure';
import { AssistantUsageSheet } from './AssistantUsageSheet';
import { AssistantModelSheet, useAssistantModeLabel } from './AssistantModelSheet';
import { AssistantListContext } from './ExpandDown';
import { leavePrivate } from './leavePrivate';
import { useKeyboardOpen } from './useKeyboardOpen';
import { useSpaceSwipe } from './useSpaceSwipe';
import { useStickyList } from './useStickyList';
import { AssistantMessageItem } from './AssistantMessageItem';
import { MOTION_DURATION } from '../../theme/motion';

/**
 * 欢迎页中间的标志 + 一句话（2026-12-22 用户要求各页在同一处，不跳；2026-12-23 起滑动时跟着页走）：居中在「标题栏到最高那页的胶囊 / 卡片」之间，
 * 只看屏幕高度，不看当前页下面放了什么。WELCOME_BOTTOM = 输入框 + 四个竖排胶囊 / 两排卡片，不含底栏留白。标志按这块的高度缩放
 */
const WELCOME_BOTTOM = 320;
const MARK_MIN = 48;
const MARK_MAX = 104;
const MARK_RATIO = 0.27;
/** 那块上下本来就有空：盖进去这么多还不碍事 */
const WELCOME_SLACK = 60;
const CAPSULE_ICON_SIZE = 20;
const CARD_ICON_SIZE = 24;
const ROUND_BUTTON_SIZE = 40;
const ACTION_ICON_SIZE = 20;
/** 剩余次数少于这个才在输入框下面提示 */
const QUOTA_HINT_BELOW = 10;
/** 一条消息最多附几张图（同服务端 ASSISTANT_IMAGES_MAX） */
const MAX_IMAGES = 4;
/** 历史一页几条（同 fetchAssistantMessages）：打开时一次画完，才能直接停在最底下 */
const HISTORY_PAGE = 30;
/** 前面插入更早的消息时，看着的内容不动（原生） */
const MAINTAIN_POSITION = { minIndexForVisible: 0 };
/** 网页关掉浏览器自带的滚动锚定（见 useStickyList） */
const LIST_STYLE = Platform.select<object>({ web: { flex: 1, overflowAnchor: 'none' }, default: { flex: 1 } });
/**
 * 拖动列表时收起键盘。网页的 on-drag 是「只要滚动就收」，键盘弹出时列表自动跟到底也算，键盘刚弹出来就被收掉：
 * 网页改成手指真的在列表上划动才收
 */
const DISMISS_KEYBOARD_ON_DRAG = Platform.select<object>({
  web: { keyboardDismissMode: 'none', onTouchMove: () => Keyboard.dismiss() },
  default: { keyboardDismissMode: 'on-drag' },
});
/** 「回到底部」淡入淡出多久 */
const DOWN_BUTTON_FADE_MS = MOTION_DURATION.fast;

/** 欢迎页切换时淡入多久 */
const WELCOME_FADE_MS = MOTION_DURATION.slow;

/** useStickyList 从 UI 线程回调，不能把事件参数传进去 */
const loadOlder = () => void loadOlderAssistantMessages();

/** 生图模式：create = 创建图片；edit = 改图（drafts 或 reuse 里一张原图） */
type ImageMode = 'create' | 'edit' | null;
/** 从胶囊 / 卡片（assistantSpaces）进来（AI 操作，docs/ASSISTANT_PLAN.md 第 9 节） */
type Intent = AssistantIntent | null;
/** 「编辑这张图」：沿用服务端那条消息的图 */
type Reuse = { messageId: string; images: AssistantImage[] };
/** 一页里还没发出去的东西 */
type Composer = { text: string; drafts: AssistantImage[]; imageMode: ImageMode; reuse: Reuse | null; intent: Intent };
const emptyComposer: Composer = { text: '', drafts: [], imageMode: null, reuse: null, intent: null };
const emptyComposers: Record<AssistantSpace, Composer> = {
  ask: emptyComposer,
  post: emptyComposer,
  private: emptyComposer,
  admin: emptyComposer,
};

/**
 * 毛玻璃底：模糊 + 一层半透明底色（底色也让手势库认得这块，点空隙不会点到下面的消息，见 DynamicBar 文件头）。
 * floating：输入框，和下面的底栏同一种材质（surfaceGlass + 发丝边 + 阴影）；缺省是标题栏上的小圆钮，灰底没有边
 */
function GlassFill({ blurTarget, radius, floating = false }: { blurTarget: RefObject<ViewInstance | null>; radius: number; floating?: boolean }) {
  const { theme } = useUnistyles();
  return (
    <>
      <GlassBackdrop blurTarget={blurTarget} borderRadius={radius} blurReduction={floating ? BAR_BLUR_REDUCTION : undefined} />
      <View
        style={[
          styles.glassFill,
          floating ? styles.glassEdge : null,
          { borderRadius: radius, backgroundColor: floating ? theme.colors.surfaceGlass : theme.colors.surfaceGlassCard },
        ]}
      />
    </>
  );
}

export function AssistantScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const user = useSessionStore((s) => s.user);
  const focused = useIsFocused();
  const isAdmin = useIsSuperAdmin(focused);
  const space = useAssistantStore((s) => s.space);
  const def = spaceDef(space);
  /** 普通模式上次停在哪一格：从私密 / 超管回来还在那 */
  const lastTab = useRef<AssistantSpace>('ask');
  useEffect(() => {
    if (def.tab) lastTab.current = space;
  }, [def.tab, space]);
  const [composers, setComposers] = useState(emptyComposers);
  const { text, drafts, imageMode, reuse, intent } = composers[space];
  /** 改这一页没发出去的东西；选图回来时已经切到别的页，也写回原来那页 */
  const compose = useCallback(
    (patch: Partial<Composer> | ((cur: Composer) => Partial<Composer>)) =>
      setComposers((all) => ({ ...all, [space]: { ...all[space], ...(typeof patch === 'function' ? patch(all[space]) : patch) } })),
    [space],
  );
  const inputRef = useRef<TextInputInstance>(null);
  const keyboardOpen = useKeyboardOpen();
  const blurTargetRef = useRef<ViewInstance>(null);
  /** 底部浮层（功能卡片 + 输入框 + 底栏留白）的实测高度 */
  const [bottomHeight, setBottomHeight] = useState(0);
  /** 键盘以上这块的高度 */
  const [pageHeight, setPageHeight] = useState(0);
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  /** 输入框在底部浮层里的位置 */
  const [composerY, setComposerY] = useState(0);
  const inputTop = pageHeight - bottomHeight + composerY;
  const swipe = useSpaceSwipe({ space, width: windowWidth, inputTop, onChange: setAssistantSpace });
  // 同其他底栏主页面：停在最左一页时右滑带出侧边栏，别的页右滑回上一页
  useDrawerSwipeTarget('assistant', focused && swipe.isFirst, 'assistant');
  const usageOpen = useAssistantPanelStore((s) => s.usageOpen);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  const status = useAssistantStore((s) => s.status);
  const { conversationId, messages, streaming, opening, failure } = useAssistantStore((s) => s.chats[s.space]);
  const modeLabel = useAssistantModeLabel();
  const [modelSheetOpen, setModelSheetOpen] = useState(false);

  // 键盘开着时收起底栏，输入框直接贴着键盘（网页版靠可见视口判断，见 useKeyboardOpen.web.ts）
  useEffect(() => {
    if (keyboardOpen && focused) return useTabBarStore.getState().requestHide();
  }, [keyboardOpen, focused]);
  // 进页面拉一次额度现状（登录状态变了也重拉）
  useEffect(() => {
    if (!focused) return;
    void refreshAssistantStatus();
    void refreshCredits();
  }, [focused, user?.id]);
  // 换账号：草稿里的图和模式属于上一个身份
  useEffect(() => {
    setComposers((all) => {
      const next = { ...all };
      for (const key of Object.keys(all) as AssistantSpace[]) next[key] = { ...emptyComposer, text: all[key].text };
      return next;
    });
  }, [user?.id]);

  const comingSoon = useCallback(() => useToastStore.getState().showInfo({ text: t('assistant.comingSoon') }), [t]);

  // 开始前被拒：弹提示、把字和图放回输入框
  useEffect(() => {
    if (!failure) return;
    clearAssistantFailure(space);
    compose((cur) => ({
      text: cur.text || failure.text,
      drafts: cur.drafts.length > 0 ? cur.drafts : (failure.images ?? []),
      ...(failure.mode === 'image'
        ? { reuse: failure.reuse ?? cur.reuse, imageMode: failure.images?.length || failure.reuse ? 'edit' : 'create', intent: null }
        : failure.intent
          ? { intent: failure.intent }
          : null),
    }));
    showAssistantFailure(failure, t);
  }, [failure, t, compose, space]);

  /** 生图能不能用；不能用时提示（游客弹登录） */
  const imageReady = () => {
    if (!requireSignIn()) return false;
    if (status && !status.imageAvailable) {
      useToastStore.getState().showInfo({ text: t('assistant.imageUnavailable') });
      return false;
    }
    return true;
  };

  const focusInput = () => setTimeout(() => inputRef.current?.focus(), 50);

  /** 退出生图模式；自己加的图留着，回到问这张图 */
  const exitImageMode = () => compose({ imageMode: null, reuse: null });

  /** 加图：对话模式最多 MAX_IMAGES 张；生图模式里是换原图（创建图片时加了图就变成改图） */
  const attach = async (from: ImageFrom): Promise<boolean> => {
    if (!requireSignIn()) return false;
    if (imageMode) {
      const [one] = await pickImages(from, 1, t);
      if (!one) return false;
      compose({ reuse: null, drafts: [one], imageMode: 'edit' });
      return true;
    }
    const room = MAX_IMAGES - drafts.length;
    if (room <= 0) {
      useToastStore.getState().showInfo({ text: t('assistant.maxImages', { count: MAX_IMAGES }) });
      return false;
    }
    const picked = await pickImages(from, room, t);
    if (picked.length === 0) return false;
    compose((cur) => ({ drafts: [...cur.drafts, ...picked].slice(0, MAX_IMAGES) }));
    return true;
  };

  /** 取消选图、游客去登录了不弹键盘 */
  const addImages = async (from: ImageFrom) => {
    if (await attach(from)) focusInput();
  };

  /** 创建图片（菜单）/ 编辑已经加进来的那张（图旁边的胶囊） */
  const startImageMode = (mode: 'create' | 'edit') => {
    if (!imageReady()) return;
    compose({ intent: null, reuse: null, imageMode: mode });
    focusInput();
  };

  /** 点发帖胶囊 / 超管卡片：进这个模式 */
  const startIntent = (item: SpaceItem) => {
    if (!requireSignIn()) return;
    compose({ intent: item.key, imageMode: null, reuse: null, drafts: [] });
    focusInput();
  };

  /** 点案例问题：填进输入框，改好再发 */
  const pickQuestion = (question: string) => {
    compose({ text: question });
    focusInput();
  };

  /** 生成的图下面「编辑这张图」 */
  const editGenerated = useCallback(
    (message: AssistantMessage) => {
      if (!requireSignIn()) return;
      const st = useAssistantStore.getState().status;
      if (st && !st.imageAvailable) {
        useToastStore.getState().showInfo({ text: t('assistant.imageUnavailable') });
        return;
      }
      compose({ drafts: [], reuse: { messageId: message.id, images: message.images.slice(0, 1) }, imageMode: 'edit', intent: null });
      setTimeout(() => inputRef.current?.focus(), 50);
    },
    [t, compose],
  );

  const list = useStickyList({ opening, listKey: space, firstKey: messages[0]?.key, onNearStart: loadOlder });

  const hasText = text.trim().length > 0;
  const canSend = imageMode ? hasText : hasText || drafts.length > 0;

  const send = () => {
    if (!canSend || streaming || opening) return;
    // 发帖、超管要替用户做事，游客没有
    if ((space === 'post' || space === 'admin') && !requireSignIn()) return;
    if (status && !status.available && !status.ownProviderBroken && !imageMode) {
      comingSoon();
      return;
    }
    // 发出去就回到底部跟着看回答
    list.scrollToBottom();
    // 输入法还在组字时只改 value 清不掉（组字中的文字会被输入法写回去），先让原生框自己清空
    inputRef.current?.clear();
    if (imageMode) sendAssistantMessage(text, { mode: 'image', images: drafts.slice(0, 1), reuse });
    else sendAssistantMessage(text, { images: drafts, intent });
    compose(emptyComposer);
  };

  const inConversation = conversationId != null || messages.length > 0;
  // 只给游客写还能问几次；登录用户按积分算，余额在侧边栏和我的积分（2026-12-23）
  const remaining = status?.isGuest && status.chatLimit != null ? Math.max(0, status.chatLimit - status.chatUsed) : null;
  const shownImages = reuse?.images ?? drafts;
  const shownIntent = def.items.find((i) => i.key === intent);
  const placeholder =
    imageMode === 'create'
      ? t('assistant.placeholderCreateImage')
      : imageMode === 'edit'
        ? t('assistant.placeholderEditImage')
        : shownIntent
          ? t(shownIntent.placeholder)
          : drafts.length > 0
            ? t('assistant.placeholderAnalyze')
            : t(def.placeholder);

  /** 生图没开放（平台和自带接口都没配）就不列；没取到状态时先列着，点了再判 */
  const canMakeImage = space !== 'admin' && status?.imageAvailable !== false;
  /** 只加了一张图、没在做别的：可以改成编辑这张 */
  const canEditDraft = canMakeImage && !imageMode && !intent && drafts.length === 1;

  const removeDraft = (index: number) => {
    if (reuse) {
      // 改图的原图拿掉：回到创建图片
      compose({ reuse: null, imageMode: 'create' });
      return;
    }
    compose((cur) => ({ drafts: cur.drafts.filter((_, i) => i !== index), imageMode: cur.imageMode === 'edit' ? null : cur.imageMode }));
  };

  const switchMode = () => leavePrivate(() => setAssistantSpace(nextModeSpace(space, lastTab.current, isAdmin)), t);

  const topSpace = insets.top + HEADER_CONTENT_HEIGHT;
  const welcomeHeight = Math.max(0, windowHeight - topSpace - getBarReservedSpace(insets.bottom) - WELCOME_BOTTOM);
  const markSize = Math.min(MARK_MAX, Math.max(MARK_MIN, welcomeHeight * MARK_RATIO));
  /** 键盘弹起来、屏幕太矮，下面的东西顶上来盖住了：不画 */
  const welcomeCovered = pageHeight > 0 && topSpace + welcomeHeight > pageHeight - bottomHeight + WELCOME_SLACK;
  return (
    <AssistantListContext.Provider value={list.release}>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior="padding" style={styles.flex}>
          {/* 键盘弹出时外层加的是底部内边距，绝对定位的浮层不吃内边距：多套一层，浮层按这层的底边定位 */}
          <GestureDetector gesture={swipe.gesture} touchAction="pan-y" userSelect="auto">
            <View style={styles.flex} onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}>
              {/* 第三方组件不认 unistyles 样式，用普通对象；底色画在被模糊的内容里 */}
              <BlurTargetView ref={blurTargetRef} style={{ flex: 1, backgroundColor: theme.colors.surfacePage }}>
                {inConversation ? (
                  <Animated.View style={[styles.flex, swipe.contentStyle]}>
                    <Animated.FlatList
                      key={space}
                      ref={list.listRef}
                      data={messages}
                      keyExtractor={(m: AssistantMessage) => m.key}
                      renderItem={({ item, index }) => (
                        <AssistantMessageItem
                          message={item}
                          isLatest={index === messages.length - 1}
                          onRetry={retryAssistantAnswer}
                          onOpenImage={setViewerUri}
                          onEditImage={editGenerated}
                        />
                      )}
                      style={[LIST_STYLE, list.listStyle]}
                      contentContainerStyle={[styles.listContent, { paddingTop: topSpace + theme.spacing.md }]}
                      // 底部留白用一个占位块，不用内边距：网页只在内容区大小变了时才报高度变化，内边距变了不报，收起键盘后就不会跟到底
                      ListFooterComponent={<View style={{ height: bottomHeight }} />}
                      onScroll={list.onScroll}
                      scrollEventThrottle={16}
                      onContentSizeChange={list.onContentSizeChange}
                      onLayout={list.onLayout}
                      maintainVisibleContentPosition={MAINTAIN_POSITION}
                      initialNumToRender={HISTORY_PAGE}
                      keyboardShouldPersistTaps="handled"
                      {...DISMISS_KEYBOARD_ON_DRAG}
                      showsVerticalScrollIndicator={false}
                    />
                  </Animated.View>
                ) : welcomeCovered ? null : (
                  <View style={[styles.welcome, { top: topSpace, height: welcomeHeight }]} pointerEvents="none">
                    {/* 标志也跟着页走：划走时一起滑出淡掉，到新的一页重新淡入（2026-12-23 用户要求，原来停在原处不动） */}
                    <Animated.View style={swipe.contentStyle}>
                      <Animated.View key={space} entering={FadeIn.duration(WELCOME_FADE_MS)} style={styles.welcomeContent}>
                        <QuirkMark size={markSize} color={theme.colors.surfaceCard} />
                        <Text style={styles.hello}>{t(def.hello)}</Text>
                        {/* 说明不占高度，有没有它标志都在同一处 */}
                        {def.note ? <Text style={styles.note}>{t(def.note)}</Text> : null}
                      </Animated.View>
                    </Animated.View>
                  </View>
                )}
                {opening ? <Text style={[styles.loading, { top: topSpace }]}>{t('assistant.loading')}</Text> : null}
              </BlurTargetView>
              <View pointerEvents="box-none" onLayout={(e) => setBottomHeight(e.nativeEvent.layout.height)} style={styles.bottom}>
                {inConversation || imageMode || intent || drafts.length > 0 || def.layout === 'none' ? null : (
                  <Animated.View pointerEvents="box-none" style={swipe.contentStyle}>
                    <Animated.View key={space} pointerEvents="box-none" entering={FadeIn.duration(WELCOME_FADE_MS)}>
                      {def.layout === 'questions' ? (
                        <AssistantQuestions onPick={pickQuestion} />
                      ) : def.layout === 'capsules' ? (
                        <View pointerEvents="box-none" style={styles.capsules}>
                          {def.items.map((item) => (
                            <CustomPressable
                              key={item.key}
                              accessibilityRole="button"
                              accessibilityLabel={t(item.label)}
                              testID={`assistant.item.${item.key}`}
                              onPress={() => startIntent(item)}
                              style={styles.capsule}
                            >
                              <item.Icon size={CAPSULE_ICON_SIZE} color={theme.colors.textPrimary} />
                              <Text style={styles.capsuleLabel} numberOfLines={1}>
                                {t(item.label)}
                              </Text>
                            </CustomPressable>
                          ))}
                        </View>
                      ) : (
                        <View style={styles.cards}>
                          {def.items.map((item) => (
                            <CustomPressable
                              key={item.key}
                              accessibilityRole="button"
                              accessibilityLabel={t(item.label)}
                              testID={`assistant.item.${item.key}`}
                              onPress={() => startIntent(item)}
                              style={styles.card}
                            >
                              <item.Icon size={CARD_ICON_SIZE} color={item.destructive ? theme.colors.danger : theme.colors.textPrimary} />
                              <View style={styles.cardText}>
                                <Text style={styles.cardLabel} numberOfLines={1}>
                                  {t(item.label)}
                                </Text>
                                {item.hint ? (
                                  <Text style={styles.cardHint} numberOfLines={2}>
                                    {t(item.hint)}
                                  </Text>
                                ) : null}
                              </View>
                            </CustomPressable>
                          ))}
                        </View>
                      )}
                    </Animated.View>
                  </Animated.View>
                )}
                <View style={styles.composer} onLayout={(e) => setComposerY(e.nativeEvent.layout.y)}>
                  <GlassFill blurTarget={blurTargetRef} radius={theme.borderRadius.xl} floating />
                  {imageMode || intent || shownImages.length > 0 ? (
                    <View style={styles.attachRow}>
                      {!imageMode && intent ? (
                        <CustomPressable
                          accessibilityRole="button"
                          accessibilityLabel={t('assistant.exitMode')}
                          onPress={() => compose({ intent: null })}
                          style={styles.modeTag}
                        >
                          {shownIntent ? <shownIntent.Icon size={16} color={theme.colors.textPrimary} /> : null}
                          <Text style={styles.modeTagLabel}>{shownIntent ? t(shownIntent.label) : ''}</Text>
                          <CloseIcon size={16} color={theme.colors.textTertiary} />
                        </CustomPressable>
                      ) : null}
                      {imageMode ? (
                        <CustomPressable
                          accessibilityRole="button"
                          accessibilityLabel={t('assistant.exitImageMode')}
                          onPress={exitImageMode}
                          style={styles.modeTag}
                        >
                          {imageMode === 'create' ? (
                            <ImagePlusIcon size={16} color={theme.colors.textPrimary} />
                          ) : (
                            <BrushIcon size={16} color={theme.colors.textPrimary} />
                          )}
                          <Text style={styles.modeTagLabel}>{imageMode === 'create' ? t('assistant.createImage') : t('assistant.editImage')}</Text>
                          <CloseIcon size={16} color={theme.colors.textTertiary} />
                        </CustomPressable>
                      ) : null}
                      {shownImages.map((img, i) => (
                        <DraftThumb key={`${img.uri}-${i}`} uri={img.uri} accessibilityLabel={t('assistant.removeImage')} onRemove={() => removeDraft(i)} />
                      ))}
                      {canEditDraft ? (
                        <CustomPressable
                          accessibilityRole="button"
                          accessibilityLabel={t('assistant.editImage')}
                          testID="assistant.editDraft"
                          onPress={() => startImageMode('edit')}
                          style={styles.modeTag}
                        >
                          <BrushIcon size={16} color={theme.colors.textPrimary} />
                          <Text style={styles.modeTagLabel}>{t('assistant.editImage')}</Text>
                        </CustomPressable>
                      ) : null}
                    </View>
                  ) : null}
                  <ComposerInput
                    ref={inputRef}
                    value={text}
                    onChangeText={(next) => compose({ text: next })}
                    placeholder={placeholder}
                    style={styles.input}
                    maxLength={8000}
                  />
                  <View style={styles.composerActions}>
                    <ComposerIconButton
                      testID="assistant.attach"
                      accessibilityLabel={t('assistant.attach')}
                      onPress={() => setAttachMenuOpen(true)}
                      Icon={<PlusIcon size={ACTION_ICON_SIZE} color={theme.colors.textPrimary} />}
                    />
                    {imageMode ? null : (
                      <CustomPressable
                        accessibilityRole="button"
                        accessibilityLabel={t('assistant.model')}
                        onPress={() => (status && !status.available && !status.ownProviderBroken ? comingSoon() : setModelSheetOpen(true))}
                        style={[styles.modelPill, styles.modelPillShrink]}
                      >
                        <RocketIcon size={ACTION_ICON_SIZE} color={theme.colors.textPrimary} />
                        <Text style={[styles.modelLabel, styles.modelLabelShrink]} numberOfLines={1}>
                          {modeLabel}
                        </Text>
                      </CustomPressable>
                    )}
                    <View style={styles.flex} />
                    {streaming ? (
                      <SendButton ready={false} stop accessibilityLabel={t('assistant.stop')} onPress={() => stopAssistant()} />
                    ) : canSend ? (
                      <SendButton ready testID="assistant.send" accessibilityLabel={t('assistant.send')} onPress={send} />
                    ) : (
                      <ComposerIconButton
                        testID="assistant.mic"
                        accessibilityLabel={t('assistant.voiceInput')}
                        onPress={comingSoon}
                        Icon={<MicIcon size={ACTION_ICON_SIZE} color={theme.colors.textPrimary} />}
                      />
                    )}
                  </View>
                  {remaining != null && remaining < QUOTA_HINT_BELOW ? (
                    <Text style={styles.quota}>{t('assistant.quotaLeft', { count: remaining })}</Text>
                  ) : null}
                </View>
                {/* 底栏留白用占位块，不用内边距：网页上只改内边距不会报高度变化（同列表底部的占位块） */}
                <View pointerEvents="none" style={{ height: keyboardOpen ? theme.spacing.xs : getBarReservedSpace(insets.bottom) + theme.spacing.xs }} />
              </View>
              {inConversation && list.away ? (
                <Animated.View
                  entering={FadeIn.duration(DOWN_BUTTON_FADE_MS)}
                  exiting={FadeOut.duration(DOWN_BUTTON_FADE_MS)}
                  style={[styles.downButton, { bottom: bottomHeight + theme.spacing.sm }]}
                >
                  <CustomPressable
                    accessibilityRole="button"
                    accessibilityLabel={t('assistant.scrollToBottom')}
                    onPress={() => list.scrollToBottom()}
                    hitSlop={4}
                    style={styles.headerButton}
                  >
                    <GlassFill blurTarget={blurTargetRef} radius={BAR_PILL_RADIUS} />
                    <ArrowDownIcon size={ACTION_ICON_SIZE} color={theme.colors.textPrimary} />
                  </CustomPressable>
                </Animated.View>
              ) : null}
            </View>
          </GestureDetector>
        </KeyboardAvoidingView>
        {inConversation && def.tab ? (
          <LinearGradient
            pointerEvents="none"
            colors={[theme.colors.surfacePage, theme.colors.surfacePage, `${theme.colors.surfacePage}00`]}
            locations={[0, 0.7, 1]}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: topSpace + theme.spacing.lg }}
          />
        ) : null}
        <View pointerEvents="box-none" style={[styles.header, { top: insets.top }]}>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('assistant.openMenu')}
            onPress={openAssistantDrawer}
            hitSlop={4}
            style={styles.headerButton}
          >
            <GlassFill blurTarget={blurTargetRef} radius={BAR_PILL_RADIUS} />
            <HamburgerIcon size={HEADER_ICON_SIZE} color={theme.colors.textPrimary} />
          </CustomPressable>
          <View pointerEvents="box-none" style={styles.headerCenter}>
            {def.tab ? (
              <AssistantSpaceTabs spaces={TAB_SPACES} value={space} onChange={setAssistantSpace} />
            ) : (
              <View style={styles.modeTitle}>
                <GlassFill blurTarget={blurTargetRef} radius={BAR_PILL_RADIUS} />
                <Text style={styles.modeTitleLabel}>{t(def.label)}</Text>
              </View>
            )}
          </View>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('assistant.switchMode')}
            accessibilityValue={{ text: t(def.tab ? 'assistant.modeNormal' : def.label) }}
            testID="assistant.mode"
            onPress={switchMode}
            hitSlop={4}
            style={[styles.headerButton, def.tab ? null : styles.headerButtonOn]}
          >
            {def.tab ? <GlassFill blurTarget={blurTargetRef} radius={BAR_PILL_RADIUS} /> : null}
            {space === 'admin' ? (
              <ShieldCheckIcon size={HEADER_ICON_SIZE} color={theme.colors.onAction} />
            ) : (
              <GhostIcon size={HEADER_ICON_SIZE} color={def.tab ? theme.colors.textPrimary : theme.colors.onAction} />
            )}
          </CustomPressable>
        </View>
        <AssistantUsageSheet visible={usageOpen} onClose={closeAssistantUsage} />
        <SheetMenuModal
          visible={attachMenuOpen}
          onClose={() => setAttachMenuOpen(false)}
          awaitDismiss
          groups={[
            [
              ...(HAS_CAMERA
                ? [
                    {
                      key: 'camera',
                      label: t('assistant.takePhoto'),
                      icon: <CameraIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
                      onPress: () => void addImages('camera'),
                    },
                  ]
                : []),
              {
                key: 'library',
                label: t('assistant.choosePhotos'),
                icon: <CameraRollIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
                onPress: () => void addImages('library'),
              },
            ],
            // 已经加了图就不列：要改图点图旁边的「编辑图片」
            canMakeImage && !imageMode && drafts.length === 0
              ? [
                  {
                    key: 'create',
                    label: t('assistant.createImage'),
                    icon: <ImagePlusIcon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
                    onPress: () => startImageMode('create'),
                  },
                ]
              : [],
          ]}
        />
        <AssistantModelSheet visible={modelSheetOpen} onClose={() => setModelSheetOpen(false)} />
        <ImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
      </View>
    </AssistantListContext.Provider>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  flex: { flex: 1 },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: { width: HEADER_CONTROL_SIZE, height: HEADER_CONTROL_SIZE, borderRadius: BAR_PILL_RADIUS, alignItems: 'center', justifyContent: 'center' },
  // 私密 / 超管：实心底，一眼看得出不在普通模式
  headerButtonOn: { backgroundColor: theme.colors.actionPrimary },
  modeTitle: { height: HEADER_CONTROL_SIZE, paddingHorizontal: theme.spacing.md, borderRadius: BAR_PILL_RADIUS, justifyContent: 'center' },
  modeTitleLabel: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  // 中间那块按整个标题栏居中，不受两边按钮影响
  headerCenter: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  glassFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  glassEdge: { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  downButton: { position: 'absolute', right: theme.spacing.md },
  welcome: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  welcomeContent: { alignItems: 'center', gap: theme.spacing.md },
  note: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    position: 'absolute',
    top: '100%',
    alignSelf: 'center',
    width: 300,
    marginTop: theme.spacing.xxs,
  },
  hello: { ...theme.typography.headline2, color: theme.colors.textPrimary, textAlign: 'center' },
  listContent: { paddingHorizontal: theme.spacing.md, gap: theme.spacing.lg },
  loading: {
    position: 'absolute',
    left: 0,
    right: 0,
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    paddingVertical: theme.spacing.md,
  },
  // 竖着排在左下角（2026-12-22 用户要求）
  capsules: { alignItems: 'flex-start', paddingHorizontal: theme.spacing.md, gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  capsule: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCard,
  },
  capsuleLabel: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm },
  // 两列：基准宽过三分之一，一行放不下第三张
  card: {
    flexGrow: 1,
    flexBasis: '40%',
    padding: theme.spacing.sm,
    gap: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
  },
  cardText: { gap: theme.spacing.xxxs },
  cardLabel: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  cardHint: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  composer: {
    marginHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.borderRadius.xl,
    boxShadow: theme.shadows.floating,
  },
  attachRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    paddingBottom: theme.spacing.xs,
  },
  modeTag: {
    height: 32,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSheetCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  modeTagLabel: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  // 网页的输入框元素默认不定位，会被绝对定位的毛玻璃盖住：抬到上面
  input: { position: 'relative', zIndex: 1, paddingHorizontal: theme.spacing.xs },
  composerActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginTop: theme.spacing.xs },
  modelPill: {
    height: ROUND_BUTTON_SIZE,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSheetCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  // 模型名可能很长：药丸可以缩，字截断
  modelPillShrink: { flexShrink: 1 },
  modelLabel: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  modelLabelShrink: { flexShrink: 1 },
  quota: { ...theme.typography.subtext2, color: theme.colors.textTertiary, textAlign: 'center', paddingTop: theme.spacing.xs },
}));
