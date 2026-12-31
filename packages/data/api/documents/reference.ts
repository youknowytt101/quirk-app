/* eslint-disable */
/**
 * 最初由参考版 m1362（codegen 的 graphql Document AST）经 work/scripts/gql_extract.py + gen_docs.py 还原成文本，契约原文见 app/docs/api/*.graphql。
 * 2026-12-05 起不再重新生成、在这里手改维护：前端没引用的 Document 已删（品牌 / 商城 / 协作者 / 推送令牌等 53 个），
 * 以后删功能时同一次改动删掉对应 Document。服务端对老版本 App 的兼容以 server/persisted-documents/ 的清单为准，不看这里。
 */

export const AcknowledgeForYouViewedDocument = `mutation AcknowledgeForYouViewed($elementId: ElementId!) {
  forYou {
    acknowledgeViewed(input: {elementId: $elementId}) {
      success
    }
  }
}`;

export const ActivityUnreadStateDocument = `query ActivityUnreadState($filters: ActivityFeedFilters, $meta: ListMetadataInput!) {
  __typename
  activityFeed(filters: $filters, meta: $meta) {
    __typename
    items {
      __typename
      id
      isRead
    }
  }
}`;

export const BlockOtherUserDocument = `mutation BlockOtherUser($input: BlockOtherUserInput!) {
  __typename
  user {
    __typename
    blockOtherUser(input: $input) {
      __typename
      success
    }
  }
}`;

export const CategoriesDocument = `query Categories($meta: ListMetadataInput) {
  __typename
  categories(meta: $meta) {
    __typename
    items {
      __typename
      id
      name
      slug
    }
  }
}`;

export const CategoryElementsDocument = `query CategoryElements($categoryId: CategoryId!, $meta: ListMetadataInput!) {
  __typename
  categoryElements(categoryId: $categoryId, meta: $meta) {
    __typename
    items {
      __typename
      ...FeedElementTile
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const ChangePasswordDocument = `mutation ChangePassword($input: ChangePasswordInput!) {
  __typename
  auth {
    __typename
    changePassword(input: $input) {
      __typename
      success
    }
  }
}`;

export const ClusterDetailsDocument = `query ClusterDetails($id: ClusterId!, $userId: UserId) {
  __typename
  cluster(id: $id) {
    __typename
    ...ClusterBasic
    ...ClusterDetailsSharedFields
    collaborators {
      __typename
      items {
        __typename
        ...CollaboratorDetails
      }
    }
    subClusters {
      __typename
      items {
        __typename
        ...ClusterDetailsSharedFields
        collaborators(meta: {pageSize: 2}) {
          items {
            __typename
            ...CollaboratorDetails
          }
          __typename
        }
      }
    }
  }
}

fragment ClusterBasic on Cluster {
  __typename
  id
  name
  description
  slug
  owner {
    __typename
    ...UserPublicProfile
  }
  isPrivate
  ownerId
  coverImageElementId
  coverImageUrl
  isFeatured
  cover {
    __typename
    notSafeForWorkStatus
    url
    blurHash
    ... on AnimatedImage {
      __typename
      video {
        __typename
        url
        thumbnailUrl
      }
    }
  }
  ...ClusterToPickCover
}

fragment UserPublicProfile on UserPublicProfile {
  __typename
  id
  fullName
  username
  avatarUrl
  isPremium
}

fragment ClusterToPickCover on Cluster {
  __typename
  id
  name
  description
  isPrivate
  slug
  coverImageUrl
  coverImageElementId
}

