# Pin Participant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan. Steps use checkbox syntax for tracking.

**Goal:** Expand a selected tile, hide other participant cards, and restore automatic layout on a second click.

**Architecture:** Keep `useSpeakerSelection` unchanged. Apply a local, validated `MainTile` override in `RoomBody` and pass expand/collapse controls through the tile components.

**Tech Stack:** Existing React 19, TypeScript, LiveKit, lucide-react, and Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-pin-participant-design.md`

## Global Constraints

- No backend, API, dependencies, storage, or LiveKit connection changes.
- No change to automatic speaker rules.
- Russian UI copy; English code, comments, and documentation.
- Worker owns only the files listed below. No commits. Others may be working in the repository; do not revert their edits.

## Review Focus

- A participant leaving releases the pin, including when a camera publication remains briefly.
- An ended screen-share releases the pin; a different screen-track SID cannot inherit it.
- Camera and screen-share tiles for the same identity are distinct targets.
- Desktop and mobile both hide other cards while keeping call controls accessible.
- Automatic selection continues during pinning and is restored unchanged on release.

### Task 1: Implement local tile expansion

**Files:**
- Create: `frontend/src/shared/lib/pinned-tile.ts`
- Test: `frontend/src/shared/lib/pinned-tile.test.ts`
- Modify: `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx`
- Modify: `frontend/src/pages/MeetingPage/ui/RoomStage.tsx`
- Modify: `frontend/src/pages/MeetingPage/ui/SideParticipants.tsx`
- Modify: `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx`

**Interfaces:**
- `togglePinnedTile(current: MainTile, target: NonNullable<MainTile>): MainTile` toggles an exact tile, comparing kind and identity and, for screen shares, track SID.
- `resolvePinnedTile(pinned: MainTile, participantIdentities: readonly string[], screenTrackSids: readonly string[]): MainTile` returns the valid target or null. Use publication presence, not subscription or camera mute state, for validity.
- Add `pinned?: boolean` and `onTogglePin?: () => void` to tile props. Add corresponding optional props to `RoomStage`. Add an optional `(identity: string) => void` callback to `SideParticipants`.

- [x] Write tests for pin, second-click unpin, switching targets, same-identity camera versus screen, changed screen SID, participant departure, camera-off identity validity, empty room, and null override. Run the focused test and observe failure before implementation.
- [x] Implement the pure helpers with the existing `MainTile` type.
- [x] Add local pin state to `RoomBody`; resolve it each render, clear invalid state so it cannot reappear, and override only rendered `selection.main` and `selection.side`. Keep calling `useSpeakerSelection` normally. Hide both side components while a valid pin exists. Pass the stage target exactly when toggling; side tiles target cameras.
- [x] Add a persistent top-right button using existing `Maximize2`/`Minimize2` icons, `type="button"`, Russian accessible label/title containing the participant name, `aria-pressed`, and keyboard focus styling. Keep it above video and decorative layers and operable on touch. Preserve tile appearance and media behavior.
- [x] Run `yarn --cwd frontend test`, `yarn --cwd frontend typecheck`, and `yarn --cwd frontend build`; fix in-scope failures. Report files, red/green test evidence, checks, and any concerns. Do not commit.

## Orchestrator verification

- [x] Review the complete change against the spec and request an independent review.
- [x] Run fresh frontend tests, typecheck, build, and `git diff --check`.
- [x] Report delivered behavior and any material verification limitations.
