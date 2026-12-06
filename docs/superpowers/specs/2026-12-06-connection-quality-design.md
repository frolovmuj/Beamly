# Connection quality indicators — design

Date: 2026-12-06
Status: approved by user (indicator on all tiles including own; no summary pill; bars + tooltip)

## Feature

Every participant tile in the meeting room shows a small three-bar connection
quality icon with a tooltip. This includes the local participant's own tile.
There is no separate summary pill near the call timer.

## Data source

LiveKit already computes connection quality on the SFU (RTT, packet loss,
jitter) and pushes it to clients:

- `participant.connectionQuality` — `'excellent' | 'good' | 'poor' | 'unknown'`
  (values from `livekit-client`'s `ConnectionQuality` type).
- Updates arrive via `ParticipantEvent.ConnectionQualityChanged`.

No custom `getStats`, no new measurements, no backend changes, no new
dependencies. `livekit-client@2.24.1` and `@livekit/components-react@2.9.25`
are already installed.

## Levels → presentation

| Level       | Bars                        | Color            | Tooltip label            |
| ----------- | --------------------------- | ---------------- | ------------------------ |
| `excellent` | 3 filled                    | green (green-400)| «Качество связи: отличное» |
| `good`      | 2 filled                    | green (green-400)| «Качество связи: хорошее»  |
| `poor`      | 1 filled                    | red (red-400)    | «Качество связи: плохое»   |
| `unknown`   | indicator not rendered      | —                | —                        |

The initial value comes from `participant.connectionQuality`; without
subscribing to `ConnectionQualityChanged` React would not re-render, so a hook
must subscribe and return the current level.

## Placement

Inside the participant name chip in `ParticipantTile`, order:
`[MicOff when mic disabled] [quality bars] [name]`. Works unchanged on the
stage tile, the side rail cards, and the mobile strip because they all render
through `ParticipantTile`.

## Tooltip

Base UI Tooltip from the already-installed `@base-ui/react` package
(`@base-ui/react/tooltip`; not used anywhere yet — verify the subpackage
exists in the installed version). The tooltip trigger is the bars icon.
When quality is `unknown` the indicator is not rendered, so there is no
tooltip either.

## New files

- `frontend/src/shared/lib/connection-quality.ts` — pure logic:
  `QualityLevel` type alias, and a mapping from level to
  `{ bars, filled, colorClass, label }` (or equivalent). Must be importable in
  a node-only vitest environment (no DOM / no livekit imports if avoidable).
- `frontend/src/shared/lib/connection-quality.test.ts` — vitest tests for the
  mapping (all four levels; label wording; bar counts).
- `frontend/src/pages/MeetingPage/ui/use-connection-quality.ts` — hook:
  `useConnectionQuality(participant: Participant)` returning the current
  level; initial value from `participant.connectionQuality`, updates on
  `ParticipantEvent.ConnectionQualityChanged`, unsubscribes on unmount /
  participant change.
- `frontend/src/pages/MeetingPage/ui/QualityBars.tsx` — SVG icon component:
  three vertical bars, filled per level, wrapped in the Base UI tooltip.

## Edited files

- `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx` — render
  `QualityBars` inside the chip.
- `frontend/src/pages/MeetingPage/ui/meeting-room.css` — only if a CSS tweak
  is genuinely needed.

## Out of scope

- `getStats`-based numeric details (RTT / packet loss in the tooltip).
- A summary pill near `CallTimer`.
- Warnings/banners on poor quality.
- Hysteresis/debounce of level changes (server updates are already smoothed;
  add later only if flicker is observed in practice).
- Any persistence, backend, or API changes.

## Known server limitation (verified 2026-12-06)

livekit-server's `connectionQualityWorker` (`pkg/rtc/room.go`) sends each
client only (a) its own quality and (b) the quality of participants whose
tracks that client is subscribed to. A participant that publishes no audio or
video is never included in any update, so their `connectionQuality` remains
`unknown` on all other clients and their bars stay hidden. This is not
fixable client-side — the uplink RTT/loss of a remote participant is
observable only by that participant and the SFU. Indicators appear on a
remote tile automatically when that participant starts publishing.
