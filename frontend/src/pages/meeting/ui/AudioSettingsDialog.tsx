import type { RefObject } from 'react';

import { Dialog } from '@base-ui/react/dialog';
import { Switch } from '@base-ui/react/switch';
import { Tabs } from '@base-ui/react/tabs';
import { AudioLines, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type {
  NoiseSuppressionError,
  NoiseSuppressionProvider,
  NoiseSuppressionSnapshot,
} from '../model/noise-suppression-controller';

const noiseErrorKeys: Record<NoiseSuppressionError, string> = {
  enable_failed: 'meeting.noise.errors.enableFailed',
  disable_failed: 'meeting.noise.errors.disableFailed',
  unsupported: 'meeting.noise.status.unsupported',
};

function statusKey(snapshot: NoiseSuppressionSnapshot): string {
  switch (snapshot.status) {
    case 'waiting':
      return 'meeting.noise.status.waiting';
    case 'loading':
      return 'meeting.noise.status.loading';
    case 'on':
      return 'meeting.noise.status.on';
    case 'unsupported':
      return 'meeting.noise.status.unsupported';
    case 'error':
      return snapshot.error
        ? noiseErrorKeys[snapshot.error]
        : 'meeting.noise.errors.enableFailed';
    case 'off':
      return 'meeting.noise.status.off';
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
  const { t } = useTranslation();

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
            {t(statusKey(rowSnapshot))}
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
              {t('meeting.room.settingsTitle')}
            </Dialog.Title>
            <Dialog.Close
              type="button"
              className="meeting-settings-close"
              aria-label={t('meeting.room.settingsClose')}
            >
              <X className="size-[19px]" strokeWidth={1.5} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description
            id="meeting-settings-dialog-description"
            className="sr-only"
          >
            {t('meeting.room.settingsDescription')}
          </Dialog.Description>
          <Tabs.Root defaultValue="audio">
            <Tabs.List
              className="meeting-settings-tab-list"
              aria-label={t('meeting.room.settingsTabs')}
            >
              <Tabs.Tab value="audio" className="meeting-settings-tab">
                <AudioLines className="size-4" strokeWidth={1.5} aria-hidden />
                {t('meeting.room.audioTab')}
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="audio" className="meeting-settings-body">
              {renderFilter(
                'krisp',
                t('meeting.noise.krisp.title'),
                t('meeting.noise.krisp.description'),
              )}
              <div className="meeting-settings-brand">
                {t('meeting.noise.krisp.brand')}
              </div>
              {renderFilter(
                'deepfilter',
                t('meeting.noise.deepfilter.title'),
                t('meeting.noise.deepfilter.description'),
              )}
              <div className="meeting-settings-brand">
                {t('meeting.noise.deepfilter.brand')}
              </div>
            </Tabs.Panel>
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
