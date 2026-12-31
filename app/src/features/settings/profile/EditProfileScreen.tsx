/**
 * 编辑资料页（m2960 EditProfileScreen + m2961 EditProfileForm + m2964 editProfileSchema +
 * m2965 useEditProfile）。
 *
 * - 容器（SafeAreaView mode padding）：底 colors.surfaceGroupedPage、paddingBottom / 左右 spacing.md
 * - 页头 SettingsHeader「Edit profile」；有改动时右边出现 Save（size regular、sheetFilled），
 *   校验不过或保存中禁用
 * - 表单（KeyboardAwareScrollView，content paddingBottom xl）：
 *   - avatarSection：居中、marginTop xl、marginBottom lg；Avatar large 88，右下角 32 的编辑圆钮
 *     （right 0、bottom -2、底 sheetBackground、shadows.raised、PencilIcon 20 surfaceInverted）
 *   - Username / Full name / Bio（右上角 "n/240" 计数，captionPlus tertiary）/
 *     Website（左侧 muted 的 GlobalIcon 20）四个 SettingsInput
 *   - Socials：表头「Socials」+「Add up to 2 socials」，白卡（sheetBackground、圆角 md、overflow hidden）
 *     里 Instagram / X / TikTok / Spotify 四行（本版末尾加了微信，共五行），每行高 56、左右 md、上下 xs，左侧 18 的图标
 *     （marginRight sm），行间 hairline 分隔线（surfaceBorder，末行不画）
 *   - 错误行：row、marginTop xs、左右 xs、gap xs，ErrorIcon（alert）+ caption alert
 * - 校验（m2964）：username / fullName trim 后 1–100；bio ≤ 240；website 空或合法网址（isValidWebsite）；
 *   每个社交 ≤ 100，且非空的不超过 2 个（errors.maxTwoSocials，挂在 social 上）；mode onChange
 * - 用户名（界面叫「用户 ID」）：2026-12-13 用户定注册后不能改，只读显示，下方一行说明；姓名改叫「昵称」
 * - 点头像：申请相册权限 → 系统相册选图（images、不裁剪、quality 1）→ 跳 CropProfilePicture
 *   （imageUri、mode 'profile-avatar'）；没权限 / 失败弹系统 Alert
 * - 背景图（2026-12-22 用户要求）：头像上面 3:1 一块，点了选图裁剪；已经有的先问换还是去掉。改完立即生效，不走保存按钮
 * - 保存成功返回上一页（hook 里弹 toast「Profile updated」）；改名失败把错误挂在用户名下；
 *   其余失败弹 toast.updateProfileFailed
 */
import { SheetMenuModal } from '../../../components/SheetMenu';
import { CameraRollIcon, TrashIcon } from '../../../components/icons/SvgIcons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../../components/LogoSpinner';
import { Divider } from '../../../components/Divider';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { appAlert } from '../../../components/AppAlert';
import { AppImage } from '../../../components/AppImage';
import { Avatar } from '../../../components/Avatar';
import { Button } from '../../../components/Button';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { ErrorIcon, GlobalIcon, InstagramIcon, PencilIcon, SpotifyIcon, TikTokIcon, XIcon } from '../../../components/icons/SvgIcons';
import { FacebookIcon, QQIcon, TelegramIcon, YuniIcon } from '../../../components/icons/SocialBrandIcons';
import { WeChatIcon } from '../../../components/icons/WeChatIcon';
import { useCurrentUser } from '@quirk/data';
import { saveProfileBanner } from '@quirk/data/queries/profileBanner';
import { useProfile } from '@quirk/data/queries/useProfile';
import type { EditableProfile } from '@quirk/data/models/account';
import { useToastStore } from '../../../state/toastStore';
import { HEADER_CONTENT_HEIGHT } from '../../../theme/barConstants';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { PROFILE_BANNER_ASPECT } from '../../shared/profileBanner';
import { useEditProfile } from '../account/useAccountSettings';
import { SettingsInput } from '../../../components/SettingsInput';
import { useRefreshSessionUserOnFocus } from '../refreshSessionUser';
import { AppTextInput } from '../../../components/AppTextInput';
import { useScrollToTopTarget } from '../../../state/scrollToTop';
import type { ScrollableHandle } from '../../../state/tabReselect';
import { ensurePhotoPickerPermission } from '../../../utils/photoPickerPermission';

/** m2964 MAX_BIO_LENGTH */
export const MAX_BIO_LENGTH = 240;
const MAX_TEXT_LENGTH = 100;
const MAX_SOCIALS = 2;

type SocialKey = 'tiktok' | 'wechat' | 'instagram' | 'x' | 'spotify' | 'facebook' | 'telegram' | 'qq' | 'yuni';
type FormValues = {
  username: string;
  fullName: string;
  bio: string;
  website: string;
  social: Record<SocialKey, string>;
};

