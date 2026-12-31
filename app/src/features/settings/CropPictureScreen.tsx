/**
 * 裁剪页（m2284 CropPictureScreen + m2286 useCropPicture + m2288 CropZoom + m2308 useSaveCoppedImage）。
 * 路由 CropProfilePicture，三个入口：
 * - EditProfile 选完相册图（mode 'profile-avatar'）：标题「Crop profile picture」，保存后返回编辑资料页
 * - EditProfile 选完背景图（mode 'profile-banner'，2026-12-22）：裁剪框 3:1，保存后返回编辑资料页
 * - ChangeCover 点元素 / 上传（mode 'cluster-cover'，标题由路由带「Crop cover」）：保存后回到合集页
 *   （参考版 dispatch 到 clusterStackTargetKey；这里 pop 2 层，一次退掉换封面页和裁剪页，回到编辑合集页）
 * 布局：
 * - container：flex 1、elevated 底、左右 md；页头 SettingsHeader（m2285）
 * - cropContainer：flex 1、左右 md、居中
 * - cropOverlay：边长 cropSize = 窗口宽 - 32，background 底、圆角 xxl、overflow hidden，里面是可拖动 / 双指缩放的图
 * - cropFrame：同尺寸绝对定位、不拦手势；cropFrameBorder 边长 cropSize - 2（描边）
 * - 说明「Move and scale to crop」caption tertiary、marginTop md、居中
 * - buttonContainer：paddingBottom md；Save（primary large fullWidth，保存中 loading）
 * 手势：单指拖动、双指缩放（1~4 倍），松手后回弹到不露白边（原 CropZoom 的 clamp 行为）。
 *
 * 保存（6i，m2286 useCropPicture → m2302 cropImageFromContext）：按手势结果真裁剪像素再保存。
 * 参考版链路：CropZoom.crop() 出裁剪上下文 → ImageManipulator.manipulate(uri) 依次 rotate / flip / resize / crop，
 * 最后 resize 到 outputSize（m2284 传的就是 cropSize = 窗口宽 − 32）→ renderAsync → saveAsync({compress: 1, format: JPEG})。
 * 本版手势里没有旋转 / 翻转，所以只有 crop + resize；裁剪矩形由当前缩放 / 平移和原图尺寸换算（见 computeCropRect）。
 */
import { StackActions, type NavigationProp, type RouteProp } from '@react-navigation/native';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image as RNImage, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { ScreenHeader } from '../../components/ScreenHeader';
import { Button } from '../../components/Button';
import { SafeAreaView } from '../../components/SafeAreaView';
import { repositories } from '@quirk/data';
import type { MainStackParamList } from '../../navigation/types';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { PROFILE_BANNER_ASPECT } from '../shared/profileBanner';
import { saveProfileBanner } from '@quirk/data/queries/profileBanner';
import { refreshSessionUser } from './refreshSessionUser';
import { MOTION_DURATION } from '../../theme/motion';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const SNAP_MS = MOTION_DURATION.base;

type Size = { width: number; height: number };
/** 图按 cover 铺满裁剪框的倍数 */
const coverScale = (natural: Size, frame: Size) => Math.max(frame.width / natural.width, frame.height / natural.height);

/** 各用途的裁剪框宽高比和保存的宽（主页背景图比屏幕宽，按 X 的 1500 存） */
const CROP_FORMATS = {
  'profile-avatar': { aspect: 1, outputWidth: null },
  'cluster-cover': { aspect: 1, outputWidth: null },
  'profile-banner': { aspect: PROFILE_BANNER_ASPECT, outputWidth: 1500 },
} as const;

/**
 * 裁剪框对应的原图像素矩形。图先按 cover 铺满裁剪框（coverScale），居中；再以框中心为原点做 translate(tx, ty) + scale(s)。
 * 裁剪框里的点 p → 视图点 c + (p − c − t) / s → 原图点 (视图点 − (框边 − 原图边·k) / 2) / k。
 */
function computeCropRect(natural: Size, frame: Size, s: number, tx: number, ty: number) {
  const k = coverScale(natural, frame);
  const origin = (frameSide: number, naturalSide: number, t: number) => {
    const c = frameSide / 2;
    const at = (c + (0 - c - t) / s - (frameSide - naturalSide * k) / 2) / k;
    return Math.min(Math.max(Math.round(at), 0), Math.max(0, naturalSide - 1));
  };
  const originX = origin(frame.width, natural.width, tx);
  const originY = origin(frame.height, natural.height, ty);
  return {
    originX,
    originY,
    width: Math.max(1, Math.min(Math.round(frame.width / (s * k)), natural.width - originX)),
    height: Math.max(1, Math.min(Math.round(frame.height / (s * k)), natural.height - originY)),
  };
}

type Props = {
  route: RouteProp<MainStackParamList, 'CropProfilePicture'>;
  navigation: NavigationProp<MainStackParamList>;
};

