import type { RefObject } from 'react';

import { Dialog } from '@base-ui/react/dialog';
import { Switch } from '@base-ui/react/switch';
import { Tabs } from '@base-ui/react/tabs';
import { AudioLines, X } from 'lucide-react';

import type { NoiseSuppressionSnapshot } from '../model/noise-suppression-controller';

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
  onEnabledChange(enabled: boolean): void;
};

export function AudioSettingsDialog({
  open,
  onOpenChange,
  triggerRef,
  snapshot,
  onEnabledChange,
}: AudioSettingsDialogProps) {
  const disabled =
    snapshot.status === 'loading' || snapshot.status === 'unsupported';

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
              <div className="meeting-settings-setting">
                <div className="meeting-settings-copy">
                  <h2
                    id="meeting-settings-suppression-title"
                    className="meeting-settings-setting-title"
                  >
                    Подавление фоновых голосов
                  </h2>
                  <p
                    id="meeting-settings-suppression-description"
                    className="meeting-settings-setting-description"
                  >
                    Приглушает постороннюю речь рядом с вами, чтобы собеседники лучше
                    слышали ваш голос.
                  </p>
                </div>
                <div className="meeting-settings-switch-block">
                  <Switch.Root
                    className="meeting-settings-switch"
                    checked={snapshot.requested}
                    disabled={disabled}
                    aria-labelledby="meeting-settings-suppression-title"
                    aria-describedby="meeting-settings-suppression-description meeting-settings-suppression-status"
                    onCheckedChange={onEnabledChange}
                  >
                    <Switch.Thumb className="meeting-settings-switch-thumb" />
                  </Switch.Root>
                  <span
                    id="meeting-settings-suppression-status"
                    className="meeting-settings-status"
                    role="status"
                    aria-live="polite"
                    data-on={snapshot.status === 'on'}
                  >
                    {statusText(snapshot)}
                  </span>
                </div>
              </div>
              <div className="meeting-settings-brand">На базе Krisp</div>
            </Tabs.Panel>
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
