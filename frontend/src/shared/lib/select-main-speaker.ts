export const SPEAKER_HOLD_MS = 1200;

export type ParticipantView = {
  identity: string;
  joinedAt: number;
  cameraOn: boolean;
};

export type ScreenShareView = {
  identity: string;
  publishedAt: number;
  trackSid: string;
};

export type CameraState = {
  centerIdentity: string | null;
  pending: { identity: string; since: number } | null;
};

export type MainTile =
  | { kind: 'screen'; identity: string; trackSid: string }
  | { kind: 'camera'; identity: string }
  | null;

export type SpeakerSelection = {
  main: MainTile;
  side: string[];
  extraShares: ScreenShareView[];
  state: CameraState;
};

export const emptyCameraState: CameraState = {
  centerIdentity: null,
  pending: null,
};

function compareIdentity(left: string, right: string) {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

function byJoin(participants: readonly ParticipantView[]) {
  return [...participants].sort((left, right) => {
    if (left.joinedAt !== right.joinedAt) {
      return left.joinedAt - right.joinedAt;
    }

    return compareIdentity(left.identity, right.identity);
  });
}

function hasIdentity(participants: readonly ParticipantView[], identity: string) {
  return participants.some((participant) => participant.identity === identity);
}

function earliest(
  participants: readonly ParticipantView[],
  cameraOn: boolean | null,
) {
  const sorted = byJoin(participants);

  if (cameraOn === null) {
    return sorted[0];
  }

  return sorted.find((participant) => participant.cameraOn);
}

function nextCameraState(input: {
  now: number;
  participants: readonly ParticipantView[];
  loudestIdentity: string | null;
  state: CameraState;
}): CameraState {
  const loudest =
    input.loudestIdentity !== null &&
    hasIdentity(input.participants, input.loudestIdentity)
      ? input.loudestIdentity
      : null;
  const centerHere =
    input.state.centerIdentity !== null &&
    hasIdentity(input.participants, input.state.centerIdentity);

  if (!centerHere) {
    if (loudest) {
      return { centerIdentity: loudest, pending: null };
    }

    const next =
      earliest(input.participants, true) ?? earliest(input.participants, null);

    return { centerIdentity: next?.identity ?? null, pending: null };
  }

  if (loudest === null || loudest === input.state.centerIdentity) {
    return { centerIdentity: input.state.centerIdentity, pending: null };
  }

  const pending =
    input.state.pending?.identity === loudest
      ? input.state.pending
      : { identity: loudest, since: input.now };

  if (input.now - pending.since >= SPEAKER_HOLD_MS) {
    return { centerIdentity: loudest, pending: null };
  }

  return { centerIdentity: input.state.centerIdentity, pending };
}

function liveShares(
  shares: readonly ScreenShareView[],
  participants: readonly ParticipantView[],
) {
  return shares
    .filter((item) => hasIdentity(participants, item.identity))
    .sort((left, right) => {
      if (left.publishedAt !== right.publishedAt) {
        return left.publishedAt - right.publishedAt;
      }

      return compareIdentity(left.identity, right.identity);
    });
}

export function selectMainSpeaker(input: {
  now: number;
  participants: readonly ParticipantView[];
  shares: readonly ScreenShareView[];
  loudestIdentity: string | null;
  state: CameraState;
}): SpeakerSelection {
  const state = nextCameraState(input);
  const live = liveShares(input.shares, input.participants);
  const share = live[0];

  if (share) {
    return {
      main: { kind: 'screen', identity: share.identity, trackSid: share.trackSid },
      side: byJoin(input.participants).map((participant) => participant.identity),
      extraShares: live.slice(1),
      state,
    };
  }

  if (!state.centerIdentity) {
    return { main: null, side: [], extraShares: [], state };
  }

  return {
    main: { kind: 'camera', identity: state.centerIdentity },
    side: byJoin(input.participants)
      .map((participant) => participant.identity)
      .filter((identity) => identity !== state.centerIdentity),
    extraShares: [],
    state,
  };
}
