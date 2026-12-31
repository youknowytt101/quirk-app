/**
 * 【本版新增 2026-12-23】错误边界：里面渲染出错时上报并画错误页（重试 / 返回），不让整个 App 崩掉。
 * 根部一层（App.tsx），每个页面一层（navigation/screenBoundary）。
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { captureError } from '../observability/sentry';
import { LoadErrorState } from './EmptyState';
import { ScreenHeader } from './ScreenHeader';

type Props = {
  /** 出错的位置，上报时当标签 */
  where: string;
  canGoBack?: () => boolean;
  onBack?: () => void;
  /** 出错后另外要做的事 */
  onError?: () => void;
  children: ReactNode;
};

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    captureError(error, this.props.where, { componentStack: info.componentStack });
    this.props.onError?.();
  }

  private retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorScreen onRetry={this.retry} onBack={this.props.canGoBack?.() ? this.props.onBack : undefined} />;
  }
}

function ErrorScreen({ onRetry, onBack }: { onRetry: () => void; onBack?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.root}>
      {onBack ? <ScreenHeader backLabel={t('common.back')} onBack={onBack} /> : null}
      <LoadErrorState onRetry={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { flex: 1, backgroundColor: theme.colors.surfacePage },
}));
