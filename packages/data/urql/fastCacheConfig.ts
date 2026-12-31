/**
 * fastCacheExchange 的配置（m1721 fastCacheConfig）：strict、possibleTypes、optimistic、updates。
 *
 * 参考版 optimistic 7 个（都返回 { __typename: 'MutationResponse', success: true }）：
 *   cluster.addElementsToCluster、element.editElementsConnectionsToClusters、element.deleteElements、
 *   userFollow.create、userFollow.delete、user.blockOtherUser、user.unblockOtherUser
 * 参考版 updates 13 个：
 *   cluster.addElementsToCluster（m1729 updateClusterAfterAddingElements）、cluster.create（m1729 updateUserClustersForCreatedCluster）、
 *   element.createFromUrl / element.createFromText（m1732 updateProfileQueriesForCreatedElement）、
 *   element.editElementsConnectionsToClusters（m1729 updateElementConnectionClustersOptimistically + m1732 updateProfileQueriesForElementConnections）、
 *   element.deleteElements（m1722 removeElementEverywhere，逐个 elementIds）、
 *   userFollow.create / delete（m1733 updateUserProfileFollowState，只在 success === true 时）、
 *   user.blockOtherUser / unblockOtherUser（m1733 updateUserProfileBlockedState）、
 *   user.setAge / setGender（m1733 updateCurrentUserAge / Gender）、user.updateProfile（m1733 updateUserProfileDetails）、auth.editUsername（m1733 updateUsername）
 *
 * S4 子批 3 接 element.deleteElements（optimistic + updates）；子批 10b 接 element.editElementsConnectionsToClusters
 * （optimistic + updates 的 m1729 部分，m1732 那半随 profile 批）与 cluster.create（updates）；
 * 子批 15 接 userFollow.create / delete、user.blockOtherUser / unblockOtherUser（optimistic + updates，m1733）；
 * 子批 17 补 element.editElementsConnectionsToClusters 的 m1732 那半；子批 18 接 user.updateProfile / setAge / setGender、auth.editUsername（m1733，无 optimistic）。
 * S7-4 接 element.createFromUrl / createFromText（m1732 updateProfileQueriesForCreatedElement，无 optimistic）。
 * cluster.addElementsToCluster 本版没有调用方，没接；其余随 m1732 / m1733 和对应 mutation 改走 urql 时补。
 * 没接的 mutation 现在也不经过 urql（仍走 Repository 直连），缺配置不会产生错的缓存写入。
 */
import { updateElementConnectionClustersOptimistically, updateUserClustersForCreatedCluster } from './cacheUpdates/cluster';
import { removeElementEverywhere } from './cacheUpdates/element';
import {
  updateCurrentUserAge,
  updateCurrentUserGender,
  updateUserProfileBlockedState,
  updateUserProfileDetails,
  updateUserProfileFollowState,
  updateUsername,
} from './cacheUpdates/profile';
import { updateProfileQueriesForCreatedElement, updateProfileQueriesForElementConnections } from './cacheUpdates/profileElements';
import type { FastCacheConfig } from './fastCacheExchange';
import { POSSIBLE_TYPES } from './possibleTypes';

/** 原 optimistic 回调的统一返回 */
const successfulMutationResponse = () => ({ __typename: 'MutationResponse', success: true });

/** 原 updates 里的判定：结果是对象、带 success 字段且 success === true */
function hasSuccessfulResult(fieldValue: unknown): boolean {
  return fieldValue != null && typeof fieldValue === 'object' && 'success' in fieldValue && (fieldValue as { success?: unknown }).success === true;
}

type MutationInput = { input?: Record<string, unknown> | null } | null | undefined;
const inputOf = (variables: unknown) => (variables as MutationInput)?.input ?? undefined;

