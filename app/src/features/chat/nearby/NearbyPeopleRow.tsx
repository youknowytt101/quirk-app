/**
 * 【本版新增，2026-12-06 用户要求】会话列表里「添加微信朋友」下面一行「附近的人」：样式同 WeChatInviteRow
 * （左边 40 的圆形图标位、标题 + 一行说明、右边一个小按钮），点行或按钮进附近的人页（NearbyPeopleScreen）。
 * 显示规则跟着 WeChatInviteRow（ChatScreen）：搜索时不显示。
 * 2026-12-17 起在聊天页「推荐」一列（ChatRecommendations）置顶第二行。
 * 要登录（附近的人按账号的位置算）：游客点了先弹登录，登录后接着进（2026-12-19 游客也能进聊天页）。
 */
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';
import Svg, { Circle, Path } from 'react-native-svg';

import { ListRow, ListRowIcon } from '../../../components/ListRow';
import { Button } from '../../../components/Button';
import { requireSignIn } from '../../../navigation/requireSignIn';
import type { ChatStackParamList } from '../../../navigation/types';
import { ACTION_CONTAINER_WIDTH_RATIO } from '../../shared/ConnectionListItem';

/** 定位针图标，针眼透出底色 */
function LocationPinIcon({ size = 24 }: { size?: number }) {
  const { theme } = useUnistyles();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 21.5C12 21.5 5 15.2 5 10A7 7 0 0 1 19 10C19 15.2 12 21.5 12 21.5Z" fill={theme.colors.textPrimary} />
      <Circle cx="12" cy="10" r="2.6" fill={theme.colors.surfaceCard} />
    </Svg>
  );
}

export function NearbyPeopleRow() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<NavigationProp<ChatStackParamList>>();
  const onPress = () => requireSignIn(() => navigation.navigate('NearbyPeople'));

  return (
    <ListRow
      leading={
        <ListRowIcon>
          <LocationPinIcon />
        </ListRowIcon>
      }
      title={t('nearby.title')}
      subtitle={t('nearby.rowHint')}
      trailing={
        <View style={{ width: width * ACTION_CONTAINER_WIDTH_RATIO }}>
          <Button fullWidth size="small" variant="primary" text={t('nearby.rowAction')} onPress={onPress} />
        </View>
      }
      onPress={onPress}
    />
  );
}
