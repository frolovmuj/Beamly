import { useCallback, useEffect, useRef, useState } from 'react';

import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import type { RemoteParticipant } from 'livekit-client';
import { useTranslation } from 'react-i18next';

import {
  REACTIONS_TOPIC,
  REACTION_EMOJI,
  decodeReaction,
  encodeReaction,
} from '../lib/reaction-transport';

const REACTION_LIFETIME_MS = 3000;
const SEND_THROTTLE_MS = 1000;

export interface ReactionEntry {
  id: string;
  emoji: string;
  name: string;
}

export function useReactions(): {
  reactions: ReactionEntry[];
  sendReaction: (emoji: string) => void;
} {
  const room = useRoomContext();
  const { t } = useTranslation();
  const [reactions, setReactions] = useState<ReactionEntry[]>([]);
  const lastSentAt = useRef(0);
  const removalTimers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = removalTimers.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const appendReaction = useCallback((emoji: string, name: string) => {
    const entry: ReactionEntry = { id: crypto.randomUUID(), emoji, name };
    setReactions((current) => [...current, entry]);
    const timer = setTimeout(() => {
      removalTimers.current.delete(timer);
      setReactions((current) =>
        current.some((item) => item.id === entry.id)
          ? current.filter((item) => item.id !== entry.id)
          : current,
      );
    }, REACTION_LIFETIME_MS);
    removalTimers.current.add(timer);
  }, []);

  useEffect(() => {
    const onRoomDataReceived = (
      payload: Uint8Array,
      participant: RemoteParticipant | undefined,
    ): void => {
      const emoji = decodeReaction(payload);
      if (!emoji || !participant) return;
      appendReaction(
        emoji,
        participant.name ||
          participant.identity ||
          t('meeting.participant.fallback'),
      );
    };

    room.on(RoomEvent.DataReceived, onRoomDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, onRoomDataReceived);
    };
  }, [room, appendReaction, t]);

  const sendReaction = useCallback(
    (emoji: string) => {
      if (!REACTION_EMOJI.includes(emoji)) return;

      const now = Date.now();
      if (now - lastSentAt.current < SEND_THROTTLE_MS) return;
      lastSentAt.current = now;

      const { localParticipant } = room;
      void localParticipant
        .publishData(encodeReaction(emoji), {
          reliable: false,
          topic: REACTIONS_TOPIC,
        })
        .catch(() => undefined);

      // publishData does not echo back to the sender, so show it immediately.
      appendReaction(
        emoji,
        localParticipant.name || t('meeting.participant.youShort'),
      );
    },
    [room, appendReaction, t],
  );

  return { reactions, sendReaction };
}
