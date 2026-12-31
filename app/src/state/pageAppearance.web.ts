/** 外观偏好存好以后，让网页外框（栏外底色、浏览器顶栏颜色）跟着换。做法在 public/index.html 开头的脚本里 */
declare global {
  interface Window {
    quirkApplyAppearance?: () => void;
  }
}

export function syncPageAppearance() {
  window.quirkApplyAppearance?.();
}
