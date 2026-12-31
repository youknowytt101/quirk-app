/**
 * 信息流的评论弹窗（2026-12-22 用户要求：点卡片上的评论按钮直接弹出评论区，不进帖子页）。
 * 任何列表调 openCommentSheet(帖子的元素 id)（shared/timeline/commentSheetStore）；首页、主页、搜索页、帖子页各挂一个 CommentSheetHost，只有聚焦的那页弹。
 */
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef } from 'react';

import { pushProfile } from '../../../navigation/pushProfile';
import { useCommentSheetStore } from '../../shared/timeline/commentSheetStore';
import { CommentSheet } from './CommentSheet';

const close = () => useCommentSheetStore.setState({ elementId: null });

export function CommentSheetHost() {
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const elementId = useCommentSheetStore((s) => (isFocused ? s.elementId : null));
  // 开着面板时跳走了（推送、弹登录）：清掉，回来不自己再弹
  useEffect(() => {
    if (isFocused) return close;
  }, [isFocused]);
  // 收起动画里还要画着刚才那条的评论
  const shown = useRef('');
  if (elementId != null) shown.current = elementId;
  if (!shown.current) return null;
  return (
    <CommentSheet visible={elementId != null} onClose={close} commentElementId={shown.current} onOpenProfile={(userId) => pushProfile(navigation, userId)} />
  );
}
