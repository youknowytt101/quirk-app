/**
 * 新建合集面板（m3037 CreateClusterSheet / CreateClusterSheetContent + m3042 CreateSheetHeader）。
 * 入口：自己主页 Collections 页的「新建」卡片、关注页 Collections 页的「新建」卡片。
 * - 面板高度按内容（m2160 SheetContent 没传 detents 时默认 ['auto']；full 只把底部安全区从 paddingBottom 换成 marginBottom，
 *   不是整屏高，2026-11-24 用户对照参考版更正）；内容 container 左右 md、paddingTop md
 * - 页头（m3042）：左 40×40 圆形关闭钮（background 底、hairline surfaceBorder 描边、shadows.raised、
 *   24 的 CloseIcon primary），中间标题「New collection」largePlus primary，右边 40 宽占位
 * - 名字输入：居中、typography.bodyLarge、marginVertical xl、primary；占位「Collection name」tertiary；
 *   最长 24（MAX_CLUSTER_NAME_LENGTH，m2317；6j-1b 前误写成 100）；面板出现后自动聚焦（原 onDidPresent）
 * - 私密行（privateContainer：row、space-between、上下 md）：「Make private」regularPlus primary +
 *   「Only visible to you」caption tertiary（参考版文案「For just you and your collaborators」，2026-11-18 随协作者功能删除改写）；右侧系统 Switch（track secondary / primary）
 * - 「Create Collection」Button fullWidth；名字为空禁用，创建中 loading
 * 创建成功：关面板并进入新合集（原 onPostCreateNavigation）；失败提示 errors.unableToCreateCluster。
 * 参考版名字下面还有协作者预览（CreateCollabPreview，从关注的人里勾选），本版没做。
 * 2026-11-18 本版加过的标价行随 2026-11-21 去掉付费删除（改成 Pro 会员；2026-11-23 起 Pro 元素按上传者算，见 features/pro）。
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type TextInputInstance } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppSwitch } from '../../../components/AppSwitch';
import { SheetTitle } from '../../../components/GlassSheetPage';
import { SheetFrame } from '../../../components/SheetMenu';
import { Button } from '../../../components/Button';
import { repositories } from '@quirk/data';
import { useToastStore } from '../../../state/toastStore';
import { AppTextInput } from '../../../components/AppTextInput';

/** m2317 MAX_CLUSTER_NAME_LENGTH = 24（6j-1b 从 100 更正：m3037 dep[25] 就是 m2317） */
const MAX_CLUSTER_NAME_LENGTH = 24;

type CreateClusterFormProps = {
  onClose: () => void;
  /** 创建成功后回调新合集 id（调用方负责跳转） */
  onCreated: (clusterId: string, name: string) => void;
  /**
   * 建子合集（m3037 subClusterParentClusterId / Name / IsPrivate，6j-1b 从 Move 面板「Create subcollection」进来）：
   * 标题换 cluster.newSubCluster；父合集私密时 m2318 resolveNewClusterPrivacy 锁成私密（开关 disabled、透明 0.4、
   * 说明换 cluster.privateParentDescription）
   */
  parentCluster?: { id: string; isPrivate: boolean } | null;
};

export function CreateClusterSheet({ visible, overlay, ...props }: CreateClusterFormProps & { visible: boolean; overlay?: boolean }) {
  const inputRef = useRef<TextInputInstance>(null);
  // 每次打开都是空表单：打开时换一个 key，表单重新挂载
  const [openCount, setOpenCount] = useState(0);
  useEffect(() => {
    if (visible) setOpenCount((n) => n + 1);
  }, [visible]);

  return (
    // m3037：SheetContent full、insetAdjustment never，onDidPresent 聚焦输入框；键盘避让由原生面板处理。
    // 参考版没传 detents → 默认 ['auto']，面板高度跟内容走
    <SheetFrame visible={visible} onClose={props.onClose} onDidPresent={() => inputRef.current?.focus()} overlay={overlay}>
      <CreateClusterForm key={openCount} {...props} inputRef={inputRef} />
    </SheetFrame>
  );
}

/**
 * 新建合集面板的内容（不含面板本身）。新建元素面板（CreateFlow）点合集行时在同一个面板里换成它，
 * 面板不收起再弹出，只是高度跟着内容变（2026-12-13 用户要求）
 */
export function CreateClusterForm({
  onClose,
  onCreated,
  parentCluster,
  inputRef,
  autoFocus,
  onBack,
}: CreateClusterFormProps & {
  inputRef?: RefObject<TextInputInstance | null>;
  /** 挂上就聚焦（面板已经弹出、在面板里换到这一步时用；单独弹出的面板在 onDidPresent 里聚焦） */
  autoFocus?: boolean;
  /** 在新建面板里：回第一步 */
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);

  const canCreate = name.trim().length > 0 && creating === false;
  // m2318 resolveNewClusterPrivacy：父合集私密 → 强制私密并锁定
  const isLocked = parentCluster?.isPrivate === true;
  const effectivePrivate = isLocked || isPrivate;

  const handleCreate = async () => {
    if (canCreate === false) return;
    setCreating(true);
    try {
      const id = await repositories.cluster.createCluster({
        name: name.trim(),
        isPrivate: effectivePrivate,
        parentClusterId: parentCluster?.id ?? null,
      });
      onClose();
      onCreated(id, name.trim());
    } catch {
      useToastStore.getState().showError({ text: t('errors.unableToCreateCluster') });
    } finally {
      setCreating(false);
    }
  };

  return (
    <View>
      <SheetTitle title={parentCluster != null ? t('cluster.newSubCluster') : t('cluster.newCluster')} onBack={onBack} />
      <View style={styles.container}>
        <View>
          <View style={styles.nameWrapper}>
            <AppTextInput
              ref={inputRef}
              style={styles.nameInput}
              cursorColor={theme.colors.textPrimary}
              selectionColor={theme.colors.border}
              placeholder={t('cluster.clusterNamePlaceholder')}
              placeholderTextColor={theme.colors.textTertiary}
              value={name}
              onChangeText={setName}
              maxLength={MAX_CLUSTER_NAME_LENGTH}
              autoFocus={autoFocus}
              returnKeyType="done"
              onSubmitEditing={handleCreate}
            />
          </View>
        </View>
        <View>
          <View style={styles.privateContainer}>
            <View style={styles.privateLabelContainer}>
              <Text style={styles.privateLabelText}>{t('cluster.makePrivate')}</Text>
              <Text style={styles.privateLabelDescription}>{isLocked ? t('cluster.privateParentDescription') : t('cluster.privateDescription')}</Text>
            </View>
            <AppSwitch accessibilityLabel={t('cluster.makePrivate')} value={effectivePrivate} onValueChange={setIsPrivate} disabled={isLocked} />
          </View>
          <Button text={t('cluster.createCluster')} onPress={handleCreate} fullWidth loading={creating} disabled={canCreate === false} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
  },
  nameWrapper: { width: '100%' },
  // m3037 nameInput：typography.bodyLarge、md 圆角、includeFontPadding false、上下 xl、primary；没有 textAlign（靠左），也没有宽度限制
  nameInput: {
    ...theme.typography.bodyLarge,
    borderRadius: theme.borderRadius.md,
    includeFontPadding: false,
    marginVertical: theme.spacing.md,
    color: theme.colors.textPrimary,
  },
  privateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.md,
  },
  privateLabelContainer: { flex: 1 },
  privateLabelText: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  privateLabelDescription: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
