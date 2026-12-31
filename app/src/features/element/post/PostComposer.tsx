/**
 * 评论输入框，帖子页和评论面板共用（2026-12-24 用户要求面板里也用这个；inSheet：放在面板底部那一行，位置和键盘归原生面板管，不放大）。
 * 帖子页的样子（本版自有，2026-12-22 用户要求）：平时是悬浮在底部导航上面的一条毛玻璃胶囊；点了底部导航收起、键盘弹出，
 * 胶囊同时展开成圆角矩形，从上到下（同日用户要求照 X 重排，去掉原来那排表情）：
 * - 回复谁：回复图标 + 「回复 @名字」 + 原文一行；默认是这条帖子，点了某条评论就换成那条，× 换回帖子
 * - 头像 + 输入框（跟着内容长高），选好的配图在下面
 * - 加图片、放大（写长评论时铺满整页，再点还原）、剩余字数、发送
 *
 * - 展开程度只有一个量 progress：左右边距、高度、圆角、上下两行一起按它插值（放大另有一个 full）。头像和文字两种状态下位置不变，看着是同一个框长大
 * - 真的输入框一直挂着（收起时透明、点不到），所以点胶囊、点「回复」都是直接 focus()，键盘和展开同时开始
 * - 位置：贴着键盘上沿，键盘没盖到原来的位置就留在原地（外接键盘）；网页版没有键盘高度，展开时落到底部
 * - 收起：点外面 / 键盘收起 / 发送。草稿和配图留着，胶囊上显示草稿；什么都没写就把「回复谁」清掉
 * - 毛玻璃模糊的是 blurTarget（安卓要传，见 GlassBackdrop），这个组件要放在它外面
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Platform, Text, View, type ViewInstance } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { borderRadius, typography } from '@quirk/tokens/tokens';
import { COMMENT_MAX_LENGTH, type CommentUser } from '@quirk/data/models/comments';
import { DRAFT_THUMB_SIZE, DraftThumb } from '../../../components/DraftThumb';
import { ComposerIconButton, ComposerInput, SendButton } from '../../../components/Composer';
import { Avatar } from '../../../components/Avatar';
import { GlassBackdrop } from '../../../components/GlassBackdrop';
import { ExpandIcon, ImageIcon, ReplyIcon, ShrinkIcon } from '../../../components/icons';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { useTabBarStore } from '../../../state/tabBarStore';
import { BAR_BLUR_REDUCTION, BAR_HORIZONTAL_INSET, BAR_SHADOW, getBarReservedSpace } from '../../../theme/barConstants';
import { MOTION_SPRING } from '../../../theme/motion';
import type { CommentComposer } from '../comments/useCommentComposer';

const CAPSULE_HEIGHT = 48;
/** 胶囊和底部导航的间距 */
const CAPSULE_GAP = 8;
const OPEN_INSET = 8;
const OPEN_RADIUS = borderRadius.xl;
const AVATAR = 32;
const AVATAR_LEFT = (CAPSULE_HEIGHT - AVATAR) / 2;
const TEXT_LEFT = AVATAR_LEFT + AVATAR + 10;
const LINE_HEIGHT = typography.body.lineHeight;
const TEXT_PADDING = (CAPSULE_HEIGHT - LINE_HEIGHT) / 2;
/** 展开后输入区最高（约六行） */
const INPUT_MAX_HEIGHT = LINE_HEIGHT * 6 + TEXT_PADDING * 2;
const TOOLBAR_HEIGHT = 48;
const TARGET_HEIGHT = 60;
const IMAGE_ROW_HEIGHT = DRAFT_THUMB_SIZE + 8;
/** 剩这么多字才显示剩余字数 */
const COUNTER_FROM = 50;

/** 点按钮时不让输入框失焦（网页版按下就会失焦，框先收起来就点不到了） */
const KEEP_FOCUS = Platform.OS === 'web' ? { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } : null;

