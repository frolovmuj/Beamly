export type QualityLevel = 'excellent' | 'good' | 'poor' | 'unknown';

export type RawQualityLevel =
  | 'excellent'
  | 'good'
  | 'poor'
  | 'lost'
  | 'unknown';

export interface ConnectionQualityPresentation {
  bars: number;
  filled: number;
  colorClass: string;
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
