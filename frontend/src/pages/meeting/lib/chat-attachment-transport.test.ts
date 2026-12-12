import { type ReceivedChatMessage, setupChat } from '@livekit/components-core';
import {
  ClientInfo_Capability,
  DataPacket,
  Encryption_Type,
} from '@livekit/protocol';
import {
  ConnectionState,
  type RemoteParticipant,
  Room,
  RoomEvent,
} from 'livekit-client';
import { setImmediate } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';

import { prepareChatDraft } from './chat-draft';

describe('installed LiveKit file-only chat transport', () => {
  it.each([
    ['', true],
    ['', false],
    ['caption', true],
    ['caption', false],
  ] as const)(
    'delivers draft=%j with attachment when compress=%s',
    async (text, compress) => {
      const sender = new Room();
      const receiver = new Room();
      sender.remoteParticipants.set('receiver', {
        identity: 'receiver',
        clientProtocol: 2,
        capabilities: [ClientInfo_Capability.CAP_COMPRESSION_DEFLATE_RAW],
      } as RemoteParticipant);
      receiver.remoteParticipants.set('sender', {
        identity: 'sender',
        name: 'Sender',
      } as RemoteParticipant);
      receiver.emit(RoomEvent.ConnectionStateChanged, ConnectionState.Connected);

      // Loop real SDK data packets back into another Room without a network connection.
      vi.spyOn(sender.engine, 'sendDataPacket').mockImplementation(
        async (packet) => {
          const received = DataPacket.fromBinary(packet.toBinary());
          received.participantIdentity = 'sender';
          receiver.engine.emit('dataPacketReceived', received, Encryption_Type.NONE);
        },
      );
      const received: ReceivedChatMessage[][] = [];
      const receiverChat = setupChat(receiver);
      const subscription = receiverChat.messageObservable.subscribe((messages) =>
        received.push(messages),
      );
      const file = new File(['%PDF-1.7'], 'report.pdf', { type: 'application/pdf' });

      try {
        await sender.localParticipant.sendText(prepareChatDraft(text, true) ?? '', {
          topic: 'lk.chat',
          attachments: [file],
          compress,
        });
        // Stream decompression and attachment association settle on subsequent event-loop turns.
        for (let index = 0; index < 10; index += 1) await setImmediate();
        expect(received.at(-1)?.[0]?.message).toBe(text || ' ');
        expect(received.at(-1)?.[0]?.attachedFiles?.[0]?.name).toBe('report.pdf');
        expect(await received.at(-1)?.[0]?.attachedFiles?.[0]?.text()).toBe(
          '%PDF-1.7',
        );
      } finally {
        subscription.unsubscribe();
        receiver.emit(RoomEvent.Disconnected);
        sender.emit(RoomEvent.Disconnected);
        vi.restoreAllMocks();
      }
    },
  );
});
