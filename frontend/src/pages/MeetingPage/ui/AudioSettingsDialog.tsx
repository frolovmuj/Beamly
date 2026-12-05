import type { RefObject } from 'react';

import { Dialog } from '@base-ui/react/dialog';
import { Switch } from '@base-ui/react/switch';
import { Tabs } from '@base-ui/react/tabs';
import { AudioLines, X } from 'lucide-react';

import type {
  NoiseSuppressionProvider,
  NoiseSuppressionSnapshot,
} from '../model/noise-suppression-controller';

const ENABLE_ERROR = 'Не удалось включить подавление голосов. Попробуйте ещё раз.';
const UNSUPPORTED_ERROR = 'В этом браузере функция недоступна';

function statusText(snapshot: NoiseSuppressionSnapshot): string {
  switch (snapshot.status) {
    case 'waiting':
      return 'Включится вместе с микрофоном';
    case 'loading':
      return 'Включение…';
    case 'on':
      return 'Включено';
    case 'unsupported':
      return UNSUPPORTED_ERROR;
    case 'error':
      return snapshot.error ?? ENABLE_ERROR;
    case 'off':
      return 'Выключено';
  }
}

export type AudioSettingsDialogProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  snapshot: NoiseSuppressionSnapshot;
  onEnabledChange(provider: NoiseSuppressionProvider, enabled: boolean): void;
};

export function AudioSettingsDialog({
  open,
  onOpenChange,
  triggerRef,
  snapshot,
  onEnabledChange,
}: AudioSettingsDialogProps) {
  const renderFilter = (
    provider: NoiseSuppressionProvider,
    title: string,
    description: string,
  ) => {
    const active = snapshot.provider === provider;
    const rowSnapshot = active
      ? snapshot
      : { provider, requested: false, status: 'off' as const, error: null };
    const disabled = rowSnapshot.status === 'loading' || rowSnapshot.status === 'unsupported';
    const titleId = `meeting-settings-${provider}-title`;
    const descriptionId = `meeting-settings-${provider}-description`;
    const statusId = `meeting-settings-${provider}-status`;

    return (
      <div className="meeting-settings-setting" key={provider}>
        <div className="meeting-settings-copy">
          <h2 id={titleId} className="meeting-settings-setting-title">{title}</h2>
          <p id={descriptionId} className="meeting-settings-setting-description">{description}</p>
        </div>
        <div className="meeting-settings-switch-block">
          <Switch.Root
            className="meeting-settings-switch"
            checked={rowSnapshot.requested}
            disabled={disabled}
            aria-labelledby={titleId}
            aria-describedby={`${descriptionId} ${statusId}`}
            onCheckedChange={(enabled) => onEnabledChange(provider, enabled)}
          >
            <Switch.Thumb className="meeting-settings-switch-thumb" />
          </Switch.Root>
          <span id={statusId} className="meeting-settings-status" role="status" aria-live="polite" data-on={rowSnapshot.status === 'on'}>
            {statusText(rowSnapshot)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="meeting-settings-backdrop" />
        <Dialog.Popup
          id="meeting-settings"
          className="meeting-settings-popup"
          aria-labelledby="meeting-settings-title"
          aria-describedby="meeting-settings-dialog-description"
          finalFocus={triggerRef}
        >
          <div className="meeting-settings-header">
            <Dialog.Title
              id="meeting-settings-title"
              className="meeting-settings-title"
            >
              Настройки
            </Dialog.Title>
            <Dialog.Close
              type="button"
              className="meeting-settings-close"
              aria-label="Закрыть настройки"
            >
              <X className="size-[19px]" strokeWidth={1.5} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description
            id="meeting-settings-dialog-description"
            className="sr-only"
          >
            Настройки звука встречи
          </Dialog.Description>
          <Tabs.Root defaultValue="audio">
            <Tabs.List
              className="meeting-settings-tab-list"
              aria-label="Раздел настроек"
            >
              <Tabs.Tab value="audio" className="meeting-settings-tab">
                <AudioLines className="size-4" strokeWidth={1.5} aria-hidden />
                Аудио
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="audio" className="meeting-settings-body">
              {renderFilter('krisp', 'Krisp', 'Подавление фоновых голосов и шума.')}
              <div className="meeting-settings-brand">На базе Krisp</div>
              {renderFilter('deepfilter', 'DeepFilterNet', 'Бесплатное ИИ-шумоподавление на вашем устройстве.')}
              <div className="meeting-settings-brand">На базе DeepFilterNet</div>
            </Tabs.Panel>
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
