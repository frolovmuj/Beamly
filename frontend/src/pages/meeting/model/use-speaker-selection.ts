import { useEffect, useRef, useState } from 'react';

import {
  useParticipants,
  useSpeakingParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import { Track, type Participant } from 'livekit-client';

import {
  emptyCameraState,
  selectMainSpeaker,
  type CameraState,
  type ScreenShareView,
} from '../lib/select-main-speaker';

function joinedAt(participant: Participant, seen: Map<string, number>) {
  const value = participant.joinedAt?.getTime();

  if (value !== undefined && !Number.isNaN(value)) {
    return value;
  }

  const existing = seen.get(participant.identity);

  if (existing !== undefined) {
    return existing;
  }

  const now = Date.now();
  seen.set(participant.identity, now);
  return now;
}

function collectShares(
  tracks: readonly TrackReferenceOrPlaceholder[],
  seen: Map<string, number>,
) {
  const live = new Set<string>();
  const shares: ScreenShareView[] = [];

  for (const track of tracks) {
    if (track.source !== Track.Source.ScreenShare || !track.publication) {
      continue;
    }

    const trackSid = track.publication.trackSid;
    live.add(trackSid);

    let publishedAt = seen.get(trackSid);

    if (publishedAt === undefined) {
      publishedAt = Date.now();
      seen.set(trackSid, publishedAt);
    }

    shares.push({
      identity: track.participant.identity,
      publishedAt,
      trackSid,
    });
  }

  for (const trackSid of seen.keys()) {
    if (!live.has(trackSid)) {
      seen.delete(trackSid);
    }
  }

  return shares;
}

export function useSpeakerSelection() {
  const participants = useParticipants();
  const speakers = useSpeakingParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const seenShares = useRef(new Map<string, number>());
  const seenJoins = useRef(new Map<string, number>());
  const cameraState = useRef<CameraState>(emptyCameraState);
  const [clock, setClock] = useState(0);
  const shares = collectShares(tracks, seenShares.current);
  const selection = selectMainSpeaker({
    now: Date.now(),
    participants: participants.map((participant) => ({
      identity: participant.identity,
      joinedAt: joinedAt(participant, seenJoins.current),
      cameraOn: participant.isCameraEnabled,
    })),
    shares,
    loudestIdentity: speakers[0]?.identity ?? null,
    state: cameraState.current,
  });

  cameraState.current = selection.state;

  useEffect(() => {
    if (!selection.state.pending) {
      return;
    }

    const id = window.setInterval(() => setClock((value) => value + 1), 200);
    return () => window.clearInterval(id);
  }, [selection.state.pending]);

  void clock;

  return { selection, participants, tracks, shares };
}
