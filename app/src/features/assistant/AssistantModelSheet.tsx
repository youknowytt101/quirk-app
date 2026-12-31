/**
 * 【本版新增，2026-12-17 用户要求】AI 页输入框里模式药丸点开的面板：上一组选模式（Auto 自动匹配 / 快速 / 深度思考，
 * 接口支持深度思考时才有），下一组选模型（GraphQL assistantModels：平台的列出全部，非默认的 Pro 专属；自带接口的列它 /models 的）。
 * 游客和免费用户只能用快速模式（2026-12-21 用户定）：Auto 和深度思考标 PRO。
 * 选了 Pro 专属的模式 / 模型而自己不是 Pro：去套餐页，不选上。用平台接口时模型后面写积分倍率（2026-12-23）。打开面板时拉一次模型列表，拉不到只显示模式。
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { afterSheetsDismissed } from '../../components/AppSheet';
import { SheetMenuModal, type SheetMenuItem } from '../../components/SheetMenu';
import { fetchAssistantModels, type AssistantModel } from '@quirk/data/queries/assistantQueries';
import { effectiveReasoning, setAssistantModel, setAssistantReasoning, useAssistantStore, type AssistantReasoning } from '@quirk/data/state/assistantStore';
import { openPlans } from '../shared/pro/proGate';

/** 药丸上显示的字：选了模型显示模型名，否则显示模式 */
export function useAssistantModeLabel(): string {
  const { t } = useTranslation();
  const reasoning = useAssistantStore(effectiveReasoning);
  const model = useAssistantStore((s) => s.model);
  const thinkingSupported = useAssistantStore((s) => s.status?.thinkingSupported === true);
  if (model) return model;
  if (!thinkingSupported || reasoning === 'auto') return t('assistant.auto');
  return reasoning === 'deep' ? t('assistant.thinkingDeep') : t('assistant.thinkingFast');
}

export function AssistantModelSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const status = useAssistantStore((s) => s.status);
  const reasoning = useAssistantStore(effectiveReasoning);
  const model = useAssistantStore((s) => s.model);
  const [models, setModels] = useState<AssistantModel[]>([]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    fetchAssistantModels()
      .then((list) => {
        if (!alive) return;
        setModels(list);
        // 选过的模型已经不在列表里（换了接口等）、或要 Pro 而自己不是了：回到默认
        const st = useAssistantStore.getState();
        const picked = st.model ? list.find((m) => m.id === st.model) : null;
        const pro = st.status != null && !st.status.isGuest && st.status.source === 'PLATFORM' && st.status.chatLimit == null;
        if (st.model && list.length > 0 && (!picked || (picked.proOnly && !pro))) setAssistantModel(null);
      })
      .catch(() => {
        if (alive) setModels([]);
      });
    return () => {
      alive = false;
    };
  }, [visible]);

  // 平台接口下 Pro 不限次数：没有每日上限就是 Pro（自带接口的模型都不分 Pro）
  const isPro = status != null && !status.isGuest && status.source === 'PLATFORM' && status.chatLimit == null;

  const modeLocked = (key: AssistantReasoning) => status?.fastOnly === true && key !== 'fast';
  const modeItem = (key: AssistantReasoning, label: string): SheetMenuItem => ({
    key,
    label: modeLocked(key) ? t('assistant.modelPro', { name: label }) : label,
    selected: reasoning === key,
    onPress: () => {
      onClose();
      if (modeLocked(key)) {
        afterSheetsDismissed(openPlans);
        return;
      }
      setAssistantReasoning(key);
    },
  });
  const modes: SheetMenuItem[] = status?.thinkingSupported
    ? [modeItem('auto', t('assistant.modeAuto')), modeItem('fast', t('assistant.thinkingFast')), modeItem('deep', t('assistant.thinkingDeep'))]
    : [];

  const selectedModel = model ?? models.find((m) => m.isDefault)?.id ?? null;
  const modelLabel = (m: AssistantModel) => {
    const name = m.rate > 0 ? `${m.id} · ${m.rate}×` : m.id;
    if (m.isDefault) return t('assistant.modelDefault', { name });
    return m.proOnly && !isPro ? t('assistant.modelPro', { name }) : name;
  };
  const modelItems: SheetMenuItem[] = models.map((m) => ({
    key: `model:${m.id}`,
    label: modelLabel(m),
    selected: selectedModel === m.id,
    onPress: () => {
      onClose();
      if (m.proOnly && !isPro) {
        // 面板收完再开套餐页（收起动画中途推页面会冲突，同 SheetMenu awaitDismiss 的说明）
        afterSheetsDismissed(openPlans);
        return;
      }
      setAssistantModel(m.isDefault ? null : m.id);
    },
  }));

  return <SheetMenuModal visible={visible} onClose={onClose} title={t('assistant.model')} groups={[modes, modelItems]} />;
}
