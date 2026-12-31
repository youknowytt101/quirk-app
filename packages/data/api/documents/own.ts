/**
 * 【本版新增】自有后端的 GraphQL Document（参考版没有这些操作，以 server/ 的 SDL 为准，D-10）。
 * 手写维护，不是 codegen 生成的；服务端单测（server/test/documents.ts）同样读这个文件，用服务端 schema 校验。
 *
 * Pro 会员（2026-11-21 替代原付费合集 / 付费看图 / UCOIN，server/src/graphql/proSchema.ts）：Pro 状态（2026-11-24 去掉元素 Pro 状态查询 GetElementPro）。
 */

export const GetProStatusDocument = `query GetProStatus {
  proStatus {
    isPro
    expiresAt
    tier
  }
}`;

/** AI 积分（2026-12-23，server/src/graphql/creditSchema.ts，docs/PAYWALL_PLAN.md） */
export const GetCreditsDocument = `query GetCredits {
  credits {
    tier
    balance
    total
    base {
      remaining
    }
    pack {
      remaining
    }
    packs {
      id
      source
      remaining
      total
      expiresAt
    }
    periodEnd
    plans {
      tier
      base
    }
    packOffers {
      productId
      credits
    }
  }
}`;

export const GetCreditHistoryDocument = `query GetCreditHistory($cursor: String, $limit: Int, $flow: CreditFlow) {
  creditHistory(cursor: $cursor, limit: $limit, flow: $flow) {
    items {
      id
      kind
      title
      delta
      createdAt
      conversationId
      userId
      elementId
    }
    nextCursor
  }
}`;

/** 打赏（2026-12-24，个人主页）；requestId 重发只扣一次 */
export const TipUserDocument = `mutation TipUser($userId: UserId!, $amount: Int!, $requestId: ID!) {
  tipUser(userId: $userId, amount: $amount, requestId: $requestId) {
    balance
  }
}`;

/**
 * 游客身份（2026-12-13，server/src/modules/identity/guests.ts）：没登录时领一个，之后请求带 x-guest-token（data/api/guestSession.ts）。
 * 浏览类查询游客也能用；登录 / 注册时带着它，游客期间的浏览行为并进账号
 */
export const StartGuestSessionDocument = `mutation StartGuestSession {
  auth {
    startGuestSession {
      guestId
      guestToken
    }
  }
}`;
// ---- P5 上传：先登记上传拿 PUT 地址，传完带 uploadId 调参考版名字的 CreateElementFromImage / EditProfilePhoto / EditCluster（coverUploadId）----

/** 多选上传（2026-11-25）：几张图建成一组，每张一个元素，第一张在前（server/src/graphql/uploadSchema.ts createFromImages） */
export const CreateElementsFromImagesDocument = `mutation CreateElementsFromImages($input: CreateElementsFromImagesInput!) {
  element {
    createFromImages(input: $input) {
      id
    }
  }
}`;

/**
 * 元素页取组（参考版 schema ElementTile.group { id members primaryElementId }，参考版客户端还没用）：
 * 一条推文 / 一次多选上传的几张，每张是独立元素；元素页按组左右滑，从当前这张开始
 */
export const ElementGroupMembersDocument = `query ElementGroupMembers($id: ElementId!) {
  elementView(elementId: $id) {
    element {
      id
      group {
        id
        primaryElementId
        members {
          id
          ... on MediaElementTile {
            media {
              __typename
              url
              width
              height
              blurHash
            }
          }
        }
      }
    }
  }
}`;

export const CreateUploadDocument = `mutation CreateUpload($input: CreateUploadInput!) {
  media {
    createUpload(input: $input) {
      uploadId
      uploadUrl
      method
      headers {
        name
        value
      }
      expiresAt
    }
  }
}`;

// ---- 远程开关（Q-11，server/src/graphql/configSchema.ts）：启动 / 回前台时拉一次，存本地快照 ----

export const GetAppConfigDocument = `query GetAppConfig {
  appConfig {
    flags {
      key
      boolValue
      numberValue
    }
    minimalAppVersion
    updateRuntimeVersion(platform: "android")
    updatePublishedAt(platform: "android")
  }
  minimalAppVersion
}`;

/** 推荐的曝光批量上报（参考版走 SignalR hub 的 RecordImpressionsBatch，本版改 GraphQL；服务端 recommendationSchema） */
export const RecordImpressionsDocument = `mutation RecordImpressions($input: RecordImpressionsInput!) {
  impressions {
    recordBatch(input: $input) {
      success
    }
  }
}`;

/** 瀑布流加载指标上报（2026-12-12，服务端 clientMetricsSchema；前端 app/src/features/shared/tiles/feedLoadMetrics.ts） */
export const ReportFeedLoadDocument = `mutation ReportFeedLoad($input: FeedLoadReportInput!) {
  clientMetrics {
    reportFeedLoad(input: $input) {
      success
    }
  }
}`;

/**
 * 主页「作品 / 收藏」（2026-11-22 用户定：主页三栏 作品 / 收藏 / 合集）：参考版 UserPublicElements 原样加 origin 变量，
 * 服务端 userPublicElements(origin: WORKS | SAVED)。
 */
