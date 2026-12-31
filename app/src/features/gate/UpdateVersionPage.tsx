/**
 * 对应m1313 UpdateVersionPage：版本太旧时盖住整个 App（REPLICA P-03）。
 * GateScreenLayout（page 'update'、titleNumberOfLines 2）：标题 updateVersion.title、副标题 updateVersion.subtitle，
 * 下面一个 Button（updateVersion.action），点了 Linking.openURL(PLAY_STORE_URL)（失败忽略）；硬件返回键吃掉（BackHandler 返回 true）。
 * 参考版 PLAY_STORE_URL（m1320）是 参考版商店页；本版换成自己的包名。
 * 待确认：本版的分发渠道没定（不一定上 Play），到时候改这个地址。iOS 没上商店，先打开官网首页（/download 给的是 APK）。
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Linking, Platform } from 'react-native';

import { WEBSITE_URL } from '@quirk/core/links';
import { Button } from '../../components/Button';
import { GateScreenLayout } from '../../components/GateScreenLayout';

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.uniiapp.quirk';

function openUpdatePage() {
  Linking.openURL(Platform.OS === 'ios' ? WEBSITE_URL : PLAY_STORE_URL).catch(() => undefined);
}

export function UpdateVersionPage() {
  const { t } = useTranslation();
  useEffect(() => {
    // 网页版不吃：web 的 BackHandler 是浏览器返回（platform/web/backHandler.ts），吃掉就离不开这个网站
    if (Platform.OS === 'web') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);
  return (
    <GateScreenLayout page="update" title={t('updateVersion.title')} subtitle={t('updateVersion.subtitle')} titleNumberOfLines={2}>
      <Button text={t('updateVersion.action')} onPress={openUpdatePage} />
    </GateScreenLayout>
  );
}
