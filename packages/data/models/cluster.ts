/**
 * 合集详情的数据模型（m3262 UserClusterScreen / m3278 UserClusterHeader）。
 */
import type { ImageSource } from './content';

export type ClusterDetails = {
  id: string;
  name: string;
  /** 合集作者的用户名（副标题 "@owner · N elements"） */
  ownerUsername: string;
  ownerId: string;
  elementCount: number;
  /**
   * 作者头像（页头头像行、分享卡片）。参考版是协作者列表（作者在前），本版去掉协作者（2026-11-18 用户要求）后只留作者
   */
  ownerAvatar: ImageSource | null;
  /** 当前用户能不能改这个合集（只有作者；自己的合集才有 Organize / Add） */
  canEdit: boolean;
  /** 合集描述（编辑页，m2315 useEditCluster） */
  description: string;
  isPrivate: boolean;
  /** 父合集是私密的：子合集不能改成公开（原 isPrivacyLocked） */
  isPrivacyLocked: boolean;
  isPinned: boolean;
  cover: ImageSource | null;
  /** 作者是认证主页（m3278 PremiumText hasVerifiedProfile ← owner.verifiedProfile；KI-46）。没给当作否 */
  ownerVerified?: boolean;
  /** 当前用户已关注这个合集（原 cluster.isFollowed；只对非作者显示关注按钮） */
  isFollowed?: boolean;
  /** 父合集（m3084 cluster.parentCluster）：有就是子合集，作者菜单多一项「Remove from {{parentName}}」。没给当作顶层合集 */
  parentCluster?: { id: string; name: string } | null;
};

/** 编辑页提交的字段（m2315 editCluster mutation 的 input） */
export type ClusterEditInput = {
  name: string;
  description: string;
  isPrivate: boolean;
};
