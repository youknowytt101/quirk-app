/**
 * 游戏页的宿主外壳（2026-12-20 从网页版 GamePlayScreen.web.tsx 抽出来，网页版 iframe 和安卓 WebView 共用；docs/GAME_PUBLISHING.md 5.1）。
 * - 游戏铺满整屏（2026-12-25 用户定：去掉顶部黑条）。宿主只在右上角浮一个毛玻璃胶囊，游戏盖不住它：左半边三点打开 GameInfoSheet
 *   （介绍 / 排行榜 / 更多，能左右划；静音在「更多」里），右半边关闭。位置在开局时告诉游戏（useGameHost GAME_MENU），游戏自己让开
 * - 舞台：children 是平台的 iframe / WebView；上面盖加载封面（进度、失败、登录、重试）。安卓的毛玻璃只能模糊 BlurTargetView 里的东西，所以舞台包在里面
 * - 配色：游戏台（页面底、胶囊、加载封面）固定深色，不跟主题；弹出的面板跟主题
 */
import { BlurTargetView } from 'expo-blur';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type ViewInstance } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { darkTheme } from '@quirk/tokens/theme';
import { fixedColors } from '@quirk/tokens/tokens';

import { LogoSpinner } from '../../../components/LogoSpinner';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { GlassBackdrop } from '../../../components/GlassBackdrop';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { glassFill } from '../../../theme/barConstants';
import { openSignIn } from '../../../navigation/requireSignIn';
import { ReportSheet } from '../../shared/ReportSheet';
import { GameInfoSheet } from './GameInfoSheet';
import { GAME_MENU, type GameHost } from './useGameHost';

/** 点按范围比看得见的胶囊上下各多这么多。用真实尺寸不用 hitSlop：网页版的 hitSlop 扩不出去 */
const MENU_PAD = 5;
const MENU_PLACE = { height: GAME_MENU.height + MENU_PAD * 2, width: GAME_MENU.width };
/** 毛玻璃上再垫的深色：浅色画面上白图标也看得清 */
const MENU_FILL = { borderRadius: GAME_MENU.height / 2, backgroundColor: glassFill(darkTheme.colors.surfaceSheet, 0.4) };
/** BlurTargetView 是第三方组件，样式用普通对象 */
const STAGE_STYLE = { flex: 1, backgroundColor: fixedColors.mediaBackground };

export function GameHostView({
  host,
  insets,
  onOpenProfile,
  children,
}: {
  host: GameHost;
  insets: { top: number; right: number };
  onOpenProfile: (userId: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [reportOpen, setReportOpen] = useState(false);
  const stageRef = useRef<ViewInstance | null>(null);
  const { phase } = host;
  const covered = phase !== 'ready';

  return (
    <View style={styles.page}>
      <BlurTargetView ref={stageRef} style={STAGE_STYLE}>
        {children}

        {covered ? (
          <View style={styles.cover}>
            {phase === 'failed' || phase === 'missing' || phase === 'ended' || phase === 'needLogin' ? (
              <>
                <Text style={styles.coverText}>
                  {phase === 'missing'
                    ? t('games.detail.missing')
                    : phase === 'ended'
                      ? t('games.player.ended')
                      : phase === 'needLogin'
                        ? t('games.player.needLogin')
                        : t('games.player.failed')}
                </Text>
                {phase === 'needLogin' ? (
                  <Button text={t('games.player.login')} size="small" fitContent onPress={() => openSignIn()} />
                ) : phase !== 'missing' ? (
                  <Button text={t('games.player.retry')} size="small" fitContent onPress={host.restart} />
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.coverTitle} numberOfLines={2}>
                  {host.title}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round(host.progress * 100)}%` }]} />
                </View>
                <LogoSpinner size={24} tintColor={fixedColors.onMedia} />
              </>
            )}
          </View>
        ) : null}
      </BlurTargetView>

      <View style={[styles.menu, MENU_PLACE, { top: insets.top + GAME_MENU.top - MENU_PAD, right: insets.right + GAME_MENU.right }]}>
        <View style={styles.menuGlass}>
          <GlassBackdrop blurTarget={stageRef} borderRadius={GAME_MENU.height / 2} dark />
          <View style={[StyleSheet.absoluteFill, MENU_FILL]} />
        </View>
        <CustomPressable
          accessibilityRole="button"
          accessibilityLabel={t('games.player.more')}
          accessibilityState={{ expanded: host.menuOpen }}
          onPress={() => host.setMenuOpen(true)}
          style={styles.menuButton}
        >
          <MoreIcon size={20} color={fixedColors.onMedia} />
        </CustomPressable>
        <View style={styles.menuDivider} />
        <CustomPressable accessibilityRole="button" accessibilityLabel={t('games.player.close')} onPress={host.close} style={styles.menuButton}>
          <CloseIcon size={20} color={fixedColors.onMedia} />
        </CustomPressable>
      </View>
      <GameInfoSheet host={host} onOpenProfile={onOpenProfile} onReport={() => setReportOpen(true)} />
      {host.gameId ? <ReportSheet overlay visible={reportOpen} target={{ kind: 'game', id: host.gameId }} onClose={() => setReportOpen(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  page: { flex: 1, backgroundColor: fixedColors.mediaBackground },
  menu: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  menuGlass: { position: 'absolute', top: MENU_PAD, bottom: MENU_PAD, left: 0, right: 0, borderRadius: GAME_MENU.height / 2, boxShadow: theme.shadows.raised },
  menuButton: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  menuDivider: { width: StyleSheet.hairlineWidth, height: 16, backgroundColor: fixedColors.onMedia, opacity: 0.4 },
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.md,
    backgroundColor: '#121218',
    paddingHorizontal: theme.spacing.xl,
  },
  coverTitle: { ...theme.typography.body, color: fixedColors.onMedia, textAlign: 'center' },
  coverText: { ...theme.typography.subtext1, color: '#DDDDDD', textAlign: 'center' },
  progressTrack: { width: '60%', height: 6, borderRadius: theme.borderRadius.full, backgroundColor: '#33333D', overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: fixedColors.onMedia },
}));
