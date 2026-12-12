import type { MainTile, ScreenShareView, SpeakerSelection } from '../lib/select-main-speaker';

export type RoomLayout = 'speaker' | 'grid';

export function gridTiles(
  identities: readonly string[],
  shares: readonly Pick<ScreenShareView, 'identity' | 'trackSid'>[],
): NonNullable<MainTile>[] {
  const participants = new Set(identities);
  const screens = new Map<string, string>();

  for (const { identity, trackSid } of shares) {
    if (participants.has(identity)) screens.set(trackSid, identity);
  }

  return [
    ...[...participants]
      .sort()
      .map((identity) => ({ kind: 'camera' as const, identity })),
    ...[...screens]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([trackSid, identity]) => ({
        kind: 'screen' as const,
        identity,
        trackSid,
      })),
  ];
}

export function sideTiles({
  side,
  extraShares,
}: Pick<SpeakerSelection, 'side' | 'extraShares'>): NonNullable<MainTile>[] {
  return [
    ...extraShares.map(({ identity, trackSid }) => ({
      kind: 'screen' as const,
      identity,
      trackSid,
    })),
    ...side.map((identity) => ({ kind: 'camera' as const, identity })),
  ];
}
