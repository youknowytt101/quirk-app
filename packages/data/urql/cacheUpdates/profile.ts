/**
 * 主页 / 用户相关的缓存更新（m1733，逐函数照字节码重写；字段名 / 类型名常量是原模块的 _closure0_slot2 / slot3）。
 *
 * S4 子批 15 接了：
 * - updateUserProfileFollowState（userFollow.create / delete，m1721 只在 success === true 时调，delta ±1）
 * - updateUserProfileBlockedState（user.blockOtherUser / unblockOtherUser）
 * S4 子批 18 接了：
 * - updateUserProfileDetails（user.updateProfile，success === true 时）
 * - updateUsername（auth.editUsername，用结果里的 { id, username }）
 * - updateCurrentUserAge / Gender（user.setAge / setGender，success === true 时）
 */
import type { FastCacheApi } from '../fastCacheExchange';
import {
  ROOT_QUERY_ENTITY_KEY,
  isEntityRef,
  isEntityRefList,
  isStoredObject,
  isStoredRecord,
  makeDefaultEntityKey,
  readStoredObjectNumber,
  readStringField,
  type EntityRef,
} from './element';

/** 原 _closure0_slot2 */
const TYPENAMES = {
  publicProfile: 'UserPublicProfile',
  socialLinks: 'UserProfileSocialLinks',
  user: 'User',
} as const;

/** 原 _closure0_slot3（只列本批用到的） */
const FIELDS = {
  avatarUrl: 'avatarUrl',
  blockedUsers: 'blockedUsers',
  fullName: 'fullName',
  isBlockedByUser: 'isBlockedByUser',
  isFollowed: 'isFollowed',
  items: 'items',
  name: 'name',
  numberOfFollowers: 'numberOfFollowers',
  statistics: 'statistics',
  username: 'username',
  age: 'age',
  bio: 'bio',
  birthday: 'birthday',
  countryCode: 'countryCode',
  email: 'email',
  gender: 'gender',
  id: 'id',
  instagram: 'instagram',
  instagramUrl: 'instagramUrl',
  socialLinks: 'socialLinks',
  spotify: 'spotify',
  tikTok: 'tikTok',
  tiktokUrl: 'tiktokUrl',
  twitter: 'twitter',
  twitterUrl: 'twitterUrl',
  wechat: 'wechat',
  facebook: 'facebook',
  telegram: 'telegram',
  qq: 'qq',
  yuni: 'yuni',
  websiteUrl: 'websiteUrl',
} as const;

type StoredScalar = string | number | boolean | null;

/** 原 toStoredScalar：null / 字符串 / 数字 / 布尔原样返回，其余 undefined */
function toStoredScalar(value: unknown): StoredScalar | undefined {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return undefined;
}

/** 原 hasEntity：实体上有 id 字段（不是 undefined） */
function hasEntity(cache: FastCacheApi, entityKey: string): boolean {
  return cache.readFieldByKey(entityKey, FIELDS.id) !== undefined;
}

/** 原 getUpdateUserProfileArgs：variables 与 input 都是对象时只留 8 个字段 */
function getUpdateUserProfileInput(variables: unknown): Record<string, unknown> | undefined {
  if (!isStoredRecord(variables)) return undefined;
  const input = variables.input;
  if (!isStoredRecord(input)) return undefined;
  const { bio, birthday, countryCode, email, fullName, socialLinks, userId, websiteUrl } = input;
  return { bio, birthday, countryCode, email, fullName, socialLinks, userId, websiteUrl };
}

/**
 * 原 buildUpdatedSocialLinks：socialLinks 不是对象 → undefined；instagram / spotify / tikTok / twitter 四个都没给 → undefined；
 * 否则整个替换成 UserProfileSocialLinks（三个 *Url 置 null）
 */
