# Host Moderation API Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Status:** Proposed; awaiting user approval before implementation.

**Goal:** Let the meeting host mute another participant's microphone or disconnect them through authenticated API requests.

**Spec:** `docs/specs/07-moderation-backend.md`.

**Architecture:** Extend the existing controller, meeting service, and LiveKit adapter. Resolve the meeting and check its stored `hostId` before calling LiveKit. Use the existing `isMeetingHost` helper and JWT guard.

**Tech Stack:** NestJS 12, Prisma Next, class-validator, existing livekit-server-sdk, Jest. No new dependencies.

## Global Constraints

- One reviewable slice for spec 07. Do not commit or start spec 08 before explicit user approval.
- Preserve all existing uncommitted changes, including chat work and editor settings.
- Keep LiveKit credentials server-side and participant tokens without `roomAdmin`.
- Do not log credentials or tokens.
- Code, comments, and documentation stay English.

## Proposed API Contract

- `POST /api/meetings/:id/mute`, body `{ "identity": "user:12" }` or a guest identity.
- `POST /api/meetings/:id/remove`, same body.
- Require a valid JWT: unauthenticated requests receive 401; authenticated non-hosts receive 403.
- Successful requests return 204 without a response body.
- Invalid or missing identity receives 400. Invalid, absent, or expired meeting receives 404. Check ownership before making any LiveKit request.
- The mute endpoint discovers the target's published microphone tracks on the server and calls `mutePublishedTrack(room, identity, track.sid, true)` for each. Camera and screen-share tracks are untouched. No microphone track receives 409 `microphone_not_found`.
- Missing LiveKit participant or room receives 404 `participant_not_found`; missing server configuration keeps the existing 503 behavior. Other SDK failures propagate as server errors without reporting success.
- Remove disconnects the participant using `removeParticipant`. This is the existing spec's disconnect action, not a persistent ban.

## Approach

Use the existing service boundaries. A separate moderation module would duplicate meeting lookup and authorization for two endpoints. Accepting a client-provided track SID would require extra checks to enforce microphone-only muting; resolving tracks server-side keeps the request small and enforces that constraint directly.

## Files

| File | Responsibility |
| --- | --- |
| `backend/src/meetings/dto/moderate-participant.dto.ts` | Required nonblank string `identity`; reject whitespace-only input without rewriting the identity. |
| `backend/src/meetings/meetings.controller.ts` | JWT-protected mute/remove routes and 204 responses. |
| `backend/src/meetings/meetings.service.ts` | Shared meeting lookup, expiry and host check, then dispatch to LiveKit. |
| `backend/src/meetings/livekit.service.ts` | Microphone discovery/muting, participant removal, SDK not-found mapping. |
| `backend/src/meetings/meetings.service.spec.ts` | Authorization and delegation tests with Prisma and LiveKit mocked. |
| `backend/src/meetings/livekit.service.spec.ts` | Track selection, SDK arguments, and error mapping with SDK calls mocked. |
| `backend/src/meetings/meetings.controller.spec.ts` | Route integration through a Nest test app with mocked services/auth strategy. |
| `docs/decisions.md` | Record the approved request contract and microphone selection decision. |
| `docs/specs/07-moderation-backend.md` | Update status after verification; record manual checks still outstanding. |

## Review Focus

- Non-host requests must make zero LiveKit calls, for both actions.
- Client-supplied host information must never determine authorization.
- Screen-share audio and camera tracks must never be muted by this endpoint.
- Missing/expired meetings and missing participants must not report success.
- Invalid bodies and absent JWTs must fail before moderation executes.

## Task 1: Authorized moderation slice

**Interfaces:** `MeetingsService.muteParticipant(meetingId: string, userId: number, identity: string): Promise<void>` and `removeParticipant` with the same signature. `LiveKitService.muteMicrophone(roomName: string, identity: string): Promise<void>` and `removeParticipant(roomName: string, identity: string): Promise<void>`.

- [ ] Write failing service tests: for both actions, a different user ID throws `ForbiddenException` and calls neither LiveKit action; the host delegates the stored meeting ID and target identity. Missing/invalid/expired meeting IDs return 404 without a LiveKit call.
- [ ] Write failing adapter tests: mute only microphone-source tracks with `muted: true`; cover multiple microphone tracks, no microphone, a missing participant, SDK failure, and successful removal with the exact room/identity arguments.
- [ ] Write failing HTTP tests using an isolated Nest app with the production validation pipe and `/api` prefix: valid host returns 204; signed-in non-host returns 403; missing JWT returns 401; absent/non-string/blank identity returns 400. A forged `hostId` field cannot authorize a non-host. Mock JWT validation rather than bypassing the guard entirely.
- [ ] Run `yarn --cwd backend test --runInBand`; confirm new tests fail because moderation is not implemented.
- [ ] Implement the DTO, adapter methods, shared host check, and controller routes described above. Reuse `isMeetingId`, `isMeetingExpired`, `isMeetingHost`, and existing Temporal conversion. Keep current token issuance behavior intact.
- [ ] Run `yarn --cwd backend test --runInBand`; require all existing and new tests to pass.
- [ ] Record the approved decisions and update this plan's checkboxes with observed results.

## Task 2: Verification and review gate

- [ ] Run `yarn --cwd backend exec tsc --noEmit --incremental false` and `yarn --cwd frontend typecheck`; require exit 0.
- [ ] Run `yarn --cwd backend lint`; require exit 0.
- [ ] Run `yarn --cwd backend test --runInBand` and `yarn --cwd frontend test`; require exit 0.
- [ ] If a configured live room and authenticated participants are available, verify microphone mute, removal, and non-host 403 through the API. Otherwise explicitly report this live check as unverified; mocked SDK tests do not establish live media behavior.
- [ ] Report results and changed files, then stop for user review. Do not commit or start spec 08.
