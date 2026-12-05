import type { MainTile } from './select-main-speaker';

export function togglePinnedTile(
  current: MainTile,
  target: NonNullable<MainTile>,
): MainTile {
  if (
    current?.kind === target.kind &&
    current.identity === target.identity &&
    (current.kind === 'camera' ||
      (target.kind === 'screen' && current.trackSid === target.trackSid))
  ) {
    return null;
  }

  return target;
}

export function resolvePinnedTile(
  pinned: MainTile,
  participantIdentities: readonly string[],
  screenTrackSids: readonly string[],
): MainTile {
  if (!pinned || !participantIdentities.includes(pinned.identity)) {
    return null;
  }

  if (pinned.kind === 'screen' && !screenTrackSids.includes(pinned.trackSid)) {
    return null;
  }

  return pinned;
}
