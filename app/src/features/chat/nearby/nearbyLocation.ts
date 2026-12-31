/**
 * 附近的人取位置（2026-12-06）：只用手机定位，不按 IP 猜（用户定）；只要粗略定位权限
 * （app.json 里 expo-location 插件 + blockedPermissions 去掉 ACCESS_FINE_LOCATION，系统弹的是「大致位置」）。
 *
 * 老安装包没有 expo-location 的原生模块（2026-12-06 之前打的包）：expo-location 一 import 就会找原生模块报错，
 * 所以先用 requireOptionalNativeModule 探一下，有才动态 import；没有时 isLocationSupported() = false，页面提示去官网装新版。
 */
import { requireOptionalNativeModule } from 'expo';

export type LocationPermission = 'granted' | 'undetermined' | 'denied' | 'blocked';
export type Coordinates = { latitude: number; longitude: number };

/** 拿当前位置最多等多久；超时退回系统缓存的最后位置 */
const POSITION_TIMEOUT_MS = 15_000;
/** 系统缓存的最后位置最旧多少还能用（拿不到当前位置时） */
const LAST_KNOWN_MAX_AGE_MS = 30 * 60_000;

/** 这个安装包带不带定位原生模块 */
export function isLocationSupported(): boolean {
  return requireOptionalNativeModule('ExpoLocation') != null;
}

const loadLocation = () => import('expo-location');

function toPermission(p: { granted: boolean; status: string; canAskAgain: boolean }): LocationPermission {
  if (p.granted) return 'granted';
  if (p.status === 'undetermined') return 'undetermined';
  // 拒绝且勾了「不再询问」（或系统不再弹）：只能去系统设置里开
  return p.canAskAgain ? 'denied' : 'blocked';
}

/** 现在的权限（不弹窗） */
export async function getLocationPermission(): Promise<LocationPermission> {
  const Location = await loadLocation();
  return toPermission(await Location.getForegroundPermissionsAsync());
}

/** 请求权限（弹系统窗；已经拒绝过且不再询问时直接返回 blocked） */
export async function requestLocationPermission(): Promise<LocationPermission> {
  const Location = await loadLocation();
  return toPermission(await Location.requestForegroundPermissionsAsync());
}

/** 当前位置（要先有权限）；拿不到返回 null */
export async function getCurrentCoordinates(): Promise<Coordinates | null> {
  const Location = await loadLocation();
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), POSITION_TIMEOUT_MS));
  const current = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null), timeout]);
  const position = current ?? (await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }).catch(() => null));
  if (position == null) return null;
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}
