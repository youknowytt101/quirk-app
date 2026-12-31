/**
 * 帖子页的 AI 面板（本版自有，2026-12-22 用户要求）：点右上角 AI 按钮从底部滑出一块毛玻璃，自动解析这条帖子，下面接着追问。
 *
 * - 最上面是「我发给 AI 的帖子」（SharedPost），下面接解析和对话
 * - 解析的状态由打开面板的那边拿着（usePostAi：帖子页、时间线「…」弹窗），收起再打开不重来；从三点菜单点问题进来的不先解析，直接答
 * - 追问走 AI 对话（assistantStore 的 sheet 这一格），第一句带上帖子（post），服务端把帖子和解析放进对话开头；算 AI 对话的次数，
 *   AI 页的历史里能接着聊。换一条帖子就开新对话
 * - 输入框是一条胶囊：左边 + 加图，右边语音（还没接，点了提示）；有字或有图时换成发送，回答中换成停止。解析还没出完不能发
 * - 解析从头看起，不跟着往下滚；发了问题才跟到底（useStickyList）
 */
import { SHEET_HALF } from '../../../theme/sheetHeights';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, View, type ViewInstance, type TextInputInstance } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { CommentUser } from '@quirk/data/models/comments';
import type { AssistantImage, AssistantMessage } from '@quirk/data/queries/assistantQueries';
import type { PostAnalysis as Analysis } from '@quirk/data/queries/usePostAnalysis';
import {
  clearAssistantFailure,
  newAssistantChat,
  refreshAssistantStatus,
  retryAssistantAnswer,
  sendAssistantMessage,
  stopAssistant,
  useAssistantStore,
} from '@quirk/data/state/assistantStore';
import { DraftThumb } from '../../../components/DraftThumb';
import { Composer, ComposerIconButton, SendButton } from '../../../components/Composer';
import { CustomPressable } from '../../../components/CustomPressable';
import { GlassSheet } from '../../../components/GlassSheet';
import { ImageViewer } from '../../../components/ImageViewer';
import { MicIcon } from '../../../components/icons';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { QuirkMark } from '../../../components/icons/QuirkMark';
import { CameraIcon, CameraRollIcon, PlusIcon } from '../../../components/icons/SvgIcons';
import { SHEET_MENU_ICON_SIZE, SheetMenuModal } from '../../../components/SheetMenu';
import { requireSignIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { AssistantMessageItem } from '../../assistant/AssistantMessageItem';
import { AssistantListContext } from '../../assistant/ExpandDown';
import { HAS_CAMERA, pickImages, type ImageFrom } from '../../assistant/pickImages';
import { showAssistantFailure } from '../../assistant/showAssistantFailure';
import { useStickyList } from '../../assistant/useStickyList';
import { PostAnalysis } from './PostAnalysis';
import { PostAskPills } from './PostAskPills';
import { SharedPost, type SharedPostContent } from './SharedPost';

const ICON = 20;
/** 一条消息最多附几张图（同服务端 ASSISTANT_IMAGES_MAX） */
const MAX_IMAGES = 4;
/** 文字滚到标题栏、快捷提问旁边时渐渐淡掉，不在边上硬切：安卓用滚动视图自带的边缘淡出，网页用遮罩 */
const EDGE_FADE = 28;
const FADE_MASK = `linear-gradient(to bottom, transparent, #000 ${EDGE_FADE}px, #000 calc(100% - ${EDGE_FADE}px), transparent)`;
const LIST_STYLE = Platform.select<object>({ web: { flex: 1, maskImage: FADE_MASK, WebkitMaskImage: FADE_MASK }, default: { flex: 1 } });
const noop = () => undefined;

/** sheet 这一格现在聊的是哪条帖子（几个帖子页叠着时共用一格） */
let chatPostId: string | null = null;
function claimChat(elementId: string) {
  if (chatPostId === elementId) return;
  chatPostId = elementId;
  newAssistantChat('sheet');
}

/** 就这条帖子问一句 */
export function askAboutPost(elementId: string, lang: string, text: string, images: AssistantImage[] = []) {
  claimChat(elementId);
  sendAssistantMessage(text, { slot: 'sheet', images, post: { elementId, lang } });
}

type Props = {
  visible: boolean;
  onClose: () => void;
  elementId: string;
  lang: string;
  analysis: Analysis & { retry: () => void };
  blurTarget: RefObject<ViewInstance | null>;
  me: CommentUser | null;
  post: SharedPostContent;
};

export function PostAiSheet(props: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const header = (
    <View style={styles.header}>
      <QuirkMark size={ICON} color={theme.colors.textPrimary} outline strokeWidth={2} />
      <Text style={styles.title}>{t('postAnalysis.title')}</Text>
      <CustomPressable testID="post.ai.close" accessibilityRole="button" accessibilityLabel={t('a11y.close')} hitSlop={8} onPress={props.onClose}>
        <CloseIcon size={24} color={theme.colors.textPrimary} />
      </CustomPressable>
    </View>
  );
  return (
    <GlassSheet visible={props.visible} onClose={props.onClose} blurTarget={props.blurTarget} fill={SHEET_HALF} header={header} testID="post.ai">
      <Conversation {...props} />
    </GlassSheet>
  );
}

/** 面板收起后卸载：没发出去的字不留 */
function Conversation({ elementId, lang, analysis, me, post }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { messages, streaming, failure } = useAssistantStore((s) => s.chats.sheet);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<AssistantImage[]>([]);
  const [attachOpen, setAttachOpen] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const inputRef = useRef<TextInputInstance>(null);

  // 上面又开过别的帖子的面板，回来时这一格已经是别人的：重新开始
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) return;
    claimChat(elementId);
    void refreshAssistantStatus();
  }, [isFocused, elementId]);

  useEffect(() => {
    if (!failure) return;
    clearAssistantFailure('sheet');
    setText((cur) => cur || failure.text);
    setDrafts((cur) => (cur.length > 0 ? cur : (failure.images ?? [])));
    showAssistantFailure(failure, t);
  }, [failure, t]);

  const list = useStickyList({ opening: false, listKey: elementId, firstKey: messages[0]?.key, onNearStart: noop });
  const { release, scrollToBottom } = list;
  const startAtTop = useRef(messages.length === 0);
  useEffect(() => {
    if (startAtTop.current) release();
  }, [release]);

  const busy = streaming || analysis.status === 'loading';
  const canSend = text.trim().length > 0 || drafts.length > 0;
  const ask = (question: string, images: AssistantImage[] = []) => {
    if (busy || !requireSignIn()) return;
    scrollToBottom();
    askAboutPost(elementId, lang, question, images);
  };
  const send = () => {
    if (!canSend || busy) return;
    if (!requireSignIn()) return;
    // 输入法还在组字时只改 value 清不掉，先让原生框自己清空（同 AI 页）
    inputRef.current?.clear();
    ask(text, drafts);
    setText('');
    setDrafts([]);
  };
  const addImages = async (from: ImageFrom) => {
    if (!requireSignIn()) return;
    const room = MAX_IMAGES - drafts.length;
    if (room <= 0) return useToastStore.getState().showInfo({ text: t('assistant.maxImages', { count: MAX_IMAGES }) });
    const picked = await pickImages(from, room, t);
    if (picked.length > 0) setDrafts((cur) => [...cur, ...picked].slice(0, MAX_IMAGES));
  };

  const renderItem = useCallback(
    ({ item, index }: { item: AssistantMessage; index: number }) => (
      <View style={styles.message}>
        <AssistantMessageItem
          message={item}
          isLatest={index === messages.length - 1}
          onRetry={retryAssistantAnswer}
          onOpenImage={setViewerUri}
          onEditImage={noop}
        />
      </View>
    ),
    [messages.length],
  );

  return (
    <AssistantListContext.Provider value={release}>
      <Animated.FlatList
        ref={list.listRef}
        data={messages}
        keyExtractor={(m: AssistantMessage) => m.key}
        renderItem={renderItem}
        style={[LIST_STYLE, list.listStyle]}
        fadingEdgeLength={EDGE_FADE}
        ListHeaderComponent={
          <View>
            <SharedPost me={me} post={post} />
            <PostAnalysis elementId={elementId} lang={lang} analysis={analysis} />
          </View>
        }
        ListFooterComponent={<View style={styles.listEnd} />}
        onScroll={list.onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={list.onContentSizeChange}
        onLayout={list.onLayout}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
      {messages.length === 0 && !busy ? <PostAskPills onAsk={(question) => ask(question)} /> : null}
      <Composer
        ref={inputRef}
        testID="post.ai.input"
        onSheet
        style={styles.composer}
        value={text}
        onChangeText={setText}
        placeholder={t('postAnalysis.placeholder')}
        maxLength={8000}
        above={
          drafts.length > 0 ? (
            <View style={styles.drafts}>
              {drafts.map((image, i) => (
                <DraftThumb
                  key={`${image.uri}-${i}`}
                  uri={image.uri}
                  accessibilityLabel={t('assistant.removeImage')}
                  onRemove={() => setDrafts((cur) => cur.filter((_, n) => n !== i))}
                />
              ))}
            </View>
          ) : null
        }
        leading={
          <ComposerIconButton
            testID="post.ai.attach"
            accessibilityLabel={t('assistant.attach')}
            onPress={() => setAttachOpen(true)}
            Icon={<PlusIcon size={ICON} color={theme.colors.textPrimary} />}
          />
        }
        trailing={
          streaming ? (
            <SendButton testID="post.ai.stop" ready={false} stop accessibilityLabel={t('assistant.stop')} onPress={() => stopAssistant('sheet')} />
          ) : canSend ? (
            <SendButton testID="post.ai.send" ready={!busy} accessibilityLabel={t('assistant.send')} onPress={send} />
          ) : (
            <ComposerIconButton
              testID="post.ai.mic"
              accessibilityLabel={t('assistant.voiceInput')}
              onPress={() => useToastStore.getState().showInfo({ text: t('assistant.comingSoon') })}
              Icon={<MicIcon size={ICON} color={theme.colors.textPrimary} />}
            />
          )
        }
      />
      <SheetMenuModal
        visible={attachOpen}
        onClose={() => setAttachOpen(false)}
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
        ]}
      />
      <ImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
    </AssistantListContext.Provider>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
  },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, flex: 1 },
  message: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md },
  listEnd: { height: theme.spacing.xl },
  composer: { margin: theme.spacing.xs },
  drafts: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.sm, paddingTop: theme.spacing.sm },
}));
