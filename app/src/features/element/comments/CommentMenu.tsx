/**
 * 一条评论的菜单（本版自有，2026-12-22 用户要求对照 X / TikTok 重做；之前是长按弹的对话框）：回复 / 复制 / 举报（别人的）/ 删除（自己的，或自己帖子下面的）。
 * 点「…」或长按评论打开；帖子页和评论面板各挂一个，开关在 useCommentComposer 的 menuFor。
 * 评论配图点开的大图也挂在这里（viewingImage）。
 */
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { repositories } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';
import { ImageViewer } from '../../../components/ImageViewer';
import { CopyIcon, FlagIcon } from '../../../components/icons';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { TrashIcon } from '../../../components/icons/SvgIcons';
import { SheetMenuModal } from '../../../components/SheetMenu';
import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { errorText } from './commentFormat';
import type { CommentComposer, CommentsData } from './useCommentComposer';

const ICON = 24;

export function CommentMenu({ data, composer, overlay }: { data: CommentsData; composer: CommentComposer; overlay?: boolean }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const myId = useSessionStore((s) => s.user?.id);
  const { menuFor: comment, menuOpen, closeCommentMenu, startReply } = composer;
  const { showSuccess, showError } = useToastStore.getState();
  const viewer = <ImageViewer uri={composer.viewingImage} onClose={() => composer.setViewingImage(null)} />;
  if (comment == null) return viewer;

  const report = () => {
    if (!ensureSignedIn()) return;
    repositories.comments
      .reportComment(comment.id)
      .then(() => showSuccess({ text: t('comments.reported') }))
      .catch(() => showError({ text: t('errors.pleaseTryAgain') }));
  };
  const remove = () =>
    void data.remove(comment).then((err) => {
      if (err) showError({ text: errorText(err, t, t('errors.pleaseTryAgain')) });
    });
  const color = theme.colors.textPrimary;
  return (
    <>
      {viewer}
      <SheetMenuModal
        visible={menuOpen}
        onClose={closeCommentMenu}
        awaitDismiss
        overlay={overlay}
        groups={[
          [
            { key: 'reply', label: t('comments.reply'), icon: <ChatTabIcon size={ICON} color={color} />, onPress: () => startReply(comment) },
            ...(comment.body
              ? [
                  {
                    key: 'copy',
                    label: t('assistant.copy'),
                    icon: <CopyIcon size={ICON} color={color} />,
                    onPress: () => void Clipboard.setStringAsync(comment.body).then(() => showSuccess({ text: t('assistant.copied') })),
                  },
                ]
              : []),
          ],
          [
            ...(comment.authorId !== myId
              ? [{ key: 'report', label: t('comments.report'), icon: <FlagIcon size={ICON} color={color} />, onPress: report }]
              : []),
            ...(comment.canDelete
              ? [
                  {
                    key: 'delete',
                    label: t('comments.delete'),
                    icon: <TrashIcon size={ICON} color={theme.colors.danger} />,
                    destructive: true,
                    confirm: { title: t('comments.deleteTitle'), description: t('comments.deleteMessage'), actionLabel: t('comments.delete') },
                    onPress: remove,
                  },
                ]
              : []),
          ],
        ].filter((group) => group.length > 0)}
      />
    </>
  );
}