export function CropPictureScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  useHideDynamicBar();
  // 路由类型里参数可选（占位页时代的定义），这个页面总是带参数进入
  const params = route.params!;
  const format = CROP_FORMATS[params.mode];
  const frame: Size = { width: width - 32, height: Math.round((width - 32) / format.aspect) };

  const [saving, setSaving] = useState(false);
  /**
   * 原图像素尺寸（参考版 m2286 useCropPicture 也先取 resolution（isFetchingResolution）再裁）。
   * 用 RN Image.getSize 单独取原图尺寸，不依赖 expo-image onLoad 报的尺寸（是否为解码后尺寸未核实）。
   */
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    let active = true;
    RNImage.getSize(
      params.imageUri,
      (w, h) => active && setNatural({ width: w, height: h }),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [params.imageUri]);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  // 图铺满裁剪框后的大小（比框长的那边露在框外，不放大也能拖着选位置）；还没量到原图尺寸时按框的大小
  const k = natural ? coverScale(natural, frame) : 1;
  const imageWidth = natural ? natural.width * k : frame.width;
  const imageHeight = natural ? natural.height * k : frame.height;
  const { width: frameWidth, height: frameHeight } = frame;
  // 放大 s 倍后每边最多能移动：图比框多出来的一半
  const clampAndSnap = () => {
    'worklet';
    const s = Math.min(Math.max(scale.get(), MIN_SCALE), MAX_SCALE);
    const limitX = Math.max(0, (imageWidth * s - frameWidth) / 2);
    const limitY = Math.max(0, (imageHeight * s - frameHeight) / 2);
    scale.set(withTiming(s, { duration: SNAP_MS }));
    tx.set(withTiming(Math.min(Math.max(tx.get(), -limitX), limitX), { duration: SNAP_MS }));
    ty.set(withTiming(Math.min(Math.max(ty.get(), -limitY), limitY), { duration: SNAP_MS }));
    savedScale.set(s);
    savedTx.set(Math.min(Math.max(tx.get(), -limitX), limitX));
    savedTy.set(Math.min(Math.max(ty.get(), -limitY), limitY));
  };

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      tx.set(savedTx.get() + e.translationX);
      ty.set(savedTy.get() + e.translationY);
    })
    .onEnd(() => clampAndSnap());

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.set(Math.min(Math.max(savedScale.get() * e.scale, MIN_SCALE * 0.8), MAX_SCALE * 1.2));
    })
    .onEnd(() => clampAndSnap());

  const gesture = Gesture.Simultaneous(pan, pinch);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    // 本版：裁剪和上传分开报错（原来上传失败也显示「裁剪图像失败」，11-21 线上上传地址错误时误导排查）
    let cropped = false;
    try {
      let croppedUri = params.imageUri;
      if (natural != null) {
        const rect = computeCropRect(natural, frame, scale.get(), tx.get(), ty.get());
        const context = ImageManipulator.manipulate(params.imageUri);
        const outputWidth = Math.min(format.outputWidth ?? frame.width, Math.max(rect.width, frame.width));
        context.crop(rect).resize({ width: outputWidth, height: Math.round(outputWidth / format.aspect) });
        const rendered = await context.renderAsync();
        const saved = await rendered.saveAsync({ compress: 1, format: SaveFormat.JPEG });
        croppedUri = saved.uri;
      }
      cropped = true;
      if (params.mode === 'cluster-cover') {
        const coverRoute = navigation.getState()?.routes.find((r) => r.key === params.changeCoverRouteKey) as { params?: { clusterId?: string } } | undefined;
        const clusterId = coverRoute?.params?.clusterId ?? 'me-c-0';
        await repositories.cluster.setCover(clusterId, croppedUri);
        // 一次退掉裁剪页和换封面页（参考版 dispatch 到 clusterStackTargetKey）
        navigation.dispatch(StackActions.pop(coverRoute != null ? 2 : 1));
      } else if (params.mode === 'profile-banner') {
        await saveProfileBanner(croppedUri);
        navigation.goBack();
      } else {
        await repositories.profile.updateAvatar(croppedUri);
        const session = useSessionStore.getState();
        // 先用本地裁剪图立刻显示，再按服务端刷新成正式地址（本地裁剪图在缓存目录，会被系统清掉）
        if (session.user != null) session.updateUser({ ...session.user, avatar: { uri: croppedUri } });
        void refreshSessionUser({ force: true });
        navigation.goBack();
      }
    } catch {
      useToastStore.getState().showError({ text: t(cropped ? 'errors.pleaseTryAgain' : 'errors.cropFailed') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader embedded title={params.title ?? t('settings.cropProfilePicture')} onBack={() => navigation.goBack()} />
      <View style={styles.cropContainer}>
        <View>
          <GestureDetector gesture={gesture}>
            <View style={styles.cropOverlay(frame.width, frame.height)} collapsable={false}>
              <Animated.View style={[{ width: imageWidth, height: imageHeight }, imageStyle]}>
                <Image source={{ uri: params.imageUri }} style={styles.image} contentFit="cover" />
              </Animated.View>
            </View>
          </GestureDetector>
          <View style={styles.cropFrame(frame.width, frame.height)} pointerEvents="none">
            <View style={styles.cropFrameBorder(frame.width, frame.height)} />
          </View>
        </View>
        <Text style={styles.instructionText}>{t('settings.moveAndScale')}</Text>
      </View>
      <View style={styles.buttonContainer}>
        <Button text={t('common.save')} variant="primary" size="large" fullWidth loading={saving} onPress={handleSave} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceCard,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  cropContainer: {
    flex: 1,
    paddingHorizontal: theme.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cropOverlay: (width: number, height: number) => ({
    width,
    height,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: theme.colors.surfacePage,
    borderRadius: theme.borderRadius.xxl,
  }),
  cropFrame: (width: number, height: number) => ({
    width,
    height,
    position: 'absolute',
    zIndex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  }),
  cropFrameBorder: (width: number, height: number) => ({
    width: width - 2,
    height: height - 2,
    borderRadius: theme.borderRadius.xxl,
    borderWidth: 1,
    borderColor: theme.colors.border,
  }),
  image: { width: '100%', height: '100%' },
  instructionText: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    marginTop: theme.spacing.md,
    textAlign: 'center',
  },
  buttonContainer: { paddingBottom: theme.spacing.md },
}));