function buildUpdatedSocialLinks(socialLinks: unknown): Record<string, unknown> | undefined {
  if (!isStoredRecord(socialLinks)) return undefined;
  const instagram = toStoredScalar(socialLinks[FIELDS.instagram]);
  const spotify = toStoredScalar(socialLinks[FIELDS.spotify]);
  const tikTok = toStoredScalar(socialLinks[FIELDS.tikTok]);
  const twitter = toStoredScalar(socialLinks[FIELDS.twitter]);
  // wechat / facebook / telegram / qq / yuni 是本版自有字段，不参与「四个都没给」的判断（参考版逻辑不变）
  const wechat = toStoredScalar(socialLinks[FIELDS.wechat]);
  const facebook = toStoredScalar(socialLinks[FIELDS.facebook]);
  const telegram = toStoredScalar(socialLinks[FIELDS.telegram]);
  const qq = toStoredScalar(socialLinks[FIELDS.qq]);
  const yuni = toStoredScalar(socialLinks[FIELDS.yuni]);
  if (instagram === undefined && spotify === undefined && tikTok === undefined && twitter === undefined) return undefined;
  return {
    __typename: TYPENAMES.socialLinks,
    [FIELDS.instagram]: instagram,
    [FIELDS.instagramUrl]: null,
    [FIELDS.spotify]: spotify,
    [FIELDS.tikTok]: tikTok,
    [FIELDS.tiktokUrl]: null,
    [FIELDS.twitter]: twitter,
    [FIELDS.twitterUrl]: null,
    [FIELDS.wechat]: wechat,
    [FIELDS.facebook]: facebook,
    [FIELDS.telegram]: telegram,
    [FIELDS.qq]: qq,
    [FIELDS.yuni]: yuni,
  };
}

/**
 * 原 updateUserProfileDetails(cache, variables)：input.userId 为空不动。
 * User:userId 已在缓存时写 bio / birthday / countryCode / email / fullName / websiteUrl / socialLinks 里给了的；
 * UserPublicProfile:userId 已在缓存时写 bio / fullName / websiteUrl / socialLinks 里给了的
 */
export function updateUserProfileDetails(cache: FastCacheApi, variables: unknown) {
  const input = getUpdateUserProfileInput(variables);
  const userId = input?.userId;
  if (input == null || userId == null) return;
  const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
  const publicKey = makeDefaultEntityKey(TYPENAMES.publicProfile, userId);
  const bio = toStoredScalar(input.bio);
  const birthday = toStoredScalar(input.birthday);
  const countryCode = toStoredScalar(input.countryCode);
  const email = toStoredScalar(input.email);
  const fullName = toStoredScalar(input.fullName);
  const websiteUrl = toStoredScalar(input.websiteUrl);
  const socialLinks = buildUpdatedSocialLinks(input.socialLinks);

  if (userKey != null && hasEntity(cache, userKey)) {
    const fields: Record<string, unknown> = {};
    if (bio !== undefined) fields[FIELDS.bio] = bio;
    if (birthday !== undefined) fields[FIELDS.birthday] = birthday;
    if (countryCode !== undefined) fields[FIELDS.countryCode] = countryCode;
    if (email !== undefined) fields[FIELDS.email] = email;
    if (fullName !== undefined) fields[FIELDS.fullName] = fullName;
    if (websiteUrl !== undefined) fields[FIELDS.websiteUrl] = websiteUrl;
    if (socialLinks !== undefined) fields[FIELDS.socialLinks] = socialLinks;
    if (Object.keys(fields).length > 0) cache.writeEntityByKey(userKey, fields);
  }
  if (publicKey != null && hasEntity(cache, publicKey)) {
    const fields: Record<string, unknown> = {};
    if (bio !== undefined) fields[FIELDS.bio] = bio;
    if (fullName !== undefined) fields[FIELDS.fullName] = fullName;
    if (websiteUrl !== undefined) fields[FIELDS.websiteUrl] = websiteUrl;
    if (socialLinks !== undefined) fields[FIELDS.socialLinks] = socialLinks;
    if (Object.keys(fields).length > 0) cache.writeEntityByKey(publicKey, fields);
  }
}

/** 原 updateUsername(cache, result)：result 是 auth.editUsername 返回的 { id, username }；两种实体在缓存里才写 username */
export function updateUsername(cache: FastCacheApi, result: unknown) {
  if (!isStoredRecord(result)) return;
  const id = result.id;
  const username = toStoredScalar(result.username);
  if (id == null || username === undefined) return;
  const userKey = makeDefaultEntityKey(TYPENAMES.user, id);
  if (userKey != null && hasEntity(cache, userKey)) cache.writeFieldByKey(userKey, FIELDS.username, username);
  const publicKey = makeDefaultEntityKey(TYPENAMES.publicProfile, id);
  if (publicKey != null && hasEntity(cache, publicKey)) cache.writeFieldByKey(publicKey, FIELDS.username, username);
}

/** 原 writeCurrentUserField(cache, variables, field)：User:input.userId 在缓存里时写 input[field] */
function writeCurrentUserField(cache: FastCacheApi, variables: unknown, field: string) {
  if (!isStoredRecord(variables) || !isStoredRecord(variables.input)) return;
  const userId = toStoredScalar(variables.input.userId);
  const value = toStoredScalar(variables.input[field]);
  if (userId == null || value === undefined) return;
  const userKey = makeDefaultEntityKey(TYPENAMES.user, userId);
  if (userKey == null || !hasEntity(cache, userKey)) return;
  cache.writeEntityByKey(userKey, { [field]: value });
}