export const fastCacheConfig: FastCacheConfig = {
  strict: true,
  possibleTypes: POSSIBLE_TYPES,
  optimistic: {
    'element.editElementsConnectionsToClusters': successfulMutationResponse,
    'element.deleteElements': successfulMutationResponse,
    'userFollow.create': successfulMutationResponse,
    'userFollow.delete': successfulMutationResponse,
    'user.blockOtherUser': successfulMutationResponse,
    'user.unblockOtherUser': successfulMutationResponse,
  },
  updates: {
    /** 原 cluster.create(cache, args, result)：m1729 updateUserClustersForCreatedCluster */
    'cluster.create': (cache, variables, fieldValue) => {
      updateUserClustersForCreatedCluster(cache, variables, fieldValue);
    },
    /**
     * 原 element.editElementsConnectionsToClusters(cache, args)：m1729 updateElementConnectionClustersOptimistically
     * + m1732 updateProfileQueriesForElementConnections（S4 子批 17 接）
     */
    'element.editElementsConnectionsToClusters': (cache, variables) => {
      updateElementConnectionClustersOptimistically(cache, variables);
      updateProfileQueriesForElementConnections(cache, variables);
    },
    /** 原 element.createFromUrl(cache, args, result)：m1732 updateProfileQueriesForCreatedElement（S7-4） */
    'element.createFromUrl': (cache, variables, fieldValue) => {
      updateProfileQueriesForCreatedElement(cache, variables, fieldValue);
    },
    /** 原 element.createFromText(cache, args, result)：同上 */
    'element.createFromText': (cache, variables, fieldValue) => {
      updateProfileQueriesForCreatedElement(cache, variables, fieldValue);
    },
    /** 原 element.deleteElements(cache, args)：不看结果，逐个 elementIds removeElementEverywhere */
    'element.deleteElements': (cache, variables) => {
      const elementIds = ((variables as { elementIds?: string[] | null } | null)?.elementIds ?? []) as string[];
      for (let i = 0; i < elementIds.length; i++) removeElementEverywhere(cache, elementIds[i]);
    },
    /** 本版新增：超级管理员删帖子，结果是删掉的全部元素 id */
    adminDeletePost: (cache, _variables, fieldValue) => {
      if (Array.isArray(fieldValue)) for (const id of fieldValue as string[]) removeElementEverywhere(cache, id);
    },
    /** 原 userFollow.create(cache, args, result)：success === true 才 updateUserProfileFollowState(followeeId, true, +1) */
    'userFollow.create': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      updateUserProfileFollowState(cache, inputOf(variables)?.followeeId, true, 1);
    },
    /** 原 userFollow.delete：同上，(followeeId, false, -1) */
    'userFollow.delete': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      updateUserProfileFollowState(cache, inputOf(variables)?.followeeId, false, -1);
    },
    /** 原 user.blockOtherUser：success === true 才 updateUserProfileBlockedState(userId, userToBlockId, true) */
    'user.blockOtherUser': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      const input = inputOf(variables);
      updateUserProfileBlockedState(cache, input?.userId, input?.userToBlockId, true);
    },
    /** 原 user.unblockOtherUser：(userId, userToUnblockId, false) */
    'user.unblockOtherUser': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      const input = inputOf(variables);
      updateUserProfileBlockedState(cache, input?.userId, input?.userToUnblockId, false);
    },
    /** 原 user.setAge：success === true 才 updateCurrentUserAge(cache, args) */
    'user.setAge': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      updateCurrentUserAge(cache, variables);
    },
    /** 原 user.setGender */
    'user.setGender': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      updateCurrentUserGender(cache, variables);
    },
    /** 原 user.updateProfile：success === true 才 updateUserProfileDetails(cache, args) */
    'user.updateProfile': (cache, variables, fieldValue) => {
      if (!hasSuccessfulResult(fieldValue)) return;
      updateUserProfileDetails(cache, variables);
    },
    /** 原 auth.editUsername：不看 success，直接 updateUsername(cache, result) */
    'auth.editUsername': (cache, _variables, fieldValue) => {
      updateUsername(cache, fieldValue);
    },
  },
};