/**
 * m2961 的社交列表：图标、占位文案（参考版顺序 Instagram / X / TikTok / Spotify）。
 * 2026-11-25 用户要求：加 Facebook、Telegram、QQ、与你（本版自有）；前五位依次 抖音（TikTok 那一行）/ 微信 / 与你 / QQ / Telegram，
 * 其余随意；输入框灰字改成对应应用名（settings.socialApp.*，中文抖音 / 微信 / 与你，其他语言 TikTok / WeChat / Yuni）
 */
const SOCIALS: { key: SocialKey; Icon: typeof InstagramIcon; placeholder: string }[] = [
  { key: 'tiktok', Icon: TikTokIcon, placeholder: 'settings.socialApp.tiktok' },
  { key: 'wechat', Icon: WeChatIcon, placeholder: 'settings.socialApp.wechat' },
  { key: 'yuni', Icon: YuniIcon, placeholder: 'settings.socialApp.yuni' },
  { key: 'qq', Icon: QQIcon, placeholder: 'settings.socialApp.qq' },
  { key: 'telegram', Icon: TelegramIcon, placeholder: 'settings.socialApp.telegram' },
  { key: 'instagram', Icon: InstagramIcon, placeholder: 'settings.socialApp.instagram' },
  { key: 'x', Icon: XIcon, placeholder: 'settings.socialApp.x' },
  { key: 'facebook', Icon: FacebookIcon, placeholder: 'settings.socialApp.facebook' },
  { key: 'spotify', Icon: SpotifyIcon, placeholder: 'settings.socialApp.spotify' },
];

const EMPTY_VALUES: FormValues = {
  username: '',
  fullName: '',
  bio: '',
  website: '',
  social: { tiktok: '', wechat: '', instagram: '', x: '', spotify: '', facebook: '', telegram: '', qq: '', yuni: '' },
};

