import { renderToStaticMarkup } from 'react-dom/server';
import { type TrackReference, useParticipantTracks } from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { expect, it, vi } from 'vitest';

import { ParticipantTile } from './ParticipantTile';

vi.mock('@livekit/components-react', () => ({
  useIsSpeaking: () => false,
  useParticipantTracks: vi.fn(() => []),
  VideoTrack: () => <video />,
}));
vi.mock('./QualityBars', () => ({ QualityBars: () => <span>Quality</span> }));
vi.mock('./TileVolumeControl', () => ({ TileVolumeControl: () => null }));

it.each([
  [true, true, 'Камера включена', 'Микрофон включён'],
  [true, false, 'Камера включена', 'Микрофон выключен'],
  [false, true, 'Камера выключена', 'Микрофон включён'],
  [false, false, 'Камера выключена', 'Микрофон выключен'],
] as const)('shows camera %s and microphone %s on a shared screen', (camera, mic, cameraLabel, micLabel) => {
  const participant = {
    identity: 'alex',
    name: 'Алексей',
    isCameraEnabled: camera,
    isMicrophoneEnabled: mic,
  } as Participant;
  const track = {
    participant,
    source: Track.Source.ScreenShare,
    publication: { track: {}, isMuted: false },
  } as TrackReference;
  const html = renderToStaticMarkup(
    <ParticipantTile participant={participant} track={track} fit="contain" variant="stage" />,
  );

  expect(useParticipantTracks).toHaveBeenCalledWith(
    [Track.Source.Camera, Track.Source.Microphone],
    participant.identity,
  );
  expect(html).toContain('<video');
  expect(html).toContain(`aria-label="${cameraLabel}"`);
  expect(html).toContain(`aria-label="${micLabel}"`);
  expect(html).toContain('Quality');
  expect(html).toContain('Алексей');
});

it.each([true, false])('sizes a local placeholder card with grid=%s', (grid) => {
  const participant = { identity: 'self', isLocal: true } as Participant;
  const html = renderToStaticMarkup(
    <ParticipantTile participant={participant} fit="cover" variant="card" grid={grid} />,
  );

  expect(html.includes('aspect-video')).toBe(!grid);
  expect(html.includes('h-full w-full min-h-0 min-w-0')).toBe(grid);
  expect(html).toContain('aria-label="Камера выключена"');
  expect(html).toContain('aria-label="Микрофон выключен"');
});
