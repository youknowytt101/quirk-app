/**
 * 叠放头像（2026-11-30 抽出来，原来主页关注信息行 / 社区页大卡 / 「更多社区」弹窗各写一份）：
 * 23 圆框里放 miniPlus 20 头像，后一个左移 8，超出 max 的不画（m3316 ProfileInfo 的 followInfo 量到的尺寸）。
 * 圆框底色默认跟页面底（background）；在面板里用 sheetBackground，传 frameColor 换。
 */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Avatar } from './Avatar';
import type { AvatarPreview } from '@quirk/data/models/profile';

/** 圆框边长 / 后一个左移多少 */
const FRAME_SIZE = 23;
const OVERLAP = 8;

export function AvatarStack({
  avatars,
  max = 3,
  frameColor,
  style,
}: {
  avatars: AvatarPreview[];
  /** 最多画几个 */
  max?: number;
  /** 圆框底色（面板里传 sheetBackground） */
  frameColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      {avatars.slice(0, max).map((preview, index) => (
        <View key={index} style={[styles.frame, frameColor ? { backgroundColor: frameColor } : null, index > 0 && styles.overlap]}>
          <Avatar size="miniPlus" source={preview.avatar} seed={preview.seed} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', alignItems: 'center' },
  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    borderRadius: FRAME_SIZE / 2,
    backgroundColor: theme.colors.surfacePage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlap: { marginLeft: -OVERLAP },
}));
