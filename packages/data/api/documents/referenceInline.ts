/* eslint-disable */
/**
 * 参考版里以内联 gql 字符串写的操作（不在 codegen 模块 m1362 里），见 app/docs/api/inline-operations.graphql。
 * 2026-12-05 起手改维护，前端没引用的已删（同 documents.ts）。
 */

/** m1762.js */
export const BackgroundUploadGetS3PostPoliciesDocument = `query BackgroundUploadGetS3PostPolicies {
    s3PostPolicyForImageUpload {
      accessKeyId
      policyBase64String
      policyString
      signature
      uploadKey
    }
    s3PostPolicyForMp4Upload {
      accessKeyId
      policyBase64String
      policyString
      signature
      uploadKey
    }
    s3UploadUrl
  }`;

/** m3030.js */
export const DeleteClustersDocument = `mutation DeleteClusters($input: DeleteClustersInput!) {
    cluster {
      delete(input: $input) {
        success
      }
    }
  }`;

/** m3085.js */
export const DetachClusterFromParentDocument = `mutation DetachClusterFromParent($input: DetachFromParentInput!) {
    cluster {
      detachFromParent(input: $input) {
        success
      }
    }
  }`;

/** m3324.js */
export const ProfileSearchClustersDocument = `query ProfileSearchClusters(
    $ownerId: UserId!
    $pinStatusUserId: UserId!
    $includePinnedState: Boolean!
    $currentUserId: UserId
    $searchTerm: String
    $isPrivate: Boolean
    $meta: ListMetadataInput!
  ) {
    __typename
    clusters(
      filters: { ownerId: $ownerId, isPrivate: $isPrivate, searchTerm: $searchTerm }
      meta: $meta
    ) {
      __typename
      items {
        __typename
        id
        name
        description
        slug
        coverImageUrl
        isPinnedToUserProfile(userId: $pinStatusUserId) @include(if: $includePinnedState)
        isPrivate
        numberOfElements
        shareUrl
        isFollowed(userId: $currentUserId)
        cover {
          __typename
          aiGenerated
          notSafeForWorkStatus
          url
          ... on StaticImage {
            __typename
            blurHash
          }
          ... on AnimatedImage {
            __typename
            blurHash
            video {
              __typename
              thumbnailUrl
            }
          }
        }
        owner {
          __typename
          id
          username
          isPremium
        }
        subClusters {
          __typename
          items {
            __typename
            id
          }
          meta {
            __typename
            count
          }
        }
      }
      meta {
        __typename
        nextPageCursor
        count
      }
    }
  }`;

/** m3260.js */
export const ReorderClusterElementDocument = `mutation ReorderClusterElement($input: ReorderClusterElementInput!) {
    cluster {
      reorderElement(input: $input) {
        success
      }
    }
  }`;
