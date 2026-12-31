/** 有标题的单选弹层（外观、触感、游戏类型等）：SheetMenuModal，选中的那行右边一个对勾。选完由调用方关。 */
import { SheetMenuModal } from '../../components/SheetMenu';

export type SheetOption<T extends string> = { value: T; label: string };

export function SettingsSheet<T extends string>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: SheetOption<T>[];
  value: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  return (
    <SheetMenuModal
      visible={visible}
      onClose={onClose}
      title={title}
      groups={[options.map((option) => ({ key: option.value, label: option.label, selected: option.value === value, onPress: () => onSelect(option.value) }))]}
    />
  );
}
