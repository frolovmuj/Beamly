import { renderToStaticMarkup } from 'react-dom/server';
import { type TrackReference, useParticipantTracks } from '@livekit/components-react';
import { type Participant, Track } from 'livekit-client';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';

import { createI18n } from '@shared/i18n';

import { ParticipantTile } from './ParticipantTile';

const i18n = createI18n('en');

vi.mock('@livekit/components-react', () => ({
  useIsSpeaking: () => false,
  useParticipantTracks: vi.fn(() => []),
  VideoTrack: () => <video />,
}));
vi.mock('./QualityBars', () => ({ QualityBars: () => <span>Quality</span> }));
vi.mock('./TileVolumeControl', () => ({ TileVolumeControl: () => null }));

it.each([
  [true, true, 'Camera on', 'Microphone on'],
  [true, false, 'Camera on', 'Microphone off'],
  [false, true, 'Camera off', 'Microphone on'],
  [false, false, 'Camera off', 'Microphone off'],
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
    <I18nextProvider i18n={i18n}>
      <ParticipantTile participant={participant} track={track} fit="contain" variant="stage" />
    </I18nextProvider>,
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
    <I18nextProvider i18n={i18n}>
      <ParticipantTile participant={participant} fit="cover" variant="card" grid={grid} />
    </I18nextProvider>,
  );

  expect(html.includes('aspect-video')).toBe(!grid);
  expect(html.includes('h-full w-full min-h-0 min-w-0')).toBe(grid);
  expect(html).toContain('aria-label="Camera off"');
  expect(html).toContain('aria-label="Microphone off"');
});