fragment ClusterDetailsSharedFields on Cluster {
  __typename
  id
  name
  description
  numberOfElements
  isPrivate
  collaboratorsCount
  isVisible(userId: $userId)
  isFollowed(userId: $userId)
  isCollaborator(userId: $userId)
  followersCount
  shareUrl
  coverImageUrl
  cover {
    __typename
    url
    blurHash
  }
  owner {
    __typename
    id
    username
    avatarUrl
    isPremium
    verifiedProfile {
      __typename
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  parentCluster {
    __typename
    id
    name
    isPrivate
  }
}

fragment CollaboratorDetails on Collaborator {
  __typename
  userId
  isOwner
  status
  numberOfElements
  collaboratorPublicProfile {
    __typename
    id
    fullName
    username
    avatarUrl
    isPremium
    isFollowed(followerId: $userId)
    verifiedProfile {
      __typename
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
}`;

export const CreateClusterDocument = `mutation CreateCluster($input: CreateClusterInput!) {
  __typename
  cluster {
    __typename
    create(input: $input) {
      __typename
      id
      name
      isPrivate
      coverImageUrl
    }
  }
}`;

export const CreateElementFromImageDocument = `mutation CreateElementFromImage($input: CreateElementFromImageInput!) {
  __typename
  element {
    __typename
    createFromImage(input: $input) {
      __typename
      id
    }
  }
}`;

export const CreateElementFromUrlDocument = `mutation CreateElementFromUrl($input: CreateElementFromUrlInput!) {
  __typename
  element {
    __typename
    createFromUrl(input: $input) {
      __typename
      id
    }
  }
}`;

export const DeleteElementsDocument = `mutation DeleteElements($userId: UserId!, $elementIds: [ElementId!]!) {
  __typename
  element {
    deleteElements(input: {userId: $userId, elementIds: $elementIds}) {
      success
      __typename
    }
    __typename
  }
}`;

export const DislikeElementDocument = `mutation DislikeElement($input: DislikeElementInput!) {
  element {
    dislike(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

export const EditClusterDocument = `mutation EditCluster($input: EditClusterInput!) {
  __typename
  cluster {
    __typename
    edit(input: $input) {
      __typename
      id
      name
      description
      isPrivate
      coverImageUrl
      cover {
        __typename
        url
        blurHash
      }
    }
  }
}`;

export const EditElementsConnectionsToClustersDocument = `mutation EditElementsConnectionsToClusters($input: EditElementsConnectionsToClustersInput!) {
  __typename
  element {
    editElementsConnectionsToClusters(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

export const EditProfilePhotoDocument = `mutation EditProfilePhoto($input: EditProfilePhotoInput!) {
  __typename
  auth {
    __typename
    editProfilePhoto(input: $input) {
      __typename
      id
      avatarUrl
    }
  }
}`;

export const EditUsernameDocument = `mutation EditUsername($input: EditUsernameInput!) {
  __typename
  auth {
    __typename
    editUsername(input: $input) {
      __typename
      id
      username
    }
  }
}`;

export const ElementConnectionClustersDocument = `query ElementConnectionClusters($elementId: ElementId!, $userId: UserId, $meta: ListMetadataInput!) {
  __typename
  elementTopConnections(elementId: $elementId, userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      cluster {
        __typename
        id
        name
        numberOfElements
        isFollowed(userId: $userId)
        coverImageUrl
        coverImage {
          __typename
          hash
        }
        cover {
          __typename
          url
          ... on AnimatedImage {
            __typename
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
          verifiedProfile {
            __typename
            id
            slug
            name
            avatarUrl
            brand {
              __typename
              id
            }
          }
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

export const ElementConnectionProfilesDocument = `query ElementConnectionProfiles($elementId: ElementId!, $userId: UserId, $meta: ListMetadataInput!) {
  __typename
  elementTopUsers(elementId: $elementId, userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      id
      fullName
      username
      avatarUrl
      isPremium
      verifiedProfile {
        __typename
        id
        slug
        name
        avatarUrl
        brand {
          __typename
          id
        }
      }
      isFollowed(followerId: $userId)
      statistics {
        __typename
        numberOfElements
      }
    }
    meta {
      __typename
      nextPageCursor
      count
    }
  }
}`;

export const ElementDetailsByIdDocument = `query ElementDetailsById($id: ElementId!, $viewerId: UserId!) {
  __typename
  elementView(elementId: $id) {
    __typename
    element {
      __typename
      ...ElementTileDetails
    }
    topUserConnections: topUsers(count: 3, userId: $viewerId) {
      __typename
      items {
        __typename
        id
        avatarUrl
      }
      meta {
        __typename
        count
      }
    }
    ... on MultiMediaElementView {
      media {
        __typename
        ...ElementTileMedia
        ... on Video {
          storyboard {
            __typename
            url
            interval
            columns
            rows
            frameWidth
            frameHeight
            count
          }
        }
      }
    }
    ... on OembedElementView {
      html
    }
  }
}

fragment ElementTileDetails on ElementTile {
  __typename
  ...ElementTileViewerPreview
  contentAccessibility
  createdAt
  isConnectedToCluster
  isFeatured
  isReadyToShow
  originalClusterId
  ownerId
  processingState
  source {
    __typename
    url
    title
    description
    isEditable
    isPublicDomain
    author {
      __typename
      username
      fullName
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}`;

export const ElementSavedStateDocument = `query ElementSavedState($elementId: ElementId!, $userId: UserId!) {
  __typename
  areSavedToLibrary(userId: $userId, elementIds: [$elementId])
}`;

export const FeaturedElementsDocument = `query FeaturedElements($meta: ListMetadataInput!) {
  __typename
  featuredElements(meta: $meta) {
    __typename
    items {
      __typename
      ...FeedElementTile
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const FollowClusterDocument = `mutation FollowCluster($input: FollowClusterInput!) {
  __typename
  cluster {
    __typename
    follow(input: $input) {
      __typename
      success
    }
  }
}`;

export const FollowUserDocument = `mutation FollowUser($input: CreateUserFollowInput!) {
  __typename
  userFollow {
    __typename
    create(input: $input) {
      __typename
      success
    }
  }
}`;

export const ForYouDetailedDocument = `query ForYouDetailed($userId: UserId!, $meta: ListMetadataInput!) {
  __typename
  forYou: forYouElements(userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      recommendationContext {
        __typename
        slateId
      }
      element {
        ...FeedElementTile
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const ForgetAllGlobalSearchHistoryDocument = `mutation ForgetAllGlobalSearchHistory($ownerId: UserId!) {
  __typename
  globalSearchHistory {
    __typename
    forgetAll(input: {ownerId: $ownerId}) {
      __typename
      success
    }
  }
}`;

export const ForgetGlobalSearchHistorySearchTermDocument = `mutation ForgetGlobalSearchHistorySearchTerm($ownerId: UserId!, $searchTerm: String!) {
  __typename
  globalSearchHistory {
    __typename
    forgetSearchTerm(input: {ownerId: $ownerId, searchTerm: $searchTerm}) {
      __typename
      success
    }
  }
}`;

export const ForgetGlobalSearchHistoryVisitedUserDocument = `mutation ForgetGlobalSearchHistoryVisitedUser($ownerId: UserId!, $userId: UserId!) {
  __typename
  globalSearchHistory {
    __typename
    forgetVisitedUser(input: {ownerId: $ownerId, userId: $userId}) {
      __typename
      success
    }
  }
}`;

export const GetAllElementsUserDocument = `query GetAllElementsUser($userId: UserId!, $meta: ListMetadataInput!, $order: ElementOrder, $filters: AllElementsFilters, $viewerId: UserId!) {
  __typename
  allElements: allElementsV2(userId: $userId, meta: $meta, order: $order, filters: $filters) {
    items {
      ...ElementTileDetails
      __typename
    }
    meta {
      __typename
      ...ListMetadata
    }
    __typename
  }
}

fragment ElementTileDetails on ElementTile {
  __typename
  ...ElementTileViewerPreview
  contentAccessibility
  createdAt
  isConnectedToCluster
  isFeatured
  isReadyToShow
  originalClusterId
  ownerId
  processingState
  source {
    __typename
    url
    title
    description
    isEditable
    isPublicDomain
    author {
      __typename
      username
      fullName
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const GetBlockedUsersDocument = `query GetBlockedUsers($userId: UserId!) {
  __typename
  blockedUsers(userId: $userId) {
    __typename
    items {
      __typename
      id
      username
      fullName
      avatarUrl
      isPremium
      isVerifiedProfile
    }
  }
}`;

export const GetCategorySpotlightsDocument = `query GetCategorySpotlights($categoryId: CategoryId!, $meta: ListMetadataInput!, $followerId: UserId) {
  explore {
    __typename
    spotlightsByCategory(categoryId: $categoryId, meta: $meta) {
      __typename
      items {
        ...ExploreSpotlightItem
      }
      meta {
        __typename
        ...ListMetadata
      }
    }
  }
}

fragment ExploreSpotlightItem on ExploreSpotlight {
  __typename
  cluster {
    ...ExploreFeaturedSpotlightCluster
  }
  user {
    ...ExploreFeaturedSpotlightUser
  }
}

fragment ExploreFeaturedSpotlightCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
  numberOfElements
  isFollowed(userId: $followerId)
  owner {
    __typename
    id
    name
    username
    avatarUrl
    isPremium
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      coverImage {
        __typename
        url
        hash
        thumbnailUrl
      }
      brand {
        __typename
        id
      }
    }
  }
  cover {
    ...ExploreFeaturedSpotlightCover
  }
  ...ExploreFeaturedSpotlightTopElementTiles
}

fragment ExploreFeaturedSpotlightCover on StoredImage {
  __typename
  aiGenerated
  notSafeForWorkStatus
  url
  blurHash
  ... on AnimatedImage {
    __typename
    video {
      __typename
      thumbnailUrl
    }
  }
}

fragment ExploreFeaturedSpotlightTopElementTiles on Cluster {
  topElements(elementCount: 4) {
    __typename
    id
    ... on MediaElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
    ... on WebsiteElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
    ... on ProductElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
  }
}

fragment ExploreFeaturedSpotlightUser on UserPublicProfile {
  __typename
  id
  fullName
  username
  avatarUrl
  isPremium
  isVerifiedProfile
  verifiedProfile {
    __typename
    id
    slug
    isPublic
    status
    name
    avatarUrl
    coverImage {
      __typename
      url
      hash
      thumbnailUrl
    }
    brand {
      __typename
      id
    }
  }
  publicElementsCluster {
    ...ExploreFeaturedSpotlightUserPublicCluster
  }
}

fragment ExploreFeaturedSpotlightUserPublicCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
  numberOfElements
  isFollowed(userId: $followerId)
  cover {
    ...ExploreFeaturedSpotlightCover
  }
  ...ExploreFeaturedSpotlightTopElementTiles
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const GetClusterElementsUserDocument = `query GetClusterElementsUser($clusterId: ClusterId, $meta: ListMetadataInput!, $viewerId: UserId!) {
  __typename
  elements: clusterConnections(clusterId: $clusterId, meta: $meta) {
    items {
      element {
        ...ElementTileDetails
        __typename
      }
      __typename
    }
    meta {
      nextPageCursor
      count
      __typename
    }
    __typename
  }
}

fragment ElementTileDetails on ElementTile {
  __typename
  ...ElementTileViewerPreview
  contentAccessibility
  createdAt
  isConnectedToCluster
  isFeatured
  isReadyToShow
  originalClusterId
  ownerId
  processingState
  source {
    __typename
    url
    title
    description
    isEditable
    isPublicDomain
    author {
      __typename
      username
      fullName
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}`;

export const GetFeaturedSpotlightsDocument = `query GetFeaturedSpotlights($meta: ListMetadataInput!, $followerId: UserId) {
  explore {
    __typename
    featuredSpotlights(meta: $meta) {
      __typename
      items {
        ...ExploreSpotlightItem
      }
      meta {
        __typename
        ...ListMetadata
      }
    }
  }
}

fragment ExploreSpotlightItem on ExploreSpotlight {
  __typename
  cluster {
    ...ExploreFeaturedSpotlightCluster
  }
  user {
    ...ExploreFeaturedSpotlightUser
  }
}

fragment ExploreFeaturedSpotlightCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
  numberOfElements
  isFollowed(userId: $followerId)
  owner {
    __typename
    id
    name
    username
    avatarUrl
    isPremium
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      coverImage {
        __typename
        url
        hash
        thumbnailUrl
      }
      brand {
        __typename
        id
      }
    }
  }
  cover {
    ...ExploreFeaturedSpotlightCover
  }
  ...ExploreFeaturedSpotlightTopElementTiles
}

fragment ExploreFeaturedSpotlightCover on StoredImage {
  __typename
  aiGenerated
  notSafeForWorkStatus
  url
  blurHash
  ... on AnimatedImage {
    __typename
    video {
      __typename
      thumbnailUrl
    }
  }
}

fragment ExploreFeaturedSpotlightTopElementTiles on Cluster {
  topElements(elementCount: 4) {
    __typename
    id
    ... on MediaElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
    ... on WebsiteElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
    ... on ProductElementTile {
      __typename
      media {
        __typename
        aiGenerated
        url
        notSafeForWorkStatus
        ... on StaticImage {
          __typename
          blurHash
        }
        ... on AnimatedImage {
          __typename
          blurHash
        }
      }
    }
  }
}

fragment ExploreFeaturedSpotlightUser on UserPublicProfile {
  __typename
  id
  fullName
  username
  avatarUrl
  isPremium
  isVerifiedProfile
  verifiedProfile {
    __typename
    id
    slug
    isPublic
    status
    name
    avatarUrl
    coverImage {
      __typename
      url
      hash
      thumbnailUrl
    }
    brand {
      __typename
      id
    }
  }
  publicElementsCluster {
    ...ExploreFeaturedSpotlightUserPublicCluster
  }
}

fragment ExploreFeaturedSpotlightUserPublicCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
  numberOfElements
  isFollowed(userId: $followerId)
  cover {
    ...ExploreFeaturedSpotlightCover
  }
  ...ExploreFeaturedSpotlightTopElementTiles
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const GetFollowedClustersDocument = `query GetFollowedClusters($followerId: UserId!, $userId: UserId, $searchTerm: String, $meta: ListMetadataInput!) {
  __typename
  clusters(filters: {followerId: $followerId, isPrivate: false, searchTerm: $searchTerm}, meta: $meta) {
    ...FollowedClustersList
    __typename
  }
}

fragment FollowedClustersList on ClusterList {
  items {
    id
    name
    slug
    coverImageUrl
    numberOfElements
    owner {
      id
      username
      isPremium
      __typename
    }
    coverImage {
      hash
      __typename
    }
    isFollowed(userId: $userId)
    cover {
      notSafeForWorkStatus
      __typename
    }
    __typename
  }
  meta {
    nextPageCursor
    count
    __typename
  }
  __typename
}`;

export const GetFollowersDocument = `query GetFollowers($followeeId: UserId!, $userId: UserId!, $meta: ListMetadataInput!, $followerSearchTerm: String) {
  __typename
  userFollows(userId: $userId, filters: {followeeId: $followeeId, followerSearchTerm: $followerSearchTerm}, meta: $meta) {
    __typename
    items {
      __typename
      followerId
      followeeId
      followee {
        __typename
        id
        avatarUrl
        fullName
        username
        isPremium
        isFollowed(followerId: $userId)
        verifiedProfile {
          __typename
          id
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
      follower {
        __typename
        id
        avatarUrl
        fullName
        username
        isPremium
        isFollowed(followerId: $userId)
        verifiedProfile {
          __typename
          id
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const GetFollowingDocument = `query GetFollowing($followerId: UserId!, $userId: UserId!, $meta: ListMetadataInput!, $followeeSearchTerm: String) {
  __typename
  userFollows(userId: $userId, filters: {followerId: $followerId, followeeSearchTerm: $followeeSearchTerm}, meta: $meta) {
    __typename
    items {
      __typename
      followerId
      followeeId
      followee {
        __typename
        id
        avatarUrl
        fullName
        username
        isPremium
        isFollowed(followerId: $userId)
        verifiedProfile {
          __typename
          id
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
      follower {
        __typename
        id
        avatarUrl
        fullName
        username
        isPremium
        isFollowed(followerId: $userId)
        verifiedProfile {
          __typename
          id
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const GetForYouUserConfigurationDocument = `query GetForYouUserConfiguration($userId: UserId!, $lastViewedElementId: ElementId) {
  forYouUserConfiguration(userId: $userId, lastViewedElementId: $lastViewedElementId) {
    ...ForYouUserConfigurationFields
  }
}

fragment ForYouUserConfigurationFields on UserForYouConfiguration {
  userId
  selectedTopicCount
  isFeedPrepared
  isSeedBucketPrepared
  currentForYouVersion
  desiredForYouVersion
  desiredForYouVersionReason
  healthReport {
    feedGenerationRequirements
    mitigationStatus
  }
  selectedTopicClusters {
    items {
      id
    }
  }
}`;

export const GetMyProfileDocument = `query GetMyProfile {
  __typename
  me {
    __typename
    id
    createdAt
    isPremium
    subscription {
      __typename
      source
    }
    hasCompletedOnboarding
    email
    avatarUrl
    name
    fullName
    username
    bio
    phoneNumber
    age
    birthday
    gender
    countryCode
    websiteUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
    }
    socialLinks {
      __typename
      instagram
      twitter
      tikTok
      spotify
      wechat
      facebook
      telegram
      qq
      yuni
    }
    contentFilteringSettings {
      __typename
      ...UserContentFilteringSettingsInfo
    }
    statistics {
      __typename
      numberOfElements
      numberOfClusters
      numberOfFollowers
      numberOfFollowing
    }
  }
}

fragment UserContentFilteringSettingsInfo on UserContentFilteringSettings {
  __typename
  explicit
  suggestive
  aiGenerated
}`;

export const GetUserFollowSuggestionsDocument = `query GetUserFollowSuggestions($userId: UserId!, $count: Int) {
  __typename
  userFollowSuggestions(userId: $userId, count: $count) {
    __typename
    items {
      __typename
      suggestedUserId
      exampleMutualUserId
      mutualConnectionsCount
      score
      mostPopularClusterName
      followedClusterCount
      suggestedUser {
        __typename
        id
        username
        avatarUrl
        fullName
        isPremium
        isFollowed(followerId: $userId)
        verifiedProfile {
          __typename
          id
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
      exampleMutualUser {
        __typename
        fullName
        username
      }
      reason
    }
  }
}`;

export const GetUserProfileDocument = `query GetUserProfile($userId: UserId!, $currentUserId: UserId) {
  __typename
  user(id: $userId) {
    __typename
    ...PublicProfileDetails
  }
}

fragment PublicProfileDetails on UserPublicProfile {
  __typename
  id
  avatarUrl
  bannerUrl
  name
  username
  isPremium
  bio
  websiteUrl
  socialLinks {
    __typename
    instagram
    instagramUrl
    spotify
    tikTok
    tiktokUrl
    twitter
    twitterUrl
    wechat
    facebook
    telegram
    qq
    yuni
  }
  isFollowed(followerId: $currentUserId)
  isBlockedByUser(userId: $currentUserId)
  viewerMute
  canReceiveCredits
  statistics {
    __typename
    numberOfElements
    numberOfClusters
    numberOfFollowedClusters
    numberOfFollowers
    numberOfFollowing
  }
  verifiedProfile {
    __typename
    slug
    name
    avatarUrl
    brand {
      __typename
      id
    }
  }
}`;

export const GetUsernameStatusDocument = `query GetUsernameStatus($username: String!) {
  username(username: $username) {
    __typename
    username
    isValid
    isAvailable
    isPremium
    isOffensive
  }
}`;

export const GlobalSearchTypeaheadClustersDocument = `query GlobalSearchTypeaheadClusters($searchTerm: String!, $meta: ListMetadataInput!, $userId: UserId) {
  __typename
  searchClusters(searchTerm: $searchTerm, filters: {userId: $userId}, meta: $meta) {
    __typename
    items {
      __typename
      id
      name
      cover {
        __typename
        aiGenerated
        notSafeForWorkStatus
        url
        width
        height
        blurHash
        ... on AnimatedImage {
          __typename
          video {
            __typename
            thumbnailUrl
          }
        }
      }
      description
      slug
      coverImageUrl
      isPrivate
      numberOfElements
      shareUrl
      isFollowed(userId: $userId)
      owner {
        __typename
        id
        username
        avatarUrl
        isPremium
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const IsEmailTakenDocument = `query IsEmailTaken($email: String!) {
  isEmailTaken(email: $email)
}`;

export const IsValidEmailDocument = `query IsValidEmail($input: String!) {
  isValidEmail(input: $input)
}`;

export const LoginDocument = `mutation Login($input: LoginInput!) {
  __typename
  auth {
    __typename
    login(input: $input) {
      __typename
      accessToken
      refreshToken
    }
  }
}`;

export const LogoutDocument = `mutation Logout {
  __typename
  auth {
    __typename
    logout {
      __typename
      success
    }
  }
}`;

export const MarkAllActivitiesAsReadDocument = `mutation MarkAllActivitiesAsRead($input: MarkAllAsReadInput!) {
  __typename
  activity {
    __typename
    markAllAsRead(input: $input) {
      __typename
      success
    }
  }
}`;

export const MovePublicElementsClusterIdDocument = `query MovePublicElementsClusterId($userId: UserId!) {
  __typename
  userPublicElementsCluster(userId: $userId) {
    __typename
    id
    numberOfElements
  }
}`;

export const MoveSubclustersDocument = `query MoveSubclusters($clusterId: ClusterId!) {
  __typename
  cluster(id: $clusterId) {
    __typename
    id
    subClusters {
      __typename
      items {
        __typename
        id
        name
        numberOfElements
        coverImageUrl
        cover {
          __typename
          url
          ... on AnimatedImage {
            __typename
            video {
              __typename
              thumbnailUrl
            }
          }
        }
        isPrivate
      }
    }
  }
}`;

export const OnboardDocument = `mutation Onboard($input: OnboardInput!) {
  auth {
    __typename
    onboard(input: $input) {
      __typename
      accessToken
      refreshToken
    }
  }
}`;

export const PinClusterToProfileDocument = `mutation PinClusterToProfile($input: PinClusterToUserProfileInput!) {
  __typename
  userProfile {
    __typename
    pinCluster(input: $input) {
      __typename
      success
    }
  }
}`;

export const RecordElementEventDocument = `mutation RecordElementEvent($input: RecordElementEventInput!) {
  __typename
  element {
    recordElementEvent(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

export const RefreshAccessTokenDocument = `mutation RefreshAccessToken($input: RefreshAccessTokenInput!) {
  __typename
  auth {
    __typename
    refreshAccessToken(input: $input) {
      __typename
      accessToken
      refreshToken
    }
  }
}`;

export const RegisterDocument = `mutation Register($input: RegisterInput!) {
  __typename
  auth {
    __typename
    register(input: $input) {
      __typename
      accessToken
      refreshToken
    }
  }
}`;

export const RememberGlobalSearchHistorySearchTermDocument = `mutation RememberGlobalSearchHistorySearchTerm($ownerId: UserId!, $searchTerm: String!) {
  __typename
  globalSearchHistory {
    __typename
    rememberSearchTerm(input: {ownerId: $ownerId, searchTerm: $searchTerm}) {
      __typename
      success
    }
  }
}`;

export const RememberGlobalSearchHistoryVisitedUserDocument = `mutation RememberGlobalSearchHistoryVisitedUser($ownerId: UserId!, $userId: UserId!) {
  __typename
  globalSearchHistory {
    __typename
    rememberVisitedUser(input: {ownerId: $ownerId, userId: $userId}) {
      __typename
      success
    }
  }
}`;

export const ReportManyElementDocument = `mutation ReportManyElement($input: ReportManyElementInput!) {
  __typename
  element {
    reportMany(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

export const ReportUserDocument = `mutation ReportUser($input: ReportUserInput!) {
  __typename
  userProfile {
    __typename
    reportUser(input: $input) {
      __typename
      id
    }
  }
}`;

export const DeleteOwnProfileDocument = `mutation DeleteOwnProfile($input: DeleteOwnProfileInput!) {
  __typename
  auth {
    __typename
    deleteOwnProfile(input: $input) {
      __typename
      success
    }
  }
}`;

export const RequestPasswordResetDocument = `mutation RequestPasswordReset($input: RequestPasswordResetInput!) {
  __typename
  auth {
    __typename
    requestPasswordReset(input: $input) {
      __typename
      success
    }
  }
}`;

export const EditPhoneNumberDocument = `mutation EditPhoneNumber($input: EditPhoneNumberInput!) {
  auth {
    __typename
    editPhoneNumber(input: $input) {
      __typename
      success
    }
  }
}`;

export const ResetPasswordDocument = `mutation ResetPassword($input: ResetPasswordInput!) {
  __typename
  auth {
    __typename
    resetPassword(input: $input) {
      __typename
      success
    }
  }
}`;

export const SearchAutocompleteDocument = `query SearchAutocomplete($searchTerm: String!, $meta: ListMetadataInput!, $userId: UserId) {
  __typename
  search(searchTerm: $searchTerm) {
    __typename
    autocompleteSuggestions {
      __typename
      items {
        __typename
        searchTerm
      }
    }
    users(meta: $meta, filters: {userId: $userId}) {
      __typename
      items {
        __typename
        id
        name
        username
        avatarUrl
        isPremium
        isVerifiedProfile
        verifiedProfile {
          __typename
          slug
          name
          avatarUrl
          brand {
            __typename
            id
          }
        }
      }
    }
  }
}`;

export const SearchClusterElementsDocument = `query SearchClusterElements($clusterId: ClusterId!, $searchTerm: String!, $meta: ListMetadataInput!, $viewerId: UserId!) {
  __typename
  searchElements(searchTerm: $searchTerm, meta: $meta, filters: {clusterId: $clusterId}) {
    __typename
    results {
      __typename
      slateId
      element {
        __typename
        ...ElementTileViewerPreview
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SearchClustersDocument = `query SearchClusters($searchTerm: String!, $meta: ListMetadataInput!, $followerId: UserId) {
  __typename
  searchClusters(searchTerm: $searchTerm, meta: $meta) {
    __typename
    items {
      __typename
      id
      name
      cover {
        __typename
        aiGenerated
        notSafeForWorkStatus
        url
        width
        height
        blurHash
        ... on AnimatedImage {
          __typename
          video {
            __typename
            thumbnailUrl
          }
        }
      }
      description
      slug
      coverImageUrl
      isPrivate
      numberOfElements
      shareUrl
      isFollowed(userId: $followerId)
      owner {
        __typename
        id
        username
        avatarUrl
        isPremium
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SearchForgetGlobalSearchHistoryVisitedClusterDocument = `mutation SearchForgetGlobalSearchHistoryVisitedCluster($ownerId: UserId!, $clusterId: ClusterId!) {
  __typename
  globalSearchHistory {
    __typename
    forgetVisitedCluster(input: {ownerId: $ownerId, clusterId: $clusterId}) {
      __typename
      success
    }
  }
}`;

export const SearchGlobalElementTilesDocument = `query SearchGlobalElementTiles($searchTerm: String!, $origin: SearchOrigin, $meta: ListMetadataInput!, $searchColor: String, $contentType: ElementContentTypeFilter, $order: ElementOrder, $searchUserId: UserId, $followerId: UserId, $viewerId: UserId!) {
  __typename
  searchElements(searchTerm: $searchTerm, searchOrigin: $origin, meta: $meta, order: $order, filters: {color: $searchColor, contentType: $contentType, userId: $searchUserId, followerId: $followerId}) {
    __typename
    results {
      __typename
      slateId
      block
      element {
        __typename
        ...ElementTileViewerPreview
        ... on ProductElementTile {
          __typename
          name
        }
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SearchGlobalElementsUserDocument = `query SearchGlobalElementsUser($searchTerm: String!, $origin: SearchOrigin, $userId: UserId, $meta: ListMetadataInput!, $searchColor: String, $isFollowing: Boolean, $contentType: ElementContentTypeFilter, $isAesthetic: Boolean, $searchUserId: UserId, $order: ElementOrder, $enablePublicElements: Boolean!) {
  __typename
  search(searchTerm: $searchTerm, searchOrigin: $origin) {
    elements(meta: $meta, filters: {color: $searchColor, isFollowing: $isFollowing, contentType: $contentType, isAesthetic: $isAesthetic, userId: $searchUserId}, order: $order) {
      items {
        ...SearchElementTile
        __typename
      }
      meta {
        nextPageCursor
        count
        __typename
      }
      __typename
    }
    __typename
  }
}

fragment SearchElementTile on SearchElement {
  ...BaseSearchElementTile
  ...SearchElementContextMenu
  __typename
}

fragment BaseSearchElementTile on SearchElement {
  id
  slateId
  image {
    ...ElementImage
    __typename
  }
  ownerId
  ownerName
  text
  type
  url
  articleTitle
  articleDescription
  sourceUrl
  productTitle
  aiGenerated
  notSafeForWorkStatus
  twitterAuthorUsername
  twitterAuthorName
  twitterMedia {
    ...TwitterMedia
    __typename
  }
  instagramAuthorName
  youtubeAuthorName
  tikTokAuthorName
  pinterestAuthorUsername
  pinterestAuthorName
  rawVideo {
    ...ElementRawVideo
    __typename
  }
  mux {
    ...ElementMux
    __typename
  }
  video {
    ...ElementVideo
    __typename
  }
  instagramContentAccessibility
  isInstagramCarousel
  isTwitterCarousel
  productPrice {
    value
    currency
    __typename
  }
  isPublicDomain
  isDisliked(userId: $userId)
  generatedCaption {
    text
    __typename
  }
  __typename
}

fragment ElementImage on Image {
  width
  height
  aspectRatio
  url
  hash
  mp4Url
  mp4ThumbnailUrl
  __typename
}

fragment TwitterMedia on TwitterMedia {
  mediaId
  video {
    url
    isStored
    __typename
  }
  image {
    ...ElementImage
    __typename
  }
  __typename
}

fragment ElementRawVideo on Video {
  thumbnail {
    hash
    __typename
  }
  width
  height
  duration
  __typename
}

fragment ElementMux on Mux {
  mp4Url(quality: LOW)
  thumbnailImageUrl
  playbackUrl
  __typename
}

fragment ElementVideo on Video {
  aiGenerated
  notSafeForWorkStatus
  url
  isStored
  duration
  __typename
}

fragment SearchElementContextMenu on SearchElement {
  id
  type
  url
  notSafeForWorkStatus
  numberOfConnectedUsers
  downloadableImage: image {
    url
    __typename
  }
  downloadableVideo: video {
    url
    isStored
    __typename
  }
  downloadableRawVideo: rawVideo {
    url
    isStored
    __typename
  }
  ownerId
  isUrlEditable
  isSavedToLibrary(userId: $userId) @skip(if: $enablePublicElements)
  isUserPublicElement(userId: $userId)
  isConnectedByUser(userId: $userId)
  userContext(userId: $userId) {
    connections {
      meta {
        count
        __typename
      }
      __typename
    }
    __typename
  }
  __typename
}`;

export const SearchGlobalSearchHistoryDocument = `query SearchGlobalSearchHistory($ownerId: UserId!) {
  __typename
  globalSearchHistory(ownerId: $ownerId) {
    __typename
    entries {
      __typename
      ... on SearchTermGlobalSearchHistoryEntry {
        __typename
        searchTerm
      }
      ... on VisitedClusterGlobalSearchHistoryEntry {
        __typename
        clusterId
        cluster {
          __typename
          ...SearchHistoryCluster
        }
      }
      ... on VisitedUserGlobalSearchHistoryEntry {
        __typename
        userId
        user {
          __typename
          ...SearchHistoryUser
        }
      }
    }
  }
}

fragment SearchHistoryCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
  isPrivate
  numberOfElements
  shareUrl
  isFollowed(userId: $ownerId)
  owner {
    __typename
    id
    name
    username
    avatarUrl
    isPremium
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  cover {
    __typename
    ...SearchStoredImage
  }
}

fragment SearchStoredImage on StoredImage {
  __typename
  aiGenerated
  notSafeForWorkStatus
  url
  width
  height
  blurHash
  ... on AnimatedImage {
    __typename
    video {
      __typename
      thumbnailUrl
    }
  }
}

fragment SearchHistoryUser on UserPublicProfile {
  __typename
  id
  name
  username
  avatarUrl
  isPremium
  verifiedProfile {
    __typename
    id
    slug
    name
    avatarUrl
    brand {
      __typename
      id
    }
  }
}`;

export const SearchProfileElementTilesDocument = `query SearchProfileElementTiles($searchTerm: String!, $meta: ListMetadataInput!, $contentType: ElementContentTypeFilter, $order: ElementOrder, $userId: UserId!, $viewerId: UserId!) {
  __typename
  searchElements(searchTerm: $searchTerm, meta: $meta, order: $order, filters: {contentType: $contentType, userId: $userId}) {
    __typename
    results {
      __typename
      slateId
      element {
        __typename
        ...ElementTileViewerPreview
        ... on ProductElementTile {
          __typename
          name
        }
      }
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SearchRememberGlobalSearchHistoryVisitedClusterDocument = `mutation SearchRememberGlobalSearchHistoryVisitedCluster($ownerId: UserId!, $clusterId: ClusterId!) {
  __typename
  globalSearchHistory {
    __typename
    rememberVisitedCluster(input: {ownerId: $ownerId, clusterId: $clusterId}) {
      __typename
      success
    }
  }
}`;

export const SearchStartersDocument = `query SearchStarters($count: Int, $userId: UserId!) {
  __typename
  searches {
    __typename
    searchStarters(count: $count, userId: $userId) {
      __typename
      id
      coverImage {
        __typename
        ...SearchStarterCoverImage
      }
      primaryText
      secondaryText
      searchTerm
      topicClusterId
      topicCluster {
        __typename
        ...SearchStarterTopicCluster
      }
    }
  }
}

fragment SearchStarterCoverImage on Image {
  __typename
  url
  width
  height
  aspectRatio
}

fragment SearchStarterTopicCluster on Cluster {
  __typename
  id
  name
  slug
  coverImageUrl
}`;

export const SearchUserClustersDocument = `query SearchUserClusters($userId: UserId!, $pinStatusUserId: UserId!, $includePinnedState: Boolean!, $currentUserId: UserId, $searchTerm: String!, $meta: ListMetadataInput!) {
  __typename
  searchClusters(searchTerm: $searchTerm, filters: {userId: $userId}, meta: $meta) {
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
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SearchUsersDocument = `query SearchUsers($searchTerm: String!, $meta: ListMetadataInput!, $userId: UserId) {
  __typename
  search(searchTerm: $searchTerm) {
    __typename
    users(meta: $meta, filters: {userId: $userId}) {
      __typename
      items {
        __typename
        id
        name
        username
        avatarUrl
        isPremium
        isVerifiedProfile
        verifiedProfile {
          __typename
          slug
          brand {
            __typename
            id
          }
        }
      }
      meta {
        __typename
        ...ListMetadata
      }
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const SelectTopicsDocument = `mutation SelectTopics($input: SelectTopicsInput!) {
  user {
    selectTopics(input: $input) {
      success
    }
  }
}`;

export const SetAgeDocument = `mutation SetAge($input: SetAgeInput!) {
  user {
    __typename
    setAge(input: $input) {
      __typename
      success
    }
  }
}`;

export const SetElementSourceUrlDocument = `mutation SetElementSourceUrl($input: SetElementSourceUrlInput!) {
  __typename
  element {
    __typename
    setSourceUrl(input: $input) {
      __typename
      success
    }
  }
}`;

export const SetGenderDocument = `mutation SetGender($input: SetUserGenderInput!) {
  user {
    __typename
    setGender(input: $input) {
      __typename
      success
    }
  }
}`;

export const SimilarElementsDocument = `query SimilarElements($elementIds: [ElementId!]!, $meta: ListMetadataInput!, $viewerId: UserId) {
  __typename
  similarElementsV2(elementIds: $elementIds, meta: $meta) {
    __typename
    items {
      __typename
      ...ElementTileViewerPreview
    }
    meta {
      __typename
      nextPageCursor
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}`;

export const SuggestUsernamesDocument = `query SuggestUsernames($fullName: String!, $attemptedUsername: String, $limit: Int) {
  suggestUsernames(fullName: $fullName, attemptedUsername: $attemptedUsername, limit: $limit) {
    username
    isPremium
  }
}`;

export const SyncContactsBatchDocument = `mutation SyncContactsBatch($userId: UserId!, $deletedPhoneNumbers: [String!], $createdOrUpdatedContacts: [SyncContactInput!]) {
  contact {
    syncContactsBatch(input: {userId: $userId, deletedPhoneNumbers: $deletedPhoneNumbers, createdOrUpdatedContacts: $createdOrUpdatedContacts}) {
      success
    }
  }
}`;

export const TopicCategoriesDocument = `query TopicCategories($meta: ListMetadataInput) {
  topicCategories(meta: $meta) {
    items {
      id
      name
      clusters(count: 20) {
        items {
          id
          name
        }
      }
    }
  }
}`;

export const UnblockOtherUserDocument = `mutation UnblockOtherUser($input: UnblockOtherUserInput!) {
  __typename
  user {
    __typename
    unblockOtherUser(input: $input) {
      __typename
      success
    }
  }
}`;

export const UnfollowClusterDocument = `mutation UnfollowCluster($input: UnfollowClusterInput!) {
  __typename
  cluster {
    __typename
    unfollow(input: $input) {
      __typename
      success
    }
  }
}`;

export const UnfollowUserDocument = `mutation UnfollowUser($input: DeleteUserFollowInput!) {
  __typename
  userFollow {
    __typename
    delete(input: $input) {
      __typename
      success
    }
  }
}`;

export const UnpinClusterFromProfileDocument = `mutation UnpinClusterFromProfile($input: UnpinClusterFromUserProfileInput!) {
  __typename
  userProfile {
    __typename
    unpinCluster(input: $input) {
      __typename
      success
    }
  }
}`;

export const UpdateContentFilteringSettingsDocument = `mutation UpdateContentFilteringSettings($input: UpdateUserContentFilteringSettingsInput!) {
  __typename
  user {
    __typename
    updateContentFilteringSettings(input: $input) {
      __typename
      success
    }
  }
}`;

export const UpdateProfileDocument = `mutation UpdateProfile($input: UpdateUserProfileInput!) {
  __typename
  user {
    __typename
    updateProfile(input: $input) {
      __typename
      success
    }
  }
}`;

export const UserClustersDocument = `query UserClusters($userId: UserId!, $pinStatusUserId: UserId!, $includePinnedState: Boolean!, $meta: ListMetadataInput!, $filters: UserClusterListFilters, $order: UserProfileClusterOrder, $followerId: UserId) {
  __typename
  userClusters(userId: $userId, meta: $meta, filters: $filters, order: $order) {
    __typename
    items {
      __typename
      id
      name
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
      description
      slug
      coverImageUrl
      isPinnedToUserProfile(userId: $pinStatusUserId) @include(if: $includePinnedState)
      isPrivate
      numberOfElements
      shareUrl
      isFollowed(userId: $followerId)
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
      ...ListMetadata
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const UserPublicElementsDocument = `query UserPublicElements($userId: UserId!, $meta: ListMetadataInput!, $viewerId: UserId!) {
  __typename
  userPublicElements(userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      ...ElementTileDetails
    }
    meta {
      __typename
      ...ListMetadata
    }
  }
}

fragment ElementTileDetails on ElementTile {
  __typename
  ...ElementTileViewerPreview
  contentAccessibility
  createdAt
  isConnectedToCluster
  isFeatured
  isReadyToShow
  originalClusterId
  ownerId
  processingState
  source {
    __typename
    url
    title
    description
    isEditable
    isPublicDomain
    author {
      __typename
      username
      fullName
    }
  }
}

fragment ElementTileViewerPreview on ElementTile {
  ...FeedElementTile
  userContext(userId: $viewerId) {
    __typename
    connections {
      __typename
      meta {
        __typename
        count
      }
    }
    isPublicElement
  }
}

fragment FeedElementTile on ElementTile {
  __typename
  id
  slateId
  shareUrl
  contentType
  isReadyToShow
  contentAccessibility
  owner {
    __typename
    id
    avatarUrl
    verifiedProfile {
      __typename
      id
      slug
      name
      avatarUrl
      brand {
        __typename
        id
      }
    }
  }
  source {
    __typename
    sourceUrl: url
  }
  product {
    __typename
    id
    name
    description
    availability
    listPrice {
      __typename
      value
      currency
    }
    salePrice {
      __typename
      value
      currency
    }
    brand {
      __typename
      id
      name
      slug
    }
    offers {
      __typename
      url
      domain
    }
    categories {
      __typename
      id
      slug
    }
  }
  ... on MediaElementTile {
    __typename
    hasMoreMedia
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
    multipleMedia {
      __typename
      ...ElementTileMedia
    }
  }
  ... on ProductElementTile {
    __typename
    name
    brand
    description
    price {
      __typename
      value
      currency
    }
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on WebsiteElementTile {
    __typename
    articleTitle: title
    articleDescription: description
    generatedCaption {
      __typename
      text
    }
    media {
      __typename
      ...ElementTileMedia
    }
  }
  ... on TextElementTile {
    __typename
    text
    generatedCaption {
      __typename
      text
    }
  }
}

fragment ElementTileMedia on Media {
  __typename
  ... on StaticImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
  }
  ... on AnimatedImage {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    width
    height
    blurHash
    video {
      __typename
      url
      thumbnailUrl
    }
  }
  ... on Video {
    __typename
    aiGenerated
    notSafeForWorkStatus
    url
    isStored
    width
    height
    duration
    thumbnail {
      __typename
      url
      hash
    }
    mux {
      __typename
      playbackUrl
      mp4Url(quality: LOW)
    }
  }
}

fragment ListMetadata on ListMetadata {
  __typename
  count
  nextPageCursor
  pageCursor
  pageSize
}`;

export const V2InviteCollaboratorsDocument = `mutation V2InviteCollaborators($input: InviteCollaboratorsInput!) {
  __typename
  cluster {
    __typename
    inviteCollaborators(input: $input) {
      __typename
      ... on MutationResponse {
        __typename
        success
      }
    }
  }
}`;

export const ViewElementDocument = `mutation ViewElement($input: ViewElementInput!) {
  __typename
  element {
    view(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

export const OPERATION_NAMES = [
  'AcceptCollaboration',
  'AcknowledgeForYouViewed',
  'ActivityFeed',
  'ActivityUnreadState',
  'AddElementsToCluster',
  'BlockOtherUser',
  'BrandPriceRange',
  'BrandProducts',
  'BrandProfileScreen',
  'BrandTaxonomies',
  'BrandUserBySlug',
  'Categories',
  'CategoryElements',
  'ChangePassword',
  'ClusterConnections',
  'ClusterDetails',
  'CollaborationInvite',
  'ConfigureUserForYouFeed',
  'ConfirmAccountDeletion',
  'CreateCluster',
  'CreateCollaboratorInviteLink',
  'CreateElementFromImage',
  'CreateElementFromText',
  'CreateElementFromUrl',
  'CreateElementFromVideo',
  'DeclineCollaboration',
  'DeleteCollaborator',
  'DeleteElements',
  'DeregisterPushNotificationToken',
  'DiscoverCollaborators',
  'DislikeElement',
  'EditCluster',
  'EditElementsConnectionsToClusters',
  'EditPhoneNumber',
  'EditProfilePhoto',
  'EditUsername',
  'ElementConnectionClusters',
  'ElementConnectionProfiles',
  'ElementDetailsById',
  'ElementSavedState',
  'ElementVerifiedProfileAttribution',
  'FeaturedElements',
  'FollowCluster',
  'FollowUser',
  'FollowingFeed',
  'ForYouDefaultTopics',
  'ForYouDetailed',
  'ForgetAllGlobalSearchHistory',
  'ForgetGlobalSearchHistorySearchTerm',
  'ForgetGlobalSearchHistoryVisitedUser',
  'GetAllElementsUser',
  'GetBlockedUsers',
  'GetCategorySpotlights',
  'GetClusterElementsUser',
  'GetCollaborators',
  'GetCountryCode',
  'GetElementReadiness',
  'GetFeaturedSpotlights',
  'GetFollowedClusters',
  'GetFollowers',
  'GetFollowing',
  'GetForYouUserConfiguration',
  'GetMyProfile',
  'GetMySelectedTopicCount',
  'GetPublicElementById',
  'GetSignedUrl',
  'GetUserExperiments',
  'GetUserFollowSuggestions',
  'GetUserProfile',
  'GetUserSocialGraphSuggestions',
  'GetUsernameStatus',
  'GlobalSearchTypeaheadClusters',
  'InviteToCluster',
  'IsEmailTaken',
  'IsValidEmail',
  'LeaveCollaboration',
  'Login',
  'Logout',
  'MarkAllActivitiesAsRead',
  'MinimalAppVersion',
  'MoveConnectableClusters',
  'MoveElementPublicState',
  'MovePublicElementsClusterId',
  'MoveSubclusters',
  'Onboard',
  'PartnerProfileElements',
  'PinClusterToProfile',
  'RecentlyViewedProducts',
  'RecentlyViewedProductsCluster',
  'RecordElementEvent',
  'RefreshAccessToken',
  'Register',
  'RegisterPushNotificationToken',
  'RememberGlobalSearchHistorySearchTerm',
  'RememberGlobalSearchHistoryVisitedUser',
  'ReportCluster',
  'ReportManyElement',
  'ReportUser',
  'RequestAccountDeletion',
  'RequestPasswordReset',
  'ResetPassword',
  'RevokeCollaboratorInvite',
  'SearchAutocomplete',
  'SearchClusterElements',
  'SearchClusters',
  'SearchForCollaborator',
  'SearchForgetGlobalSearchHistoryVisitedCluster',
  'SearchGlobalElementTiles',
  'SearchGlobalElementsUser',
  'SearchGlobalSearchHistory',
  'SearchProfileElementTiles',
  'SearchRememberGlobalSearchHistoryVisitedCluster',
  'SearchStarters',
  'SearchUserClusters',
  'SearchUsers',
  'SearchesOverview',
  'SelectTopics',
  'SetAge',
  'SetElementSourceUrl',
  'SetGender',
  'ShoppingBrands',
  'ShoppingDepartment',
  'ShoppingDepartmentFeaturedBrands',
  'ShoppingDepartmentFeed',
  'ShoppingDepartmentProducts',
  'ShoppingDepartments',
  'SimilarElements',
  'SuggestUsernames',
  'SyncContactsBatch',
  'TopicCategories',
  'UnblockOtherUser',
  'UnfollowCluster',
  'UnfollowUser',
  'UnpinClusterFromProfile',
  'UpdateContentFilteringSettings',
  'UpdateProfile',
  'UserClusters',
  'UserPublicElements',
  'V2InviteCollaborators',
  'VerifiedProfilePopularElements',
  'VerifiedProfileRecentClusters',
  'VerifiedProfileScreen',
  'ViewElement',
] as const;