export const UserProfileElementsDocument = `query UserProfileElements($userId: UserId!, $meta: ListMetadataInput!, $viewerId: UserId!, $origin: ProfileElementOrigin) {
  __typename
  userPublicElements(userId: $userId, meta: $meta, origin: $origin) {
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

/**
 * 合集页「相似」（m3272 useClusterSimilarElements，参考版 inline gql，见 documents/referenceInline.ts 同名操作）。
 * 参考版文本只引用 ...ElementTileViewerPreview、没带 fragment 定义（参考版运行时拼接），服务端要求 Document 自带，
 * 所以这里是原文 + ElementTileViewerPreview / FeedElementTile / ElementTileMedia 三个 fragment（同 UserProfileElements）。
 * 服务端 clusterRecommendations（server/src/graphql/browseSchema.ts）。
 */
export const SimilarElementsForClusterDocument = `query SimilarElementsForCluster($clusterId: ClusterId!, $viewerId: UserId) {
    __typename
    clusterRecommendations(clusterId: $clusterId) {
      __typename
      elementsV2 {
        __typename
        items {
          __typename
          ...ElementTileViewerPreview
        }
        meta {
          __typename
          nextPageCursor
          count
        }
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

// ---- 聊天（本版自有功能，docs/CHAT_PLAN.md；server/src/graphql/chatSchema.ts） ----

export const GetChatConversationsDocument = `query GetChatConversations($first: Int, $after: String) {
  chatConversations(first: $first, after: $after) {
    items {
      ...ChatConversationFields
    }
    nextCursor
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const GetChatConversationDocument = `query GetChatConversation($id: ID!) {
  chatConversation(id: $id) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const GetChatMessagesDocument = `query GetChatMessages($conversationId: ID!, $first: Int, $before: String) {
  chatMessages(conversationId: $conversationId, first: $first, before: $before) {
    items {
      ...ChatMessageFields
    }
    nextCursor
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const GetChatUnreadTotalDocument = `query GetChatUnreadTotal {
  chatUnreadTotal
}`;

export const StartDirectChatDocument = `mutation StartDirectChat($userId: UserId!) {
  startDirectChat(userId: $userId) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const CreateGroupChatDocument = `mutation CreateGroupChat($name: String, $userIds: [UserId!]!) {
  createGroupChat(name: $name, userIds: $userIds) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const RenameGroupChatDocument = `mutation RenameGroupChat($conversationId: ID!, $name: String) {
  renameGroupChat(conversationId: $conversationId, name: $name) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const AddGroupChatMembersDocument = `mutation AddGroupChatMembers($conversationId: ID!, $userIds: [UserId!]!) {
  addGroupChatMembers(conversationId: $conversationId, userIds: $userIds) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const RemoveGroupChatMemberDocument = `mutation RemoveGroupChatMember($conversationId: ID!, $userId: UserId!) {
  removeGroupChatMember(conversationId: $conversationId, userId: $userId) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const LeaveGroupChatDocument = `mutation LeaveGroupChat($conversationId: ID!) {
  leaveGroupChat(conversationId: $conversationId)
}`;

export const SetGroupChatMemberRoleDocument = `mutation SetGroupChatMemberRole($conversationId: ID!, $userId: UserId!, $role: ChatRole!) {
  setGroupChatMemberRole(conversationId: $conversationId, userId: $userId, role: $role) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const SendChatMessageDocument = `mutation SendChatMessage(
  $conversationId: ID!
  $body: String
  $clientId: String!
  $imageUploadId: ID
  $replyToMessageId: ID
  $mentionUserIds: [UserId!]
) {
  sendChatMessage(
    conversationId: $conversationId
    body: $body
    clientId: $clientId
    imageUploadId: $imageUploadId
    replyToMessageId: $replyToMessageId
    mentionUserIds: $mentionUserIds
  ) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

/** 私信里转积分（2026-12-24）：发出一条带 transfer 的消息 */
export const SendCreditTransferDocument = `mutation SendCreditTransfer($conversationId: ID!, $amount: Int!, $clientId: ID!) {
  sendCreditTransfer(conversationId: $conversationId, amount: $amount, clientId: $clientId) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

/** 删除聊天（2026-12-07，会话列表左滑）：只对自己清空、标已读，会话从我的列表消失；对方再发消息会回来 */
export const ClearChatConversationDocument = `mutation ClearChatConversation($conversationId: ID!) {
  clearChatConversation(conversationId: $conversationId)
}`;

export const MarkChatReadDocument = `mutation MarkChatRead($conversationId: ID!, $messageId: ID!) {
  markChatRead(conversationId: $conversationId, messageId: $messageId) {
    ...ChatConversationFields
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const SendChatTypingDocument = `mutation SendChatTyping($conversationId: ID!) {
  sendChatTyping(conversationId: $conversationId)
}`;

export const RetractChatMessageDocument = `mutation RetractChatMessage($messageId: ID!) {
  retractChatMessage(messageId: $messageId) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

// ---- 聊天 C9（引用回复 / 表情回应 / @提及 / 编辑 / 转发 / 搜索，docs/CHAT_PLAN.md C9）----

export const EditChatMessageDocument = `mutation EditChatMessage($messageId: ID!, $body: String!, $mentionUserIds: [UserId!]) {
  editChatMessage(messageId: $messageId, body: $body, mentionUserIds: $mentionUserIds) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const AddChatReactionDocument = `mutation AddChatReaction($messageId: ID!, $emoji: String!) {
  addChatReaction(messageId: $messageId, emoji: $emoji) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const RemoveChatReactionDocument = `mutation RemoveChatReaction($messageId: ID!, $emoji: String!) {
  removeChatReaction(messageId: $messageId, emoji: $emoji) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const ForwardChatMessageDocument = `mutation ForwardChatMessage($messageId: ID!, $toConversationId: ID!) {
  forwardChatMessage(messageId: $messageId, toConversationId: $toConversationId) {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const SearchChatMessagesDocument = `query SearchChatMessages($query: String!, $first: Int, $after: String) {
  searchChatMessages(query: $query, first: $first, after: $after) {
    items {
      message {
        ...ChatMessageFields
      }
      conversation {
        ...ChatConversationFields
      }
    }
    nextCursor
  }
}

fragment ChatConversationFields on ChatConversation {
  id
  kind
  name
  unreadCount
  lastSeq
  lastActivityAt
  mentionedMe
  participants {
    userId
    role
    joinedAt
    lastReadSeq
    user {
      ...ChatUserFields
    }
  }
  lastMessage {
    ...ChatMessageFields
  }
}

fragment ChatMessageFields on ChatMessage {
  id
  conversationId
  seq
  senderId
  sender {
    ...ChatUserFields
  }
  body
  images {
    url
    width
    height
    blurhash
  }
  clientId
  createdAt
  deletedAt
  editedAt
  forwarded
  mentionUserIds
  replyTo {
    id
    senderId
    excerpt
    isImage
    isTransfer
    deleted
  }
  transfer {
    amount
  }
  reactions {
    emoji
    count
    userIds
  }
}

fragment ChatUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

// ---- 推荐关注卡片点 ×（本版自有，2026-11-23，聊天页顶部「发现用户」；server/src/graphql/writeSchema.ts）：不经 urql ----

export const DismissUserFollowSuggestionDocument = `mutation DismissUserFollowSuggestion($input: DismissFollowSuggestionInput!) {
  userProfile {
    dismissFollowSuggestion(input: $input) {
      success
    }
  }
}`;

// ---- 元素评论（本版自有功能，2026-11-27，server/src/graphql/commentsSchema.ts） ----

/** 互动面板：查看次数（头部）、收藏 / 下载 / 转发 / 评论数（图标排） */
export const ElementEngagementDocument = `query ElementEngagement($elementId: ElementId!) {
  elementEngagement(elementId: $elementId) {
    elementId
    createdAt
    viewCount
    saveCount
    downloadCount
    shareCount
    commentCount
  }
}`;

export const ElementCommentsDocument = `query ElementComments($elementId: ElementId!, $first: Int, $after: String, $sort: ElementCommentSort) {
  elementComments(elementId: $elementId, first: $first, after: $after, sort: $sort) {
    items {
      ...ElementCommentFields
      ownerReply {
        ...ElementCommentFields
      }
    }
    nextCursor
  }
}

fragment ElementCommentFields on ElementComment {
  id
  elementId
  parentId
  authorId
  author {
    ...CommentUserFields
  }
  replyToUser {
    ...CommentUserFields
  }
  body
  image {
    url
    width
    height
    blurhash
    notSafeForWorkStatus
  }
  createdAt
  likeCount
  likedByMe
  replyCount
  isElementOwner
  canDelete
  likedByElementOwner
}

fragment CommentUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const ElementCommentRepliesDocument = `query ElementCommentReplies($commentId: ID!, $first: Int, $after: String) {
  elementCommentReplies(commentId: $commentId, first: $first, after: $after) {
    items {
      ...ElementCommentFields
    }
    nextCursor
  }
}

fragment ElementCommentFields on ElementComment {
  id
  elementId
  parentId
  authorId
  author {
    ...CommentUserFields
  }
  replyToUser {
    ...CommentUserFields
  }
  body
  image {
    url
    width
    height
    blurhash
    notSafeForWorkStatus
  }
  createdAt
  likeCount
  likedByMe
  replyCount
  isElementOwner
  canDelete
  likedByElementOwner
}

fragment CommentUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const CreateElementCommentDocument = `mutation CreateElementComment($elementId: ElementId!, $body: String!, $replyToCommentId: ID, $imageUploadId: ID) {
  createElementComment(elementId: $elementId, body: $body, replyToCommentId: $replyToCommentId, imageUploadId: $imageUploadId) {
    ...ElementCommentFields
  }
}

fragment ElementCommentFields on ElementComment {
  id
  elementId
  parentId
  authorId
  author {
    ...CommentUserFields
  }
  replyToUser {
    ...CommentUserFields
  }
  body
  image {
    url
    width
    height
    blurhash
    notSafeForWorkStatus
  }
  createdAt
  likeCount
  likedByMe
  replyCount
  isElementOwner
  canDelete
  likedByElementOwner
}

fragment CommentUserFields on UserPublicProfile {
  id
  username
  fullName
  avatarUrl
  isPremium
}`;

export const DeleteElementCommentDocument = `mutation DeleteElementComment($commentId: ID!) {
  deleteElementComment(commentId: $commentId)
}`;

export const LikeElementCommentDocument = `mutation LikeElementComment($commentId: ID!) {
  likeElementComment(commentId: $commentId) {
    id
    likeCount
    likedByMe
  }
}`;

export const UnlikeElementCommentDocument = `mutation UnlikeElementComment($commentId: ID!) {
  unlikeElementComment(commentId: $commentId) {
    id
    likeCount
    likedByMe
  }
}`;

export const ReportElementCommentDocument = `mutation ReportElementComment($commentId: ID!, $reason: String) {
  reportElementComment(commentId: $commentId, reason: $reason)
}`;

/**
 * 动态列表（2026-11-27）：参考版 ActivityFeed（documents/reference.ts，勿手改）原文 + 两种评论通知
 * （UsersCommentedYourElementAggregatableActivity / UsersRepliedYourCommentAggregatableActivity，server/src/graphql/writeSchema.ts）。
 * 2026-11-29 加 @ 通知（UserMentionedYouInPostAtomicActivity，只取发帖人和元素 id）；2026-12-04 加引用 / 转发 / 投票截止三种（同样只取人和元素 id）；字段数贴着服务端 1200 限额，
 * 两个「倒数第二个人」去掉了没用到的 isPremium（mapActivity 不读）。
 * 由脚本从参考版复制生成，参考版 ActivityFeed 再变时这里要跟着重新生成
 */
export const ActivityFeedV2Document = `query ActivityFeedV2($filters: ActivityFeedFilters, $meta: ListMetadataInput!, $currentUserId: UserId) {
  __typename
  activityFeed(filters: $filters, meta: $meta) {
    __typename
    items {
      __typename
      id
      createdAt
      ownerId
      isRead
      ... on ClusterFollowActivity {
        __typename
        lastFollower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
        numberOfFollows
      }
      ... on ClusterCreateActivity {
        __typename
        creator {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
      }
      ... on ClusterFollowerClusterCreatedActivity {
        __typename
        creator {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
        numberOfFollowedClusters
      }
      ... on UserFollowerClusterCreatedActivity {
        __typename
        creator {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
      }
      ... on ClustersFollowedByUserActivity {
        __typename
        follower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        numberOfClusters
      }
      ... on UserFollowedActivity {
        __typename
        follower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
      ... on UsersFollowedYourClusterAggregatableActivity {
        __typename
        lastFollower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        secondToLastFollower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
        numberOfFollows
      }
      ... on UserFollowedYourClustersAggregatableActivity {
        __typename
        follower {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        numberOfClusters
      }
      ... on UserConnectedYourElementAggregatableActivity {
        __typename
        lastConnectedUser {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        secondToLastConnectedUser {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        elementTile {
          __typename
          ...FeedElementTile
        }
        numberOfConnections
      }
      ... on UsersCommentedYourElementAggregatableActivity {
        __typename
        lastCommenter {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
        }
        secondToLastCommenter {
          __typename
          id
          username
          avatarUrl
          isFollowed(followerId: $currentUserId)
        }
        elementTile {
          __typename
          ...FeedElementTile
        }
        numberOfComments
      }
      ... on UsersRepliedYourCommentAggregatableActivity {
        __typename
        lastReplier {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
        }
        secondToLastReplier {
          __typename
          id
          username
          avatarUrl
          isFollowed(followerId: $currentUserId)
        }
        elementTile {
          __typename
          ...FeedElementTile
        }
        numberOfReplies
      }
      ... on UsersTippedYouAggregatableActivity {
        __typename
        lastTipper {
          id
          username
          avatarUrl
        }
        numberOfTippers
      }
      ... on UserMentionedYouInPostAtomicActivity {
        __typename
        mentioner {
          id
          username
          avatarUrl
        }
        elementTile {
          id
        }
      }
      ... on UserConnectedElementThroughYouAggregatableActivity {
        __typename
        lastConnectedUser {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        secondToLastConnectedUser {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        elementTile {
          __typename
          ...FeedElementTile
        }
        numberOfConnections
      }
      ... on ImportCompleteAtomicActivity {
        __typename
        cluster {
          __typename
          id
          name
          coverImageUrl
        }
        numberOfElements
        source
      }
      ... on ElementConnectionActivity {
        __typename
        lastUserThatConnected {
          __typename
          id
          username
          avatarUrl
          isPremium
          isFollowed(followerId: $currentUserId)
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
        elementTile {
          __typename
          ...FeedElementTile
        }
        numberOfConnections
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

// ---- 首页侧边栏（本版 11-28）：浏览历史 / 下载记录 / 我的数据（server/src/graphql/creatorSchema.ts）----

/** 我的浏览历史（本版 11-28，首页侧边栏；server/src/graphql/browseSchema.ts myViewHistory）；片段同 UserProfileElements */
export const MyViewHistoryDocument = `query MyViewHistory($meta: ListMetadataInput!, $viewerId: UserId!) {
  myViewHistory(meta: $meta) {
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
}
`;

/** 我的下载记录（本版 11-28，首页侧边栏；server/src/graphql/browseSchema.ts myDownloadHistory）；片段同 UserProfileElements */
export const MyDownloadHistoryDocument = `query MyDownloadHistory($meta: ListMetadataInput!, $viewerId: UserId!) {
  myDownloadHistory(meta: $meta) {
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
}
`;

/** 我的数据：总数 / 近 days 天 / 上一周期（12-15，环比用）/ 每日（2026-11-28 统一口径，query 名保留 myCreatorStats） */
export const MyCreatorStatsDocument = `query MyCreatorStats($days: Int, $utcOffsetMinutes: Int) {
  myCreatorStats(days: $days, utcOffsetMinutes: $utcOffsetMinutes) {
    days
    since
    totals {
      elements
      views
      saves
      downloads
      shares
      comments
      followers
      clusters
      clusterFollows
    }
    recent {
      elements
      views
      saves
      downloads
      shares
      comments
      followers
      clusters
      clusterFollows
    }
    previous {
      elements
      views
      saves
      downloads
      shares
      comments
      followers
      clusters
      clusterFollows
    }
    daily {
      date
      views
      saves
      downloads
      shares
      comments
      followers
      clusters
      clusterFollows
    }
  }
}`;

/** 我的数据：我的合集排行（2026-11-28；12-15 起带 days 跟着区间走） */
export const MyTopClustersDocument = `query MyTopClusters($sort: ClusterMetric!, $meta: ListMetadataInput!, $days: Int, $utcOffsetMinutes: Int) {
  myTopClusters(sort: $sort, meta: $meta, days: $days, utcOffsetMinutes: $utcOffsetMinutes) {
    items {
      cluster {
        id
        name
        coverImageUrl
      }
      follows
      elements
    }
    meta {
      count
      nextPageCursor
      pageCursor
      pageSize
    }
  }
}`;

/** 我的数据：我的元素排行（12-15 起带 days 跟着区间走）；片段同 UserProfileElements */
export const MyTopElementsDocument = `query MyTopElements($sort: CreatorMetric!, $meta: ListMetadataInput!, $viewerId: UserId!, $days: Int, $utcOffsetMinutes: Int) {
  myTopElements(sort: $sort, meta: $meta, days: $days, utcOffsetMinutes: $utcOffsetMinutes) {
    items {
      element {
        __typename
        ...ElementTileDetails
      }
      views
      saves
      downloads
      shares
      comments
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
}
`;

/** 首页发现页频道 feed（2026-11-29，服务端 content/channels.ts channelElements；元素片段同 CategoryElements） */
export const ChannelElementsDocument = `query ChannelElements($channel: String!, $meta: ListMetadataInput!) {
  __typename
  channelElements(channel: $channel, meta: $meta) {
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

/** 搜索页「探索」（2026-12-23，服务端 discovery/trending.ts）：话题 + 几张配图 */
export const ExploreTopicsDocument = `query ExploreTopics {
  __typename
  exploreTopics {
    __typename
    name
    postCount
    elements {
      __typename
      ...FeedElementTile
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
}`;

/** 首页话题面板的话题广场（2026-12-04，服务端 content/topics.ts topicSquare）：全部 #话题按热度（公开帖子数）排 */
export const TopicSquareDocument = `query TopicSquare {
  topicSquare {
    name
    postCount
    hot
  }
}`;

/** 搜索页的热门话题榜（2026-12-22，服务端 discovery/trending.ts）；postCount 是近 7 天的帖子数 */
export const TrendingTopicsDocument = `query TrendingTopics {
  trendingTopics {
    name
    postCount
    hot
  }
}`;

/** 首页频道面板热门关键词的译文（2026-12-06，服务端 content/topicTranslations.ts，DeepL；lang 是 App 界面语言代码） */
export const TopicSquareTranslationsDocument = `query TopicSquareTranslations($lang: String!, $pinned: [String!]) {
  topicSquareTranslations(lang: $lang, pinned: $pinned) {
    available
    items {
      name
      text
    }
  }
}`;

/** 元素页互动面板的帖子标题 / 正文（2026-11-29，ElementTile.post，服务端 content/posts.ts） */
export const ElementPostDocument = `query ElementPost($id: ElementId!) {
  elementView(elementId: $id) {
    element {
      __typename
      id
      ... on MediaElementTile {
        post {
          ...ElementPostFields
        }
      }
      ... on TextElementTile {
        post {
          ...ElementPostFields
        }
      }
      ... on WebsiteElementTile {
        post {
          ...ElementPostFields
        }
      }
    }
  }
}

fragment ElementPostFields on ElementPost {
  id
  title
  body
  visibility
  topics
  mentions {
    userId
    username
  }
  article {
    title
    coverElementId
    blocks {
      type
      text
      elementId
    }
  }
}`;

/** 首页频道栏：服务端下发的频道目录 + 自己的「我的频道」顺序（2026-11-29，服务端 users/profiles.ts getHomeChannels） */
export const HomeChannelsDocument = `query HomeChannels {
  __typename
  homeChannels {
    __typename
    catalog {
      __typename
      key
      fixed
    }
    mine
    feedLayout
    profileLayout
  }
}`;

/** 「我的频道」整列表覆盖（2026-11-29）；返回服务端规范化后的那份 */
export const SetHomeChannelsDocument = `mutation SetHomeChannels($input: SetHomeChannelsInput!) {
  __typename
  user {
    __typename
    setHomeChannels(input: $input) {
      __typename
      success
      channels
    }
  }
}`;

/** 看主页「帖子」用的样式（2026-12-22，看的人选、跟账号走；服务端 users/profiles.ts setProfileFeedLayout） */
export const SetProfileFeedLayoutDocument = `mutation SetProfileFeedLayout($layout: ProfileFeedLayout!) {
  __typename
  user {
    __typename
    setProfileFeedLayout(layout: $layout) {
      __typename
      success
    }
  }
}`;

/** 隐藏 30 天 / 屏蔽作者 / 取消（2026-12-23，服务端 modules/access/mutes.ts） */
export const SetUserMuteDocument = `mutation SetUserMute($input: SetUserMuteInput!) {
  __typename
  user {
    __typename
    setUserMute(input: $input) {
      __typename
      success
    }
  }
}`;

/** 主页背景图（2026-12-22）；uploadId 不给 = 去掉 */
export const EditProfileBannerDocument = `mutation EditProfileBanner($input: EditProfileBannerInput!) {
  __typename
  auth {
    __typename
    editProfileBanner(input: $input) {
      __typename
      id
      bannerUrl
    }
  }
}`;

/** 首页信息流布局（2026-12-17，侧边栏切换，跟账号走；服务端 users/profiles.ts setHomeFeedLayout） */
export const SetHomeFeedLayoutDocument = `mutation SetHomeFeedLayout($layout: HomeFeedLayout!) {
  __typename
  user {
    __typename
    setHomeFeedLayout(layout: $layout) {
      __typename
      success
    }
  }
}`;

/** 关注流最前面几条（2026-12-21）：只取 id 和作者头像，判断有没有新帖（queries/followingHead） */
export const FollowingTimelineHeadDocument = `query FollowingTimelineHead($userId: UserId!, $meta: ListMetadataInput!) {
  __typename
  followingTimeline(userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      element {
        __typename
        id
        owner {
          __typename
          id
          avatarUrl
        }
      }
    }
  }
}`;

/** 关注流（2026-12-21）：关注的人发布的 + 他们收藏的帖子，一条一格、严格按时间（服务端 discovery/feeds.ts followingTimeline） */
export const FollowingTimelineDocument = `query FollowingTimeline($userId: UserId!, $meta: ListMetadataInput!) {
  __typename
  followingTimeline(userId: $userId, meta: $meta) {
    __typename
    items {
      __typename
      element {
        __typename
        ...FeedElementTile
      }
      savedBy {
        __typename
        id
        fullName
        username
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

/** 撤销不感兴趣（2026-12-21，时间线收起条） */
export const UndoDislikeElementDocument = `mutation UndoDislikeElement($input: DislikeElementInput!) {
  element {
    undoDislike(input: $input) {
      success
      __typename
    }
    __typename
  }
}`;

/** 正在屏幕上的帖子的译文（2026-12-22，server graphql/browseSchema.ts elementTranslations）：服务端挂着等，有一条好了就回 */
export const ElementTranslationsDocument = `query ElementTranslations($elementIds: [ElementId!]!, $lang: String!) {
  __typename
  elementTranslations(elementIds: $elementIds, lang: $lang) {
    __typename
    elementId
    translation {
      __typename
      status
      text
      sourceLang
    }
  }
}
`;

/**
 * 首页时间线卡片（2026-12-17，单列布局）：feed 只带格子要的字段，卡片的作者 / 时间 / 文案 / 计数 / 组里其他几张按一页元素 id 成批补
 * （服务端 browseSchema elementTiles，只回看得见的）。组成员带 FeedElementTile，同网格格子一样映射（多图网格用）
 */
export const HomeTimelineCardsDocument = `query HomeTimelineCards($elementIds: [ElementId!]!, $userId: UserId, $lang: String!) {
  __typename
  elementTiles(elementIds: $elementIds) {
    __typename
    id
    createdAt
    owner {
      __typename
      id
      name
      fullName
      username
      avatarUrl
      isPremium
      isFollowed(followerId: $userId)
      viewerMute
    }
    post {
      __typename
      id
      title
      body
      mentions {
        __typename
        userId
        username
      }
      article {
        __typename
        title
        coverElementId
      }
      translation(lang: $lang) {
        __typename
        status
        text
        sourceLang
      }
    }
    engagementSummary {
      __typename
      commentCount
      saveCount
    }
    userContext(userId: $userId) {
      __typename
      connections {
        __typename
        meta {
          __typename
          count
        }
      }
    }
    ... on MediaElementTile {
      generatedCaption {
        __typename
        text
      }
    }
    group {
      __typename
      id
      members {
        ...FeedElementTile
      }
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
`;

/** 附近的人（2026-12-06，聊天页「添加微信朋友」下面那一行进去；服务端 users/nearby.ts）：近的在前，自己没开时 enabled = false */
export const NearbyPeopleDocument = `query NearbyPeople($viewerId: UserId) {
  __typename
  nearbyPeople {
    __typename
    enabled
    people {
      __typename
      distanceWithin
      user {
        __typename
        id
        username
        fullName
        avatarUrl
        isPremium
        isVerifiedProfile
        isFollowed(followerId: $viewerId)
      }
    }
  }
}`;

/** 附近的人：上报自己的位置（= 打开，之后自己也出现在别人的列表里） */
export const UpdateNearbyLocationDocument = `mutation UpdateNearbyLocation($input: UpdateNearbyLocationInput!) {
  __typename
  user {
    __typename
    updateNearbyLocation(input: $input) {
      __typename
      success
    }
  }
}`;

/** 附近的人：清除位置并退出 */
export const ClearNearbyLocationDocument = `mutation ClearNearbyLocation {
  __typename
  user {
    __typename
    clearNearbyLocation {
      __typename
      success
    }
  }
}`;

/** 推送：登记这台设备的 FCM 令牌（参考版 RegisterPushNotificationToken 的形状，本版多带 locale，推送文案按它出） */
export const RegisterPushNotificationTokenDocument = `mutation RegisterPushNotificationToken($input: RegisterPushNotificationTokenInput!) {
  __typename
  pushNotificationToken {
    __typename
    register(input: $input) {
      __typename
      success
    }
  }
}`;

/** 推送：注销这台设备的令牌（登出前，参考版 DeregisterPushNotificationToken） */
export const DeregisterPushNotificationTokenDocument = `mutation DeregisterPushNotificationToken($input: DeregisterPushNotificationTokenInput!) {
  __typename
  pushNotificationToken {
    __typename
    deregister(input: $input) {
      __typename
      success
    }
  }
}`;

/** 当前账号是不是超级管理员（server/src/graphql/superAdminSchema.ts）；加采集作者 2026-12-22 起走 AI 页的「采集」卡片，不再有单独的接口调用 */
export const CanCollectAuthorsDocument = `query CanCollectAuthors {
  canCollectAuthors
}`;

/** 超级管理员删掉元素所在的整条帖子（2026-12-22，server/src/graphql/superAdminSchema.ts），回删掉的全部元素 id */
export const AdminDeletePostDocument = `mutation AdminDeletePost($elementId: ElementId!) {
  adminDeletePost(elementId: $elementId)
}`;

/** 超级管理员删账号，不能恢复 */
export const AdminDeleteUserDocument = `mutation AdminDeleteUser($userId: UserId!) {
  adminDeleteUser(userId: $userId) {
    success
  }
}`;

/** 超级管理员：游戏仓库（2026-12-27，server/src/graphql/superAdminSchema.ts），送审过的游戏，等审的在前 */
export const GameRepositoryDocument = `query GameRepository {
  gameRepository {
    __typename
    id
    slug
    title
    category
    genre
    description {
      lang
      text
    }
    icon {
      key
      url
      width
      height
    }
    cover {
      key
      url
      width
      height
    }
    owner
    state
    reason
    version {
      __typename
      id
      seq
      status
      sizeBytes
      notes
      createdAt
      submittedAt
      scanning
    }
    liveSeq
    updatedAt
  }
}`;

/** 超级管理员审仓库里的游戏：PUBLISH 上架 / RETURN 退回（要写原因）/ TAKE_DOWN 下架 */
export const ReviewRepositoryGameDocument = `mutation ReviewRepositoryGame($gameId: ID!, $op: RepositoryGameOp!, $reason: String) {
  reviewRepositoryGame(gameId: $gameId, op: $op, reason: $reason) {
    __typename
    id
    slug
    title
    category
    genre
    description {
      lang
      text
    }
    icon {
      key
      url
      width
      height
    }
    cover {
      key
      url
      width
      height
    }
    owner
    state
    reason
    version {
      __typename
      id
      seq
      status
      sizeBytes
      notes
      createdAt
      submittedAt
      scanning
    }
    liveSeq
    updatedAt
  }
}`;

/** 游戏页：游戏报了 ready（记这一局的加载时长，排序信号之一；游客也能调） */
export const GameLoadedDocument = `mutation GameLoaded($playId: ID!) {
  gameLoaded(playId: $playId)
}`;

/** 详情页点赞 / 取消（要登录） */
export const SetGameLikeDocument = `mutation SetGameLike($gameId: ID!, $liked: Boolean!) {
  setGameLike(gameId: $gameId, liked: $liked)
}`;

/** 开发者后台「数据」：游玩、玩家、平均时长、次日回访、点赞、测试玩家、最近 100 条正式成绩（format 按榜单显示） */
export const GameDashboardDocument = `query GameDashboard($gameId: ID!) {
  gameDashboard(gameId: $gameId) {
    plays
    players
    avgMs
    loadMs
    retention
    likes
    testers
    scores {
      board
      format
      playId
      username
      value
    }
  }
}`;

/** 开发者后台：加 / 删测试玩家（target 是用户名）、删一条成绩、清整个榜（target 是榜单 id） */
export const ManageGameDocument = `mutation ManageGame($gameId: ID!, $op: GameAdminOp!, $target: String!, $playId: ID) {
  manageGame(gameId: $gameId, op: $op, target: $target, playId: $playId)
}`;

/**
 * 游廊（2026-12-19，server/src/graphql/gamesSchema.ts）：探索页「游廊」的站外网页游戏卡片，点了跳到游戏网页。
 * 游客也能看、也能点；点开时 RecordGameView 计浏览量（服务端同一个人 30 分钟内只算一次）。带 __typename 让计数回来卡片跟着变
 */
export const GamesDocument = `query Games($category: String) {
  games(category: $category) {
    __typename
    id
    kind
    category
    title
    url
    genre
    viewCount
    playCount
    authorName
    cover {
      url
      width
      height
    }
  }
}`;

/** 作者主页「游戏」栏（2026-12-20，GAME_PUBLISHING 第 10 节）：这个人上架的游戏和工具 */
export const UserGamesDocument = `query UserGames($userId: ID!) {
  userGames(userId: $userId) {
    __typename
    id
    kind
    category
    title
    url
    genre
    viewCount
    playCount
    cover {
      url
      width
      height
    }
  }
}`;

/** 举报玩家游戏 / 工具（2026-12-20，GAME_PUBLISHING 8.4）：详情页 / 游戏页「更多 → 举报」 */
export const ReportGameDocument = `mutation ReportGame($input: ReportGameInput!) {
  reportGame(input: $input)
}`;

export const RecordGameViewDocument = `mutation RecordGameView($gameId: ID!) {
  recordGameView(gameId: $gameId) {
    __typename
    id
    viewCount
  }
}`;

// ---- 玩家游戏（2026-12-19，docs/GAME_PUBLISHING.md；详情 / 游戏页 / 开发者后台，server/src/graphql/gamesSchema.ts） ----

export const GameDetailDocument = `query GameDetail($id: ID, $slug: String) {
  gameDetail(id: $id, slug: $slug) {
    likes
    liked
    releaseNotes
    slug
    orientation
    maxPlayers
    updatedAt
    game {
      __typename
      id
      kind
      category
      title
      url
      genre
      viewCount
      playCount
      cover {
        url
        width
        height
      }
    }
    author {
      id
      username
      fullName
      avatarUrl
    }
    description {
      lang
      text
    }
    screenshots {
      url
      width
      height
    }
    leaderboards {
      id
      order
      format
    }
  }
}`;

export const StartGameSessionDocument = `mutation StartGameSession($input: StartGameSessionInput!) {
  startGameSession(input: $input) {
    playId
    sessionToken
    launchUrl
    expiresAt
    env
    orientation
    manifestJson
    player {
      playerId
      nickname
      avatarUrl
      guest
      guestTag
    }
  }
}`;

export const RefreshGameSessionDocument = `mutation RefreshGameSession($playId: ID!) {
  refreshGameSession(playId: $playId) {
    playId
    sessionToken
    launchUrl
    expiresAt
    env
    orientation
    manifestJson
    player {
      playerId
      nickname
      avatarUrl
      guest
      guestTag
    }
  }
}`;

export const EndGameSessionDocument = `mutation EndGameSession($playId: ID!) {
  endGameSession(playId: $playId)
}`;

export const GameLeaderboardDocument = `query GameLeaderboard($input: GameLeaderboardInput!) {
  gameLeaderboard(input: $input) {
    order
    entries {
      rank
      playerId
      userId
      nickname
      avatarUrl
      guest
      guestTag
      value
      me
    }
    me {
      rank
      value
    }
  }
}`;

export const MyGamesDocument = `query MyGames {
  myGames {
    __typename
    id
    category
    slug
    status
    statusReason
    siteUrl
    playCount
    createdAt
    pendingListingInReview
    listing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    pendingListing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    listingReview {
      verdict
      reasons {
        rule
        detail
      }
    }
    liveVersion {
      __typename
      id
    }
    versions {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
    }
  }
  myGameStorage {
    usedBytes
    limitBytes
    games
    gamesLimit
  }
}`;

export const MyGameDocument = `query MyGame($id: ID!) {
  myGame(id: $id) {
    __typename
    id
    category
    slug
    status
    statusReason
    siteUrl
    playCount
    createdAt
    pendingListingInReview
    listing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    pendingListing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    listingReview {
      verdict
      reasons {
        rule
        detail
      }
    }
    liveVersion {
      __typename
      id
    }
    versions {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
    }
  }
}`;

export const CreateGameDocument = `mutation CreateGame($input: CreateGameInput!) {
  createGame(input: $input) {
    __typename
    id
    category
    slug
    status
    statusReason
    siteUrl
    playCount
    createdAt
    pendingListingInReview
    listing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    pendingListing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    listingReview {
      verdict
      reasons {
        rule
        detail
      }
    }
    liveVersion {
      __typename
      id
    }
    versions {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
    }
  }
}`;

export const UpdateGameListingDocument = `mutation UpdateGameListing($input: UpdateGameListingInput!) {
  updateGameListing(input: $input) {
    __typename
    id
    category
    slug
    status
    statusReason
    siteUrl
    playCount
    createdAt
    pendingListingInReview
    listing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    pendingListing {
      title
      genre
      description {
        lang
        text
      }
      icon {
        key
        url
        width
        height
      }
      cover {
        key
        url
        width
        height
      }
    }
    listingReview {
      verdict
      reasons {
        rule
        detail
      }
    }
    liveVersion {
      __typename
      id
    }
    versions {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
    }
  }
}`;

export const CreateGameVersionDocument = `mutation CreateGameVersion($input: CreateGameVersionInput!) {
  createGameVersion(input: $input) {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
  }
}`;

export const ImportGameVersionDocument = `mutation ImportGameVersion($input: ImportGameVersionInput!) {
  importGameVersion(input: $input) {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
  }
}`;

export const DeleteGameVersionDocument = `mutation DeleteGameVersion($versionId: ID!) {
  deleteGameVersion(versionId: $versionId)
}`;

export const SubmitGameVersionDocument = `mutation SubmitGameVersion($versionId: ID!, $notes: String) {
  submitGameVersion(versionId: $versionId,notes:$notes) {
      __typename
      id
      seq
      status
      hash
      sizeBytes
      live
      createdAt
      submittedAt
      approvedAt
      checkReport {
        ok
        fileCount
        totalBytes
        firstLoadBytes
        usesSdk
        strippedPrefix
        issues {
          level
          rule
          message
          file
          line
        }
      }
      review {
        stage
        verdict {
          verdict
          reasons {
            rule
            detail
          }
        }
      }
  }
}`;

// ---- AI 助手（本版自有，2026-12-17，server/src/graphql/assistantSchema.ts；一轮对话走 POST /assistant/stream，不在这里） ----

export const AssistantStatusDocument = `query AssistantStatus {
  assistantStatus {
    available
    source
    isGuest
    thinkingSupported
    fastOnly
    chatLimit
    chatUsed
    imageAvailable
    imageLimit
    imageUsed
    resetsAt
    ownProviderSupported
    ownProviderBroken
  }
}`;

export const AssistantModelsDocument = `query AssistantModels {
  assistantModels {
    id
    isDefault
    proOnly
    rate
  }
}`;

export const AssistantConversationsDocument = `query AssistantConversations($cursor: String, $limit: Int) {
  assistantConversations(cursor: $cursor, limit: $limit) {
    items {
      id
      title
      space
      createdAt
      updatedAt
    }
    nextCursor
  }
}`;

export const AssistantMessagesDocument = `query AssistantMessages($conversationId: ID!, $beforeSeq: Int, $limit: Int) {
  assistantMessages(conversationId: $conversationId, beforeSeq: $beforeSeq, limit: $limit) {
    conversation {
      id
      title
      space
      createdAt
      updatedAt
    }
    items {
      id
      seq
      role
      kind
      content
      reasoning
      sources {
        n
        url
        title
        site
      }
      status
      errorCode
      rating
      images {
        url
        width
        height
      }
      actions {
        ...AssistantActionFields
      }
      createdAt
    }
    hasMore
  }
}

fragment AssistantActionFields on AssistantAction {
  id
  name
  group
  status
  errorCode
  args
  result
  canUndo
  createdAt
  images {
    url
    width
    height
  }
  elements {
    __typename
    id
    ... on MediaElementTile {
      media {
        __typename
        url
        width
        height
        blurHash
        notSafeForWorkStatus
      }
    }
  }
}`;

export const AssistantProviderDocument = `query AssistantProvider {
  assistantProvider {
    enabled
    baseUrl
    dialect
    chatModel
    visionModel
    imageModel
    apiKeyHint
  }
}`;

export const RenameAssistantConversationDocument = `mutation RenameAssistantConversation($id: ID!, $title: String!) {
  assistant {
    renameConversation(id: $id, title: $title) {
      id
      title
      space
      createdAt
      updatedAt
    }
  }
}`;

export const RateAssistantMessageDocument = `mutation RateAssistantMessage($id: ID!, $rating: Int!) {
  assistant {
    rateMessage(id: $id, rating: $rating) {
      success
    }
  }
}`;

export const ReportAssistantMessageDocument = `mutation ReportAssistantMessage($id: ID!, $reason: String!, $comment: String) {
  assistant {
    reportMessage(id: $id, reason: $reason, comment: $comment) {
      success
    }
  }
}`;

export const ReportPostAnalysisDocument = `mutation ReportPostAnalysis($elementId: ID!, $lang: String!, $reason: String!, $comment: String) {
  assistant {
    reportPostAnalysis(elementId: $elementId, lang: $lang, reason: $reason, comment: $comment) {
      success
    }
  }
}`;

export const DeleteAssistantConversationDocument = `mutation DeleteAssistantConversation($id: ID!) {
  assistant {
    deleteConversation(id: $id) {
      success
    }
  }
}`;

export const DeleteAllAssistantConversationsDocument = `mutation DeleteAllAssistantConversations {
  assistant {
    deleteAllConversations {
      success
    }
  }
}`;

export const SaveAssistantProviderDocument = `mutation SaveAssistantProvider($input: AssistantProviderInput!) {
  assistant {
    saveProvider(input: $input) {
      enabled
      baseUrl
      dialect
      chatModel
      visionModel
      imageModel
      apiKeyHint
    }
  }
}`;

export const RemoveAssistantProviderDocument = `mutation RemoveAssistantProvider {
  assistant {
    removeProvider {
      success
    }
  }
}`;

// AI 操作（2026-12-17，docs/ASSISTANT_PLAN.md 第 9 节）：操作卡片、确认 / 撤销、权限

export const AssistantActionDocument = `query AssistantAction($id: ID!) {
  assistantAction(id: $id) {
    ...AssistantActionFields
  }
}

fragment AssistantActionFields on AssistantAction {
  id
  name
  group
  status
  errorCode
  args
  result
  canUndo
  createdAt
  images {
    url
    width
    height
  }
  elements {
    __typename
    id
    ... on MediaElementTile {
      media {
        __typename
        url
        width
        height
        blurHash
        notSafeForWorkStatus
      }
    }
  }
}`;

export const DecideAssistantActionDocument = `mutation DecideAssistantAction($id: ID!, $decision: AssistantActionDecision!, $edits: String) {
  assistant {
    decideAction(id: $id, decision: $decision, edits: $edits) {
      ...AssistantActionFields
    }
  }
}

fragment AssistantActionFields on AssistantAction {
  id
  name
  group
  status
  errorCode
  args
  result
  canUndo
  createdAt
  images {
    url
    width
    height
  }
  elements {
    __typename
    id
    ... on MediaElementTile {
      media {
        __typename
        url
        width
        height
        blurHash
        notSafeForWorkStatus
      }
    }
  }
}`;

export const UndoAssistantActionDocument = `mutation UndoAssistantAction($id: ID!) {
  assistant {
    undoAction(id: $id) {
      ...AssistantActionFields
    }
  }
}

fragment AssistantActionFields on AssistantAction {
  id
  name
  group
  status
  errorCode
  args
  result
  canUndo
  createdAt
  images {
    url
    width
    height
  }
  elements {
    __typename
    id
    ... on MediaElementTile {
      media {
        __typename
        url
        width
        height
        blurHash
        notSafeForWorkStatus
      }
    }
  }
}`;

export const AssistantPermissionsDocument = `query AssistantPermissions {
  assistantPermissions {
    group
    mode
    modes
  }
}`;

export const SetAssistantPermissionDocument = `mutation SetAssistantPermission($group: AssistantPermissionGroup!, $mode: AssistantPermissionMode!) {
  assistant {
    setPermission(group: $group, mode: $mode) {
      group
      mode
      modes
    }
  }
}`;

export const TestAssistantProviderDocument = `mutation TestAssistantProvider($input: AssistantProviderTestInput!) {
  assistant {
    testProvider(input: $input) {
      ok
      errorCode
    }
  }
}`;

/** 视频页往上滑的下一个：和正在看的相似的视频（2026-12-24） */
export const SimilarVideosDocument = `query SimilarVideos($elementIds: [ElementId!]!, $meta: ListMetadataInput!, $viewerId: UserId) {
  __typename
  similarElementsV2(elementIds: $elementIds, meta: $meta, videosOnly: true) {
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

/** 开发者：连着我账号的命令行（quirk login，2026-12-27，server/src/graphql/gamesSchema.ts） */
export const CommandLinesDocument = `query CommandLines {
  commandLines {
    __typename
    id
    device
    createdAt
    lastUsedAt
  }
}`;

/** quirk login 打开的网页：这个码是哪台电脑来要的 */
export const CommandLineRequestDocument = `query CommandLineRequest($code: String!) {
  commandLineRequest(code: $code) {
    __typename
    code
    device
  }
}`;

export const ApproveCommandLineDocument = `mutation ApproveCommandLine($code: String!) {
  approveCommandLine(code: $code)
}`;

export const DisconnectCommandLineDocument = `mutation DisconnectCommandLine($id: ID!) {
  disconnectCommandLine(id: $id)
}`;
