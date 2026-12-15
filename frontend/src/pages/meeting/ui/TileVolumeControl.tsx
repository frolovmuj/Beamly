import { useState } from 'react';

import { Popover } from '@base-ui/react/popover';
import { Slider } from '@base-ui/react/slider';
import { type Participant } from 'livekit-client';
import { Volume2, VolumeX } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useTranslation } from 'react-i18next';

import { participantVolumeStore } from '../model/participant-volume-store';

const TRIGGER_CLASSES =
  'absolute top-2 left-2 z-20 flex touch-manipulation items-center justify-center rounded-full border border-white/10 bg-black/60 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export const TileVolumeControl = observer(function TileVolumeControl({
  participant,
  variant,
}: {
  participant: Participant;
  variant: 'stage' | 'card';
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const identity = participant.identity;
  const name = participant.name || identity;
  const value = Math.round(participantVolumeStore.volume(identity) * 100);
  const label = t('meeting.participant.volume', { name });

  if (participant.isLocal) {
    return null;
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        className={`${TRIGGER_CLASSES} ${variant === 'stage' ? 'size-11' : 'size-9'}`}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
      >
        {value === 0 ? (
          <VolumeX aria-hidden className="size-4" />
        ) : (
          <Volume2 aria-hidden className="size-4" />
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="start" sideOffset={8} className="z-50">
          <Popover.Popup className="w-56 origin-[var(--transform-origin)] rounded-2xl border border-white/10 bg-[rgba(20,20,20,.95)] p-3 text-white shadow-xl outline-none">
            <div className="flex items-center gap-3">
              <Slider.Root
                className="flex w-full touch-none select-none"
                value={value}
                min={0}
                max={100}
                step={5}
                onValueChange={(next) =>
                  participantVolumeStore.setVolume(identity, next / 100)
                }
              >
                <Slider.Control className="flex w-full items-center py-2">
                  <Slider.Track className="h-1 w-full rounded-full bg-white/15">
                    <Slider.Indicator className="rounded-full bg-white/80" />
                    <Slider.Thumb
                      aria-label={t('meeting.participant.volumeSlider')}
                      className="size-3.5 rounded-full border border-white/20 bg-white select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>
              <span className="w-10 shrink-0 text-right text-xs text-white/70 tabular-nums">
                {value}%
              </span>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
});
