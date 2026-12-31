/**
 * 全局提示（m1896 useToastStore）。
 * - 默认显示 1600ms（原 _closure0_slot0），退场动画 140ms 后清掉内容（原 clearToastPayload）
 * - variant：success / error / info / loading，对应 AppToast 左侧图标
 * 参考版还有缩略图 / 操作按钮（imageUrl、actionText、onAction），这里只做文字提示；点按整条（onPress，m1785 上传成功提示点了跳合集）2026-11-26 补上。
 */
import { isSignInPromptOpen } from './signInPrompt';
import { createStore } from '@quirk/core/createStore';

export type ToastVariant = 'success' | 'error' | 'info' | 'loading';

export type ToastPayload = {
  id: number;
  text: string;
  variant: ToastVariant;
  duration: number;
  /** 点按整条（点完收起） */
  onPress?: () => void;
};

/** m1896：默认停留时长 */
export const TOAST_DEFAULT_DURATION = 1600;
/** m1896：隐藏后清内容的延时（等退场动画） */
export const TOAST_CLEAR_DELAY = 140;

type ToastInput = { text: string; duration?: number; onPress?: () => void };

type ToastState = {
  toast: ToastPayload | null;
  isVisible: boolean;
  showToast: (input: ToastInput & { variant: ToastVariant }) => void;
  showSuccess: (input: ToastInput) => void;
  showError: (input: ToastInput) => void;
  showInfo: (input: ToastInput) => void;
  hideToast: () => void;
};

let hideTimer: ReturnType<typeof setTimeout> | null = null;
let clearTimer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;

function clearHideToastTimeout() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
}

function clearClearToastTimeout() {
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = null;
}

export const useToastStore = createStore<ToastState>((api) => {
  const hideToast = () => {
    clearHideToastTimeout();
    api.setState({ isVisible: false });
    clearClearToastTimeout();
    clearTimer = setTimeout(() => {
      clearTimer = null;
      if (!api.getState().isVisible) api.setState({ toast: null });
    }, TOAST_CLEAR_DELAY);
  };

  const showToast: ToastState['showToast'] = ({ text, variant, duration, onPress }) => {
    clearHideToastTimeout();
    clearClearToastTimeout();
    const payload: ToastPayload = {
      id: nextId++,
      text,
      variant,
      duration: duration ?? TOAST_DEFAULT_DURATION,
      ...(onPress ? { onPress } : {}),
    };
    api.setState({ toast: payload, isVisible: true });
    if (variant !== 'loading') {
      hideTimer = setTimeout(hideToast, payload.duration);
    }
  };

  return {
    toast: null,
    isVisible: false,
    showToast,
    showSuccess: (input) => showToast({ ...input, variant: 'success' }),
    // 登录弹层开着时不弹错误：游客写操作被拦下时弹层先出来，随后的「操作失败」被挡住也没意义（state/signInPrompt.ts）
    showError: (input) => {
      if (!isSignInPromptOpen()) showToast({ ...input, variant: 'error' });
    },
    showInfo: (input) => showToast({ ...input, variant: 'info' }),
    hideToast,
  };
});
