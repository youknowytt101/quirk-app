/**
 * AI 页的几页和各自的胶囊 / 卡片（2026-12-22 用户要求）。
 * 模式由右上角圆钮循环切换（MODES）：普通 → 私密 → 超管（只有超级管理员有）→ 普通。
 * 普通模式里标题栏中间切 提问 / 发帖（tab: true）；私密、超管各自一页，标题栏中间写名字。
 * 加一张发帖胶囊或超管卡片：在对应页的 items 里加一条，服务端 modules/assistant/assistant.ts 的 INTENTS 加同名模式，补文案。
 * 加一页：这里加一项，服务端 ASSISTANT_SPACES 加名字。
 * 原来还有一格 Build（占位，让 AI 做游戏和工具），2026-12-30 用户要求去掉，AI 页只留提问和发帖，别加回。
 * layout：questions = 案例问题（AssistantQuestions，点了填进输入框）；capsules = 左下角竖排的胶囊；cards = 两列卡片（带一句说明）；none = 什么都不放。
 */
import type { ReactNode } from 'react';

import { ArticleIcon, FolderPlusIcon, ScanSearchIcon, SendIcon } from '../../components/icons';
import { AddUserIcon, BlockedUserIcon, LinkIcon, TrashIcon } from '../../components/icons/SvgIcons';
import type { AssistantIntent, AssistantSpace } from '@quirk/data/state/assistantStore';

export type SpaceItem = {
  key: AssistantIntent;
  /** 文案 key */
  label: string;
  /** 卡片上的一句说明（layout cards 才画） */
  hint?: string;
  /** 选中后输入框的提示 */
  placeholder: string;
  Icon: (props: { size: number; color: string }) => ReactNode;
  /** 删东西的：图标用警示色 */
  destructive?: boolean;
};

export type SpaceDef = {
  key: AssistantSpace;
  label: string;
  /** 没有对话时标志下面的一句话 */
  hello: string;
  /** hello 下面的说明 */
  note?: string;
  placeholder: string;
  layout: 'questions' | 'capsules' | 'cards' | 'none';
  items: SpaceItem[];
  /** 普通模式标题栏中间的一格 */
  tab?: boolean;
};

export const SPACES: SpaceDef[] = [
  { key: 'ask', label: 'assistant.tabAsk', hello: 'assistant.helloAsk', placeholder: 'assistant.placeholder', layout: 'questions', items: [], tab: true },
  {
    key: 'post',
    label: 'assistant.tabPost',
    hello: 'assistant.helloPost',
    placeholder: 'assistant.placeholderPostPage',
    layout: 'capsules',
    tab: true,
    items: [
      { key: 'post', label: 'assistant.publishPost', placeholder: 'assistant.placeholderPost', Icon: SendIcon },
      { key: 'article', label: 'assistant.writeArticle', placeholder: 'assistant.placeholderArticle', Icon: ArticleIcon },
      { key: 'collection', label: 'assistant.newCollection', placeholder: 'assistant.placeholderCollection', Icon: FolderPlusIcon },
      { key: 'link', label: 'assistant.connectLink', placeholder: 'assistant.placeholderLink', Icon: LinkIcon },
    ],
  },
  {
    key: 'private',
    label: 'assistant.tabPrivate',
    hello: 'assistant.helloPrivate',
    note: 'assistant.privateNote',
    placeholder: 'assistant.placeholder',
    layout: 'none',
    items: [],
  },
  {
    key: 'admin',
    label: 'assistant.tabAdmin',
    hello: 'assistant.helloAdmin',
    placeholder: 'assistant.placeholderAdmin',
    layout: 'cards',
    items: [
      { key: 'collect', label: 'assistant.collect', hint: 'assistant.collectHint', placeholder: 'assistant.placeholderCollect', Icon: AddUserIcon },
      { key: 'lookup', label: 'assistant.lookup', hint: 'assistant.lookupHint', placeholder: 'assistant.placeholderLookup', Icon: ScanSearchIcon },
      {
        key: 'delete_posts',
        label: 'assistant.deletePosts',
        hint: 'assistant.deletePostsHint',
        placeholder: 'assistant.placeholderDeletePosts',
        Icon: TrashIcon,
        destructive: true,
      },
      {
        key: 'delete_account',
        label: 'assistant.deleteAccount',
        hint: 'assistant.deleteAccountHint',
        placeholder: 'assistant.placeholderDeleteAccount',
        Icon: BlockedUserIcon,
        destructive: true,
      },
    ],
  },
];

export const spaceDef = (key: AssistantSpace): SpaceDef => SPACES.find((s) => s.key === key) ?? SPACES[0]!;

/** 普通模式标题栏中间的几格 */
export const TAB_SPACES = SPACES.filter((s) => s.tab);

/** 右上角圆钮按一下去哪：普通（回到上次停的那格）→ 私密 → 超管 → 普通 */
export function nextModeSpace(space: AssistantSpace, lastTab: AssistantSpace, isAdmin: boolean): AssistantSpace {
  if (space === 'private') return isAdmin ? 'admin' : lastTab;
  return space === 'admin' ? lastTab : 'private';
}
