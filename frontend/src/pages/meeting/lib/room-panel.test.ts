import { createElement } from 'react';

import { useParticipantTracks } from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

import { ControlCapsule } from '../ui/ControlCapsule';
import { ParticipantsPanel } from '../ui/ParticipantsPanel';
import { type RoomPanel, toggleRoomPanel } from './room-panel';

vi.mock('@livekit/components-react', () => ({
  useParticipantTracks: vi.fn(() => []),
  useRoomContext: () => ({}),
  useLocalParticipant: () => ({}),
  MediaDeviceMenu: () => null,
}));

it('opens one panel at a time and closes on a second click', () => {
  expect(toggleRoomPanel(null, 'participants')).toBe('participants');
  expect(toggleRoomPanel('participants', 'chat')).toBe('chat');
  expect(toggleRoomPanel('chat', 'participants')).toBe('participants');
  expect(toggleRoomPanel('participants', 'participants')).toBeNull();
  expect(toggleRoomPanel('chat', 'chat')).toBeNull();
});

it('lists self and remote participants with accessible camera and microphone states', () => {
  const participants = [
    {
      identity: 'self',
      name: 'Ирина',
      isLocal: true,
      isCameraEnabled: true,
      isMicrophoneEnabled: false,
    },
    {
      identity: 'alex',
      name: 'Алексей',
      isLocal: false,
      isCameraEnabled: false,
      isMicrophoneEnabled: true,
    },
  ] as Participant[];
  const html = renderToStaticMarkup(
    createElement(ParticipantsPanel, { participants, onClose: vi.fn() }),
  );
  expect(html).toContain('Все участники');
  expect(html).toContain('Ирина');
  expect(html).toContain('(вы)');
  expect(html).toContain('Алексей');
  expect(html).toContain('aria-label="Закрыть список участников"');
  expect(html).toContain('aria-label="Микрофон включён"');
  expect(html).toContain('aria-label="Микрофон выключен"');
  expect(html).toContain('aria-label="Камера включена"');
  expect(html).toContain('aria-label="Камера выключена"');
  for (const { identity } of participants) {
    expect(useParticipantTracks).toHaveBeenCalledWith(
      [Track.Source.Camera, Track.Source.Microphone],
      identity,
    );
  }
});

function toolbar(panel: RoomPanel | null) {
  return renderToStaticMarkup(
    createElement(ControlCapsule, {
      panel,
      unread: 3,
      onLeave: vi.fn(),
      onTogglePanel: vi.fn(),
      settingsOpen: false,
      onOpenSettings: vi.fn(),
      settingsTriggerRef: { current: null },
      onSendReaction: vi.fn(),
    }),
  );
}

it('shows the participant count only inside the participants panel', () => {
  const participants = [
    {
      identity: 'self',
      name: 'Ирина',
      isLocal: true,
      isCameraEnabled: true,
      isMicrophoneEnabled: false,
    },
    {
      identity: 'alex',
      name: 'Алексей',
      isLocal: false,
      isCameraEnabled: false,
      isMicrophoneEnabled: true,
    },
  ] as Participant[];
  const panelHtml = renderToStaticMarkup(
    createElement(ParticipantsPanel, { participants, onClose: vi.fn() }),
  );
  expect(panelHtml).toContain('Все участники (2)');

  const html = toolbar('participants');
  expect(html).toContain('aria-label="Участники"');
  expect(html).toContain('aria-controls="meeting-participants"');
  expect(html).not.toContain('meeting-participant-count');
  expect(html).not.toContain('Всего участников');
});

it('keeps opening panels without an active toolbar highlight', () => {
  expect(toolbar(null)).not.toContain('bg-white/14');
  expect(toolbar('participants')).not.toContain('bg-white/14');
  expect(toolbar('chat')).not.toContain('bg-white/14');
});

it('marks unread chat with a dot and an accessible status, and clears them when chat is open', () => {
  const html = toolbar(null);
  expect(html).toContain('aria-describedby="meeting-chat-unread"');
  expect(html).toContain('Есть новые сообщения в чате');
  expect(html).not.toContain('99+');
  expect(html).not.toContain('>3<');

  const chatOpen = toolbar('chat');
  expect(chatOpen).not.toContain('aria-describedby="meeting-chat-unread"');
  expect(chatOpen).not.toContain('Есть новые сообщения в чате');
  expect(chatOpen).not.toContain('bg-rose-400');
});

