/**
 * Presentation mapping for LiveKit connection quality levels.
 *
 * Kept DOM-free and livekit-free (types only via strings) so it can be unit
 * tested in the node-only vitest environment.
 */

export type QualityLevel = 'excellent' | 'good' | 'poor' | 'unknown';

/**
 * Raw values reported by `participant.connectionQuality`. livekit-client also
 * has a transient 'lost' value that we collapse into 'poor' for presentation.
 */
export type RawQualityLevel =
  | 'excellent'
  | 'good'
  | 'poor'
  | 'lost'
  | 'unknown';

export interface ConnectionQualityPresentation {
  /** Total number of bars in the indicator. */
  bars: number;
  /** How many bars are filled, counted from the shortest one up. */
  filled: number;
  /** Tailwind fill class for filled bars (SVG). */
  colorClass: string;
  /** Russian tooltip label. */
  label: string;
}

const PRESENTATIONS: Record<
  QualityLevel,
  ConnectionQualityPresentation
> = {
  excellent: {
    bars: 3,
    filled: 3,
    colorClass: 'fill-green-400',
    label: 'Качество связи: отличное',
  },
  good: {
    bars: 3,
    filled: 2,
    colorClass: 'fill-green-400',
    label: 'Качество связи: хорошее',
  },
  poor: {
    bars: 3,
    filled: 1,
    colorClass: 'fill-red-400',
    label: 'Качество связи: плохое',
  },
  unknown: {
    bars: 3,
    filled: 0,
    colorClass: 'fill-white/30',
    label: 'Качество связи: нет данных',
  },
};

/**
 * Normalizes a raw livekit quality value. 'lost' (participant temporarily lost
 * connection to the SFU) is presented as 'poor'; anything unrecognized is
 * treated as 'unknown'.
 */
export function toQualityLevel(quality: string): QualityLevel {
  switch (quality as RawQualityLevel) {
    case 'excellent':
      return 'excellent';
    case 'good':
      return 'good';
    case 'poor':
    case 'lost':
      return 'poor';
    default:
      return 'unknown';
  }
}

export function getConnectionQualityPresentation(
  level: QualityLevel,
): ConnectionQualityPresentation {
  return PRESENTATIONS[level];
}