/** 原 updateCurrentUserAge */
export function updateCurrentUserAge(cache: FastCacheApi, variables: unknown) {
  writeCurrentUserField(cache, variables, FIELDS.age);
}

/** 原 updateCurrentUserGender */
export function updateCurrentUserGender(cache: FastCacheApi, variables: unknown) {
  writeCurrentUserField(cache, variables, FIELDS.gender);
}

/**
 * 原 updateUserProfileFollowState(cache, followeeId, isFollowed, delta)：
 * UserPublicProfile:followeeId 写 isFollowed；statistics 是内联对象就整体改写 numberOfFollowers，
 * 否则按嵌入实体键 `key.statistics` 改；新值 max(0, 旧值 + delta)，旧值不是数字就不动
 */
export function updateUserProfileFollowState(cache: FastCacheApi, followeeId: unknown, isFollowed: boolean, delta: number) {
  if (followeeId == null) return;
  const key = makeDefaultEntityKey(TYPENAMES.publicProfile, followeeId);
  if (key == null) return;
  cache.writeFieldByKey(key, FIELDS.isFollowed, isFollowed);
  const statistics = cache.readFieldByKey(key, FIELDS.statistics);
  if (isStoredObject(statistics)) {
    const count = readStoredObjectNumber(statistics, FIELDS.numberOfFollowers);
    if (count == null) return;
    cache.writeFieldByKey(key, FIELDS.statistics, { ...statistics, [FIELDS.numberOfFollowers]: Math.max(0, count + delta) });
    return;
  }
  const statisticsKey = `${key}.${FIELDS.statistics}`;
  const count = cache.readFieldByKey(statisticsKey, FIELDS.numberOfFollowers);
  if (typeof count !== 'number') return;
  cache.writeEntityByKey(statisticsKey, { [FIELDS.numberOfFollowers]: Math.max(0, count + delta) });
}

/**
 * 原 updateUserProfileBlockedState(cache, userId, targetUserId, blocked)：
 * 1. UserPublicProfile:target 写 isBlockedByUser
 * 2. userId 有值且 Query.blockedUsers（按基名，退到带参变体）是引用时改它的 items：
 *    - 解除：去掉 User:target 的引用；一个都没去掉就不写
 *    - 拉黑：已在列表里就不动；User:target 实体没有 username 时先用公开资料的 username / name / avatarUrl 建一个，
 *      再把它插到最前（原列表里的 null 项丢掉）
 */
export function updateUserProfileBlockedState(cache: FastCacheApi, userId: unknown, targetUserId: unknown, blocked: boolean) {
  if (targetUserId == null) return;
  const profileKey = makeDefaultEntityKey(TYPENAMES.publicProfile, targetUserId);
  if (profileKey != null) cache.writeFieldByKey(profileKey, FIELDS.isBlockedByUser, blocked);
  if (userId == null) return;

  const listRef = cache.readFieldByKey(ROOT_QUERY_ENTITY_KEY, FIELDS.blockedUsers);
  if (!isEntityRef(listRef)) return;
  const listKey = listRef.__ref;
  const userKey = makeDefaultEntityKey(TYPENAMES.user, targetUserId);
  if (userKey == null) return;
  const items = cache.readFieldByKey(listKey, FIELDS.items);
  const isRefList = isEntityRefList(items);

  if (!blocked) {
    if (!isRefList) return;
    let removed = false;
    const next: (EntityRef | null)[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item != null && item.__ref === userKey) {
        removed = true;
        continue;
      }
      next.push(item);
    }
    if (!removed) return;
    cache.writeFieldByKey(listKey, FIELDS.items, next);
    return;
  }

  if (isRefList) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item != null && item.__ref === userKey) return;
    }
  }
  if (cache.readFieldByKey(userKey, FIELDS.username) === undefined) {
    const username = profileKey == null ? null : readStringField(cache, profileKey, FIELDS.username);
    const fullName = profileKey == null ? null : readStringField(cache, profileKey, FIELDS.name);
    const avatarUrl = profileKey == null ? null : readStringField(cache, profileKey, FIELDS.avatarUrl);
    cache.writeEntityByKey(userKey, {
      __typename: TYPENAMES.user,
      id: targetUserId,
      [FIELDS.username]: username,
      [FIELDS.fullName]: fullName,
      [FIELDS.avatarUrl]: avatarUrl,
    });
  }
  const next: EntityRef[] = [{ __ref: userKey }];
  if (isRefList) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item != null) next.push(item);
    }
  }
  cache.writeFieldByKey(listKey, FIELDS.items, next);
}
