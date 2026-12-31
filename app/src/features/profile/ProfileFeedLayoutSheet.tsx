/** 选主页「帖子」样式的弹窗（2026-12-22 用户要求：样式切换不放在列表顶部，点「帖子」标签上的箭头弹出来选） */
import { useTranslation } from 'react-i18next';
import { useUnistyles } from 'react-native-unistyles';

import { PROFILE_FEED_LAYOUTS } from '@quirk/data/models/timeline';
import { Columns3Icon, LayoutDashboardIcon, Rows3Icon } from '../../components/icons';
import { SHEET_MENU_ICON_SIZE, SheetMenuModal } from '../../components/SheetMenu';
import { profileFeedLayout } from '../../state/profileFeedLayout';

const ICONS = { timeline: Rows3Icon, masonry3: Columns3Icon, masonry2: LayoutDashboardIcon };
const LABELS = { timeline: 'drawer.layoutTimeline', masonry3: 'profile.layoutThreeColumns', masonry2: 'profile.layoutTwoColumns' };

export function ProfileFeedLayoutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const layout = profileFeedLayout.use();
  const items = PROFILE_FEED_LAYOUTS.map((value) => {
    const Icon = ICONS[value];
    return {
      key: value,
      label: t(LABELS[value]),
      icon: <Icon size={SHEET_MENU_ICON_SIZE} color={theme.colors.textPrimary} />,
      selected: value === layout,
      onPress: () => {
        onClose();
        profileFeedLayout.set(value);
      },
    };
  });
  return <SheetMenuModal visible={visible} onClose={onClose} title={t('profile.feedLayoutTitle')} groups={[items]} />;
}
