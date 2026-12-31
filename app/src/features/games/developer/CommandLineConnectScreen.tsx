/**
 * 允许命令行用我的账号提交游戏（2026-12-27；本版自有，参考版没有）。电脑上跑 `quirk login` 时自动打开。
 * 路由 CommandLineConnect { code }，网页版 /developer/connect?code=XXXX-XXXX。服务端 server/src/modules/games/commandLine.ts。
 * 链接谁都能发，所以把码和电脑名摆出来让人核对，并说清允许以后能做什么。码 10 分钟过期、只能用一次。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { approveCommandLine, useCommandLineRequest } from '@quirk/data/queries/gamesQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { Button } from '../../../components/Button';
import { TerminalIcon } from '../../../components/icons';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { openSignIn } from '../../../navigation/requireSignIn';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { useToastStore } from '../../../state/toastStore';
import { gameErrorText } from './gameDevText';

type Nav = { goBack: () => void };

export function CommandLineConnectScreen({ navigation, route }: { navigation: Nav; route: { params?: { code?: string } } }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const username = useSessionStore((s) => s.user?.username);
  const code = route.params?.code ?? null;
  const { request, loading, expired } = useCommandLineRequest(signedIn ? code : null);
  const [state, setState] = useState<'asking' | 'busy' | 'done'>('asking');

  useEffect(() => {
    if (!signedIn) openSignIn();
  }, [signedIn]);

  const allow = async () => {
    if (!request) return;
    setState('busy');
    try {
      await approveCommandLine(request.code);
      setState('done');
    } catch (e) {
      setState('asking');
      useToastStore.getState().showError({ text: gameErrorText(e) });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader title={t('games.commandLine.title')} onBack={navigation.goBack} />
      <View style={styles.body}>
        <TerminalIcon size={24} color={theme.colors.textPrimary} />
        {!signedIn ? (
          <Button text={t('games.player.login')} fitContent onPress={() => openSignIn()} />
        ) : state === 'done' ? (
          <>
            <Text style={styles.heading}>{t('games.commandLine.done')}</Text>
            <Text style={styles.text}>{t('games.commandLine.doneHint')}</Text>
          </>
        ) : loading ? (
          <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
        ) : expired || !request ? (
          <>
            <Text style={styles.heading}>{t('games.commandLine.expired')}</Text>
            <Text style={styles.text}>{t('games.commandLine.expiredHint')}</Text>
          </>
        ) : (
          <>
            <Text style={styles.heading}>{t('games.commandLine.ask', { device: request.device })}</Text>
            <Text selectable style={styles.code}>
              {request.code}
            </Text>
            <Text style={styles.text}>{t('games.commandLine.hint', { username: username ?? '' })}</Text>
            <View style={styles.actions}>
              <Button text={t('games.commandLine.allow')} fullWidth loading={state === 'busy'} disabled={state === 'busy'} onPress={() => void allow()} />
              <Button text={t('common.cancel')} variant="secondary" fullWidth disabled={state === 'busy'} onPress={navigation.goBack} />
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePage },
  body: { alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xxxxl },
  heading: { ...theme.typography.headline1, color: theme.colors.textPrimary, textAlign: 'center' },
  code: { ...theme.typography.title3, color: theme.colors.textPrimary },
  text: { ...theme.typography.body, color: theme.colors.textTertiary, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: theme.spacing.xs, marginTop: theme.spacing.md },
}));
