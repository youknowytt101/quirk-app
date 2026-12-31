/**
 * 互动面板里的帖子标题 / 正文（2026-11-29，发布页填的，ElementTile.post）：标题加粗，正文里的 #话题 点了带词搜索（pushGlobalSearch），
 * #话题 画成 TopicChip 小标签（2026-12-05 用户要求和元素页描述的标签同一个样式；原来是蓝色粗体），
 * @用户名 点了进主页（只认服务端解析出来的 mentions，别的 @ 当普通文字）。没有帖子 / 都空时不显示，面板照旧显示 AI 简介。
 * 帖子发在社区里时（2026-11-30）最下面一行「来自 社区名」，点了进社区页。
 * 投票帖、引用帖（2026-12-04）2026-12-05 整个去掉。
 */
import { Fragment } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { typography } from '@quirk/tokens/tokens';
import type { ElementPostInfo } from '@quirk/data/models/post';
import { pushGlobalSearch } from '../../../state/globalSearchRequest';
import { TopicChip } from '../TopicChip';

/** 正文行高（行内话题标签按它定高度和下挪量） */

export function PostText({ post, onOpenProfile }: { post: ElementPostInfo; onOpenProfile: (userId: string) => void }) {
  const mentionByName = new Map(post.mentions.filter((m) => m.username).map((m) => [m.username!.toLowerCase(), m.userId]));
  const topics = new Set(post.topics);
  const parts = (post.body ?? '').split(/(#[^\s#@]+|@[A-Za-z0-9._]+)/g).filter((p) => p !== '');
  return (
    <View style={styles.root}>
      {post.title ? <Text style={styles.title}>{post.title}</Text> : null}
      {post.body ? (
        <Text style={styles.body}>
          {parts.map((part, i) => {
            // 话题末尾的标点不进标签（同服务端 parseTopics），接在标签后面当普通文字
            const tag = part.startsWith('#') ? part.replace(/[.,!?;:。，！？；：、)）\]」』]+$/u, '') : '';
            if (tag.length > 1 && topics.has(tag.slice(1).toLowerCase())) {
              return (
                <Fragment key={i}>
                  <TopicChip
                    inlineLineHeight={typography.body.lineHeight}
                    text={tag}
                    textStyle={styles.chipText}
                    onPress={() => pushGlobalSearch({ searchTerm: tag })}
                  />
                  {part.slice(tag.length)}
                </Fragment>
              );
            }
            const userId = part.startsWith('@') ? mentionByName.get(part.slice(1).replace(/\.+$/, '').toLowerCase()) : undefined;
            if (userId) {
              return (
                <Text key={i} style={styles.link} onPress={() => onOpenProfile(userId)}>
                  {part}
                </Text>
              );
            }
            return part;
          })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.xxs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  body: { ...theme.typography.body, color: theme.colors.textPrimary },
  // @用户：蓝色粗体（2026-12-03 用户要求，参考 X；和发帖页编辑器里同一个蓝，色板 blue500）。#话题 2026-12-05 起是 TopicChip
  link: { color: theme.colors.textLink, ...theme.typography.bold },
  // 行内小标签的字：跟正文同一档（body），颜色仍是 TopicChip 的 primary
  chipText: { ...theme.typography.body },
}));
