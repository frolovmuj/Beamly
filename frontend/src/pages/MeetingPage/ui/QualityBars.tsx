import { Tooltip } from '@base-ui/react/tooltip';

import { type Participant } from 'livekit-client';

import {
  getConnectionQualityPresentation,
  type QualityLevel,
} from '../../../shared/lib/connection-quality';

import { useConnectionQuality } from './use-connection-quality';

const BAR_X = [0, 4.5, 9];
const BAR_HEIGHT = [4, 6.5, 9];

/**
 * Three-bar connection quality indicator with a Russian tooltip. Renders
 * nothing while quality is unknown. The trigger is a non-interactive span, so
 * hovering the bars (never focusing a control) opens the tooltip.
 */
export function QualityBars({
  participant,
  stage,
}: {
  participant: Participant;
  stage: boolean;
}) {
  const quality: QualityLevel = useConnectionQuality(participant);

  if (quality === 'unknown') {
    return null;
  }

  const presentation = getConnectionQualityPresentation(quality);
  const filledClass = presentation.colorClass;

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={300}
        render={
          <span className="flex shrink-0 cursor-default items-end" />
        }
      >
        <svg
          viewBox="0 0 11.5 9"
          className={stage ? 'h-3 w-3.5' : 'h-2.5 w-3'}
          aria-hidden="true"
        >
          {BAR_X.map((x, index) => (
            <rect
              key={x}
              x={x}
              y={9 - BAR_HEIGHT[index]}
              width="2.5"
              height={BAR_HEIGHT[index]}
              rx="1"
              className={
                index < presentation.filled
                  ? filledClass
                  : 'fill-white/30'
              }
            />
          ))}
        </svg>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner sideOffset={6}>
          <Tooltip.Popup className="z-50 rounded-lg bg-[rgba(10,10,10,.85)] px-2 py-1 text-xs text-white shadow-lg">
            {presentation.label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
