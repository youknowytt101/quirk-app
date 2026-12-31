/**
 * 评论的输入和长按菜单（本版自有；2026-12-22 从 ElementInteractionSheet.tsx 拆出来，互动面板和帖子页共用）：
 * 草稿、配图（2026-12-22 用户要求，一条一张）、回复谁、发送（失败放回原文）、哪条评论的菜单开着、正在看哪张大图（菜单和大图都画在 CommentMenu）。
 * 评论 / 回复 / 点赞 / 举报要登录（2026-12-13 游客浏览）：游客点了弹登录，登录后回来再点。
 */
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance } from 'react-native';

import { COMMENT_MAX_LENGTH, type CommentImageDraft, type ElementComment } from '@quirk/data/models/comments';
import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { errorText } from './commentFormat';
import type { useElementComments } from './useElementComments';

/** 从相册回来等窗口拿到焦点，太早 focus 安卓不弹键盘 */
const REFOCUS_DELAY_MS = 150;

export type CommentsData = ReturnType<typeof useElementComments>;
export type CommentComposer = ReturnType<typeof useCommentComposer>;

export function useCommentComposer(data: CommentsData) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ElementComment | null>(null);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  /** 点输入栏：没登录先弹登录 */
  const focus = () => {
    if (ensureSignedIn()) inputRef.current?.focus();
  };

  const startReply = (c: ElementComment) => {
    if (!ensureSignedIn()) return;
    setReplyTo(c);
    inputRef.current?.focus();
  };

  const [image, setImage] = useState<CommentImageDraft | null>(null);
  const picking = useRef(false);
  /** 从相册选一张；选完回到输入框接着写（开相册时键盘会收、输入框失焦） */
  const pickImage = async () => {
    if (picking.current || !ensureSignedIn()) return;
    picking.current = true;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
      const asset = result.canceled ? null : result.assets?.[0];
      if (asset) setImage({ uri: asset.uri, width: asset.width, height: asset.height });
    } catch {
      useToastStore.getState().showError({ text: t('errors.pickImageFailed') });
    }
    setTimeout(() => {
      picking.current = false;
      inputRef.current?.focus();
    }, REFOCUS_DELAY_MS);
  };

  const reset = () => {
    setReplyTo(null);
    setText('');
    setImage(null);
  };
  /** 输入框收起：什么都没写就不留「回复谁」（去相册选图不算） */
  const dropEmptyReply = () => {
    if (!picking.current && text.trim().length === 0 && image == null) setReplyTo(null);
  };

  const body = text.trim();
  /** 还能写多少字，负数 = 超了 */
  const charsLeft = COMMENT_MAX_LENGTH - [...body].length;
  // 评论还没取回来时不能发：帖子页这时还不知道评论记在组里哪一张上，列表回来也会盖掉刚插进去的这条
  const canSend = (body.length > 0 || image != null) && charsLeft >= 0 && !sending && !data.loading;

  const submit = async () => {
    if (!canSend || !ensureSignedIn()) return;
    const target = replyTo;
    setSending(true);
    reset();
    const err = await data.send(body, target, image);
    setSending(false);
    if (err) {
      setText((cur) => (cur ? cur : body));
      setReplyTo((cur) => cur ?? target);
      setImage((cur) => cur ?? image);
      useToastStore.getState().showError({ text: errorText(err, t, t('comments.sendFailed')) });
    }
  };

  // 关菜单时先留着这条评论，退场动画还要画它
  const [menu, setMenu] = useState<{ comment: ElementComment; open: boolean } | null>(null);
  const openCommentMenu = (comment: ElementComment) => {
    if (!comment.pending) setMenu({ comment, open: true });
  };
  const closeCommentMenu = () => setMenu((m) => m && { ...m, open: false });
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  return {
    text,
    setText,
    charsLeft,
    canSend,
    replyTo,
    setReplyTo,
    inputRef,
    focus,
    startReply,
    reset,
    dropEmptyReply,
    image,
    setImage,
    pickImage,
    isPickingImage: () => picking.current,
    submit,
    menuFor: menu?.comment ?? null,
    menuOpen: menu?.open === true,
    openCommentMenu,
    closeCommentMenu,
    viewingImage,
    setViewingImage,
  };
}