const WEBSITE_PATTERN = /^(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?:[/?#][^\s]*)?$/i;

/** m2964 isValidWebsite：空算合法，有空白不合法 */
function isValidWebsite(value: string): boolean {
  const text = value.trim();
  if (text.length === 0) return true;
  if (/\s/.test(text)) return false;
  return WEBSITE_PATTERN.test(text);
}

function toFormValues(profile: EditableProfile): FormValues {
  return {
    username: profile.username,
    fullName: profile.fullName,
    bio: profile.bio,
    website: profile.websiteUrl,
    social: {
      instagram: profile.socialLinks.instagram,
      x: profile.socialLinks.twitter,
      tiktok: profile.socialLinks.tikTok,
      spotify: profile.socialLinks.spotify,
      wechat: profile.socialLinks.wechat,
      facebook: profile.socialLinks.facebook,
      telegram: profile.socialLinks.telegram,
      qq: profile.socialLinks.qq,
      yuni: profile.socialLinks.yuni,
    },
  };
}

function toProfile(values: FormValues): EditableProfile {
  return {
    username: values.username.trim(),
    fullName: values.fullName.trim(),
    bio: values.bio.trim(),
    websiteUrl: values.website.trim(),
    socialLinks: {
      instagram: values.social.instagram.trim(),
      twitter: values.social.x.trim(),
      tikTok: values.social.tiktok.trim(),
      spotify: values.social.spotify.trim(),
      wechat: values.social.wechat.trim(),
      facebook: values.social.facebook.trim(),
      telegram: values.social.telegram.trim(),
      qq: values.social.qq.trim(),
      yuni: values.social.yuni.trim(),
    },
  };
}

/** m2964 editProfileSchema：返回 social 上的错误 key（没有为 null）和整体是否通过 */
function validate(values: FormValues): { valid: boolean; socialError: string | null } {
  const username = values.username.trim();
  const fullName = values.fullName.trim();
  let valid =
    username.length >= 1 &&
    username.length <= MAX_TEXT_LENGTH &&
    fullName.length >= 1 &&
    fullName.length <= MAX_TEXT_LENGTH &&
    values.bio.trim().length <= MAX_BIO_LENGTH &&
    values.website.trim().length <= MAX_TEXT_LENGTH &&
    isValidWebsite(values.website);
  const socials = Object.values(values.social);
  if (socials.some((s) => s.trim().length > MAX_TEXT_LENGTH)) valid = false;
  // zod 的 object.refine 只在各字段都通过后才跑
  let socialError: string | null = null;
  if (valid && socials.filter((s) => s.trim().length > 0).length > MAX_SOCIALS) {
    socialError = 'errors.maxTwoSocials';
    valid = false;
  }
  return { valid, socialError };
}

function sameValues(a: FormValues, b: FormValues): boolean {
  return (
    a.username === b.username &&
    a.fullName === b.fullName &&
    a.bio === b.bio &&
    a.website === b.website &&
    SOCIALS.every(({ key }) => a.social[key] === b.social[key])
  );
}

type Props = {
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
};

export function EditProfileScreen({ navigation }: Props) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const user = useCurrentUser();
  // 本版 2026-11-26：头像按服务端刷新（会话快照可能是旧的，设置过头像也显示成随机色默认头像）
  useRefreshSessionUserOnFocus();
  useHideDynamicBar();

  const { profile, loading, saving, saveProfile } = useEditProfile();
  const banner = useProfile().profile?.banner;
  const [defaults, setDefaults] = useState<FormValues>(EMPTY_VALUES);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  // values 跟着资料走（keepDirtyValues：改过的字段保留）
  useEffect(() => {
    if (profile == null) return;
    const next = toFormValues(profile);
    setValues((current) => {
      const merged: FormValues = { ...next, social: { ...next.social } };
      const d = defaultsRef.current;
      (['username', 'fullName', 'bio', 'website'] as const).forEach((name) => {
        if (current[name] !== d[name]) merged[name] = current[name];
      });
      SOCIALS.forEach(({ key }) => {
        if (current.social[key] !== d.social[key]) merged.social[key] = current.social[key];
      });
      return merged;
    });
    setDefaults(next);
  }, [profile]);

  const isDirty = !sameValues(values, defaults);
  const { valid: isValid } = useMemo(() => validate(values), [values]);

  const setField = (name: 'username' | 'fullName' | 'bio' | 'website') => (text: string) => setValues((current) => ({ ...current, [name]: text }));

  const setSocial = (key: SocialKey) => (text: string) => {
    setValues((current) => {
      const next = { ...current, social: { ...current.social, [key]: text } };
      // onChange 模式：改社交时重新算 social 上的错误
      setSocialError(validate(next).socialError);
      return next;
    });
  };

  const pickImage = async (params: { mode: 'profile-avatar' | 'profile-banner'; title?: string }) => {
    try {
      if (!(await ensurePhotoPickerPermission())) {
        appAlert(t('errors.permissionRequired'), t('errors.cameraRollPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) return;
      navigation.navigate('CropProfilePicture', { imageUri: asset.uri, ...params });
    } catch {
      appAlert(t('errors.error'), t('errors.pickImageFailed'));
    }
  };

  const pickBanner = () => pickImage({ mode: 'profile-banner', title: t('settings.cropBanner') });
  const onBannerPress = () => {
    if (!banner) return void pickBanner();
    setBannerMenuOpen(true);
  };

  const onSave = async () => {
    const check = validate(values);
    if (!check.valid) {
      setSocialError(check.socialError);
      return;
    }
    const result = await saveProfile(toProfile(values));
    if (result.success) {
      navigation.goBack();
      return;
    }
    useToastStore.getState().showError({ text: t('toast.updateProfileFailed') });
  };

  return (
    <SafeAreaView mode="padding" style={styles.container}>
      <ScreenHeader
        embedded
        title={t('settings.editProfile')}
        onBack={navigation.goBack}
        actions={
          isDirty ? (
            <Button text={t('common.save')} size="regular" variant="sheetFilled" loading={saving} disabled={!isValid || saving} onPress={onSave} fitContent />
          ) : null
        }
      />

      {loading ? (
        <View style={styles.loaderContainer}>
          <LogoSpinner size={24} tintColor={theme.colors.textPrimary} />
        </View>
      ) : (
        <KeyboardAwareScrollView
          ref={scrollToTopRef as never}
          bottomOffset={HEADER_CONTENT_HEIGHT}
          style={styles.keyboardAvoidingView}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            testID="editProfile.banner"
            style={styles.banner}
            onPress={onBannerPress}
            accessibilityRole="button"
            accessibilityLabel={t('settings.profileBanner')}
          >
            {banner ? <AppImage source={banner} style={styles.bannerImage} contentFit="cover" /> : null}
            <View style={styles.bannerEditButton} pointerEvents="none">
              <PencilIcon size={20} color={theme.colors.textPrimary} />
            </View>
          </Pressable>
          <View style={styles.avatarSection}>
            <Pressable
              style={styles.avatarWrapper}
              onPress={() => void pickImage({ mode: 'profile-avatar' })}
              accessibilityRole="button"
              accessibilityLabel={t('settings.editProfile')}
            >
              <Avatar source={user?.avatar ?? null} size="large" seed={user?.id} />
              <View style={styles.avatarEditButton} pointerEvents="none">
                <PencilIcon size={20} color={theme.colors.textPrimary} />
              </View>
            </Pressable>
          </View>

          {/* 本版（2026-11-25）：Pro 用户主页大卡的封面，改完立即生效，不走保存按钮 */}

          <SettingsInput label={t('settings.username')} value={`@${values.username}`} readOnly />
          <Text style={styles.fieldHint}>{t('settings.userIdLockedHint')}</Text>

          <SettingsInput
            label={t('settings.fullName')}
            placeholder={t('settings.fullNamePlaceholder')}
            value={values.fullName}
            onChangeText={setField('fullName')}
          />

          <SettingsInput
            label={t('settings.bio')}
            placeholder={t('settings.bioPlaceholder')}
            value={values.bio}
            onChangeText={setField('bio')}
            maxLength={MAX_BIO_LENGTH}
            rightContent={<Text style={styles.muted}>{`${values.bio.length}/${MAX_BIO_LENGTH}`}</Text>}
          />

          <SettingsInput
            label={t('settings.website')}
            placeholder={t('settings.websitePlaceholder')}
            value={values.website}
            onChangeText={setField('website')}
            leftIcon={<GlobalIcon size={20} color={theme.colors.textPrimary} muted />}
            keyboardType="url"
          />

          <View style={styles.section}>
            <View style={styles.fieldHeader}>
              <Text style={styles.label}>{t('settings.socials')}</Text>
              <Text style={styles.muted}>{t('settings.addSocials')}</Text>
            </View>
            <View style={styles.groupCard}>
              {SOCIALS.map(({ key, Icon, placeholder }, index) => (
                <View key={key}>
                  <View style={styles.socialRow}>
                    <View style={styles.leftIcon}>
                      <Icon size={18} color={theme.colors.textPrimary} />
                    </View>
                    <AppTextInput
                      style={styles.socialInput}
                      placeholder={t(placeholder)}
                      placeholderTextColor={theme.colors.textTertiary}
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={values.social[key]}
                      onChangeText={setSocial(key)}
                      cursorColor={theme.colors.textPrimary}
                      selectionColor={theme.colors.border}
                      accessibilityLabel={`social.${key}`}
                    />
                  </View>
                  {index < SOCIALS.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </View>
            {socialError ? <FieldError text={t(socialError)} /> : null}
          </View>
        </KeyboardAwareScrollView>
      )}
      <SheetMenuModal
        visible={bannerMenuOpen}
        onClose={() => setBannerMenuOpen(false)}
        awaitDismiss
        title={t('settings.profileBanner')}
        groups={[
          [
            {
              key: 'change',
              label: t('settings.changeBanner'),
              icon: <CameraRollIcon size={24} color={theme.colors.textPrimary} />,
              onPress: () => void pickBanner(),
            },
            {
              key: 'remove',
              label: t('common.remove'),
              icon: <TrashIcon size={24} color={theme.colors.danger} />,
              destructive: true,
              onPress: () => void saveProfileBanner(null).catch(() => useToastStore.getState().showError({ text: t('toast.updateProfileFailed') })),
            },
          ],
        ]}
      />
    </SafeAreaView>
  );
}

function FieldError({ text }: { text: string }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.errorContainer} accessibilityRole="alert">
      <ErrorIcon size={12} color={theme.colors.danger} />
      <Text style={styles.errorText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    backgroundColor: theme.colors.surfaceGroupedPage,
    paddingBottom: theme.spacing.md,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingBottom: theme.spacing.xl,
  },
  banner: {
    width: '100%',
    marginTop: theme.spacing.md,
    aspectRatio: PROFILE_BANNER_ASPECT,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceSheet,
    overflow: 'hidden',
  },
  bannerImage: { width: '100%', height: '100%' },
  bannerEditButton: {
    position: 'absolute',
    right: theme.spacing.xs,
    bottom: theme.spacing.xs,
    width: 32,
    height: 32,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSheet,
  },
  // 头像压在背景图下沿上（同主页）
  avatarSection: {
    alignItems: 'center',
    marginTop: -44,
    marginBottom: theme.spacing.lg,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarEditButton: {
    position: 'absolute',
    right: 0,
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSheet,
    filter: [{ dropShadow: theme.shadows.raised }],
  },
  section: {
    marginTop: theme.spacing.lg,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  label: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
  },
  muted: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
  },
  // 用户 ID 只读说明（2026-12-13）：输入框下面一行，和错误行同样的左右内距
  fieldHint: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    marginTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  leftIcon: {
    marginRight: theme.spacing.sm,
  },
  groupCard: {
    backgroundColor: theme.colors.surfaceSheet,
    borderRadius: theme.borderRadius.xl,
    overflow: 'hidden',
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    height: 56,
  },
  // m2182 Input 的文字样式（左右内距 4）
  socialInput: {
    flex: 1,
    paddingLeft: theme.spacing.xxs,
    paddingRight: theme.spacing.xxs,
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  errorText: {
    ...theme.typography.subtext2,
    color: theme.colors.danger,
  },
}));
