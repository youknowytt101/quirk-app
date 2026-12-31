/**
 * 【本版新增】Pro 标识：ProUserBadge 是用户名后面的小徽章（主页、元素上传者 / 保存者面板、搜索用户、关注 / 粉丝列表、聊天）。
 * 2026-11-25 用户定：暂时不区分认证和 Pro，Pro 就是认证——徽章统一用大卡主页「由 Quirk 认证」那个金色认证图标
 * （VerifiedProfileIcon，16），替代 2026-11-23 的 PRO 实心胶囊。不接收触摸。
 * 2026-11-24 去掉元素页右上角的「PRO」文字（ElementProLabel）：收藏门槛整套删除，收费系统待重做。
 */
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { VerifiedProfileIcon } from '../../../components/icons/SvgIcons';

const BADGE_SIZE = 16;

/** 用户名后面的认证（Pro）小徽章 */
export function ProUserBadge() {
  return (
    <View pointerEvents="none" style={styles.userBadge} accessibilityLabel="Verified">
      <VerifiedProfileIcon size={BADGE_SIZE} />
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  userBadge: {
    flexShrink: 0,
  },
}));