/** 面板里输入框占的高（收起 / 展开两个定值；动画过程中不逐帧报，列表不用跟着重画） */
export const composerHeight = (open: boolean, hasImage: boolean) =>
  open ? TARGET_HEIGHT + CAPSULE_HEIGHT + TOOLBAR_HEIGHT + (hasImage ? IMAGE_ROW_HEIGHT : 0) : CAPSULE_HEIGHT;

/** 列表底部要给导航和胶囊留的空白 */
export const composerReservedSpace = (bottomInset: number) => getBarReservedSpace(bottomInset) + CAPSULE_GAP + CAPSULE_HEIGHT;

type Props = {
  composer: CommentComposer;
  me: CommentUser | null;
  /** 没点某条评论时回复的就是帖子：作者名和正文 */
  post: { name: string; excerpt: string } | null;
  blurTarget: RefObject<ViewInstance | null>;
  /** 发出去了；isReply = 回复别人的 */
  onSent?: (isReply: boolean) => void;
  /** 放在面板底部（见文件头） */
  inSheet?: boolean;
  /** 没在回复某条评论时框里的提示，缺省是「发表评论」 */
  placeholder?: string;
  /** 展开 / 收起（面板按它给列表留白） */
  onOpenChange?: (open: boolean) => void;
};

export function PostComposer({ composer, me, post, blurTarget, onSent, inSheet = false, placeholder: basePlaceholder, onOpenChange }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { text, setText, replyTo, setReplyTo, inputRef, canSend, charsLeft, image } = composer;
  const [open, setOpen] = useState(false);
  /** 放大：输入区铺到顶栏下面 */
  const [full, setFull] = useState(false);
  const [areaHeight, setAreaHeight] = useState(0);
  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);

  // ---- 底部导航：展开时收起，页面失焦就放开 ----
  const requestHide = useTabBarStore((s) => s.requestHide);
  const isFocused = useIsFocused();
  useEffect(() => (open && isFocused && !inSheet ? requestHide() : undefined), [open, isFocused, inSheet, requestHide]);

  const close = () => inputRef.current?.blur();
  // 安卓按返回收键盘时输入框不失焦，跟着收起来；外接键盘没有收键盘这回事，返回键直接收起
  useEffect(() => {
    if (!open) return;
    const collapse = () => {
      inputRef.current?.blur();
      return true;
    };
    const subs = [Keyboard.addListener('keyboardDidHide', collapse), BackHandler.addEventListener('hardwareBackPress', collapse)];
    return () => subs.forEach((sub) => sub.remove());
  }, [open, inputRef]);
  const onBlur = () => {
    setOpen(false);
    // 去相册选图时收起来的，回来还是放大的样子
    if (!composer.isPickingImage()) setFull(false);
    composer.dropEmptyReply();
  };

  const send = () => {
    const isReply = replyTo != null;
    void composer.submit();
    close();
    onSent?.(isReply);
  };

  const replyName = replyTo ? (replyTo.author?.username ?? replyTo.author?.name ?? t('comments.deletedUser')) : null;
  const target = replyTo ? { name: replyName!, excerpt: replyTo.body.replace(/\s+/g, ' ').trim() || (replyTo.image ? t('comments.photo') : '') } : post;
  const hasTarget = target != null;
  const placeholder = replyName ? t('comments.replyPlaceholder', { name: replyName }) : (basePlaceholder ?? t('comments.placeholder'));

  // ---- 展开动画 ----
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withSpring(open ? 1 : 0, MOTION_SPRING.settle));
  }, [open, progress]);
  const fullness = useSharedValue(0);
  useEffect(() => {
    fullness.set(withSpring(full ? 1 : 0, MOTION_SPRING.settle));
  }, [full, fullness]);
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const restBottom = getBarReservedSpace(insets.bottom) + CAPSULE_GAP;
  const openBottom = Platform.OS === 'web' ? insets.bottom + OPEN_INSET : restBottom;
  const bottom = useDerivedValue(() => Math.max(interpolate(progress.get(), [0, 1], [restBottom, openBottom]), -keyboardHeight.get() + OPEN_INSET));
  const boxStyle = useAnimatedStyle(() => {
    const inset = interpolate(progress.get(), [0, 1], [BAR_HORIZONTAL_INSET, OPEN_INSET]);
    return inSheet ? { marginLeft: inset, marginRight: inset } : { left: inset, right: inset, bottom: bottom.get() };
  });
  // 收起时草稿有几行都压成一行高；放大时占满顶栏下面到键盘之间剩下的高度
  const fixedHeight = TARGET_HEIGHT + TOOLBAR_HEIGHT + (image ? IMAGE_ROW_HEIGHT : 0) + OPEN_INSET;
  const inputClipStyle = useAnimatedStyle(() => {
    const max = interpolate(progress.get(), [0, 1], [CAPSULE_HEIGHT, INPUT_MAX_HEIGHT]);
    const whole = Math.max(CAPSULE_HEIGHT, areaHeight - bottom.get() - fixedHeight);
    return {
      minHeight: interpolate(fullness.get(), [0, 1], [CAPSULE_HEIGHT, whole]),
      maxHeight: interpolate(fullness.get(), [0, 1], [max, whole]),
    };
  });
  const inputStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const capsuleTextStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  const toolbarStyle = useAnimatedStyle(() => ({ height: TOOLBAR_HEIGHT * progress.get(), opacity: progress.get() }));
  const targetStyle = useAnimatedStyle(() => ({ height: hasTarget ? TARGET_HEIGHT * progress.get() : 0, opacity: progress.get() }));

  const ExpandToggle = full ? ShrinkIcon : ExpandIcon;
  return (
    <>
      {inSheet ? null : <View style={styles.area} pointerEvents="none" onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)} />}
      {/* 要有底色（看不出来的一点点）：手势库在安卓上把没底色的容器当透明，点按会落到下面的内容上 */}
      {open && !inSheet ? (
        <Pressable style={styles.outside} accessibilityRole="button" accessibilityLabel={t('common.close', { defaultValue: 'Close' })} onPress={close} />
      ) : null}
      <Animated.View testID="post.composer" style={[styles.box, inSheet ? null : styles.floating, boxStyle]}>
        <GlassBackdrop blurTarget={blurTarget} borderRadius={OPEN_RADIUS} blurReduction={BAR_BLUR_REDUCTION} />
        <View style={[styles.fill, { backgroundColor: theme.colors.surfaceGlass }]} />
        <Animated.View
          style={[styles.targetClip, targetStyle]}
          pointerEvents={open ? 'auto' : 'none'}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          {...KEEP_FOCUS}
        >
          <View style={styles.target} testID="post.composer.target">
            <View style={styles.targetIcon}>
              <ReplyIcon size={20} color={theme.colors.textSecondary} />
            </View>
            <View style={styles.targetMain}>
              <Text style={styles.targetName} numberOfLines={1}>
                {t('comments.reply')} <Text style={styles.targetHandle}>{target?.name ? `@${target.name}` : ''}</Text>
              </Text>
              {target?.excerpt ? (
                <Text style={styles.targetExcerpt} numberOfLines={1}>
                  {target.excerpt}
                </Text>
              ) : null}
            </View>
            {replyTo ? (
              <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={() => setReplyTo(null)}>
                <CloseIcon size={16} color={theme.colors.textTertiary} />
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
        <View>
          <Animated.View
            style={[styles.inputClip, inputClipStyle]}
            pointerEvents={open ? 'auto' : 'none'}
            importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          >
            <Animated.View style={[full ? styles.grow : null, inputStyle]}>
              <ComposerInput
                ref={inputRef}
                testID="comments.input"
                style={[styles.input, full ? styles.inputFull : null]}
                value={text}
                onChangeText={setText}
                onFocus={() => setOpen(true)}
                onBlur={onBlur}
                placeholder={placeholder}
                maxLength={COMMENT_MAX_LENGTH * 2}
              />
            </Animated.View>
          </Animated.View>
          <View style={styles.avatar} pointerEvents="none">
            <Avatar source={me?.avatar ?? null} size="smallPlus" seed={me?.id} />
          </View>
          {/* 没聚焦时整个盖住输入框，点了用代码 focus()。不只是外观：面板 footer 里原生输入框一按下 JS 就收不到抬起，
              下一次点「发送」会被当成第二根手指取消掉（2026-11-27 模拟器实测） */}
          {open ? null : (
            <Pressable testID="post.composer.open" style={styles.capsule} accessibilityRole="button" accessibilityLabel={placeholder} onPress={composer.focus}>
              <Animated.Text style={[styles.capsuleText, text || image ? styles.draft : null, capsuleTextStyle]} numberOfLines={1}>
                {text.replace(/\s+/g, ' ').trim() || (image ? t('comments.photo') : placeholder)}
              </Animated.Text>
            </Pressable>
          )}
        </View>
        {open && image ? (
          <View style={styles.image} {...KEEP_FOCUS}>
            <DraftThumb uri={image.uri} onRemove={() => composer.setImage(null)} testID="comments.draftImage" />
          </View>
        ) : null}
        <Animated.View
          style={[styles.toolbar, toolbarStyle]}
          pointerEvents={open ? 'auto' : 'none'}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          {...KEEP_FOCUS}
        >
          <ComposerIconButton
            testID="comments.addImage"
            accessibilityLabel={t('comments.addPhoto')}
            onPress={() => void composer.pickImage()}
            Icon={<ImageIcon size={24} color={theme.colors.textPrimary} />}
          />
          {inSheet ? null : (
            <ComposerIconButton
              testID="post.composer.expand"
              accessibilityLabel={t(full ? 'comments.shrink' : 'comments.expand')}
              onPress={() => setFull((v) => !v)}
              Icon={<ExpandToggle size={20} color={theme.colors.textTertiary} />}
            />
          )}
          <View style={styles.grow} />
          {charsLeft <= COUNTER_FROM ? <Text style={[styles.counter, charsLeft < 0 ? styles.over : null]}>{charsLeft}</Text> : null}
          <SendButton testID="comments.send" ready={canSend} accessibilityLabel={t('comments.send')} onPress={send} />
        </Animated.View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  outside: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.01)' },
  box: { borderRadius: OPEN_RADIUS, boxShadow: BAR_SHADOW },
  floating: { position: 'absolute' },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: OPEN_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  area: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  targetClip: { overflow: 'hidden' },
  target: {
    height: TARGET_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingLeft: AVATAR_LEFT,
    paddingRight: theme.spacing.md,
    paddingTop: AVATAR_LEFT,
  },
  targetIcon: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSheetCard,
  },
  targetMain: { flex: 1, minWidth: 0 },
  targetName: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  targetHandle: { color: theme.colors.textLink },
  targetExcerpt: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  grow: { flex: 1 },
  image: { height: IMAGE_ROW_HEIGHT, paddingLeft: TEXT_LEFT },
  inputClip: { minHeight: CAPSULE_HEIGHT, overflow: 'hidden' },
  input: {
    minHeight: CAPSULE_HEIGHT,
    maxHeight: INPUT_MAX_HEIGHT,
    paddingLeft: TEXT_LEFT,
    paddingRight: theme.spacing.md,
    paddingTop: TEXT_PADDING,
    paddingBottom: TEXT_PADDING,
  },
  inputFull: { flex: 1, maxHeight: undefined },
  avatar: { position: 'absolute', left: AVATAR_LEFT, top: AVATAR_LEFT },
  capsule: { position: 'absolute', top: 0, left: 0, right: 0, height: CAPSULE_HEIGHT, justifyContent: 'center' },
  capsuleText: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    paddingLeft: TEXT_LEFT,
    paddingRight: theme.spacing.md,
  },
  draft: { color: theme.colors.textPrimary },
  toolbar: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.xxs },
  counter: { ...theme.typography.subtext2, color: theme.colors.textTertiary, fontVariant: ['tabular-nums'] },
  over: { color: theme.colors.danger },
}));
