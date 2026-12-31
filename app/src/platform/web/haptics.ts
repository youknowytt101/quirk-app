/**
 * expo-haptics 的 web 替身（metro.config.js 在 web 构建里把这个包换成本文件）。
 * expo-haptics 的 web 实现走 navigator.vibrate：桌面浏览器没有振动，手机浏览器在用户点按前调用会报错。
 * web 版不做触感反馈，这里只保留本仓库用到的接口，调用一律直接返回。
 */
export enum ImpactFeedbackStyle {
  Light = 'light',
  Medium = 'medium',
  Heavy = 'heavy',
  Soft = 'soft',
  Rigid = 'rigid',
}

export enum NotificationFeedbackType {
  Success = 'success',
  Warning = 'warning',
  Error = 'error',
}

export async function impactAsync(_style?: ImpactFeedbackStyle): Promise<void> {}

export async function selectionAsync(): Promise<void> {}

export async function notificationAsync(_type?: NotificationFeedbackType): Promise<void> {}
