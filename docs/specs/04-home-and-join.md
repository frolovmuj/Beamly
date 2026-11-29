# 04. Home and join

Status: done. One commit. Depends on [03](03-meetings-backend.md). Do not start [05](05-meeting-room.md) until this passes typecheck and lint, and the manual check below is done.

Plan: [.cursor/plans/iteration-1-livekit.md](../../.cursor/plans/iteration-1-livekit.md).
Redesign plan: [.cursor/plans/2026-11-29-home-redesign.md](../../.cursor/plans/2026-11-29-home-redesign.md).

## Review

Stop when this spec is ready. Do not commit it, and do not start the next spec, until the user has reviewed it and explicitly approved moving on.

No media layout in this spec. "Token received" or a clear error is enough.

## Work

- [frontend/src/pages/HomePage/ui/HomePage.tsx](../../frontend/src/pages/HomePage/ui/HomePage.tsx): home page is the "Beamly" landing reference — full-bleed purple God Rays background ([frontend/src/shared/ui/GodRaysBackground.tsx](../../frontend/src/shared/ui/GodRaysBackground.tsx), `@paper-design/shaders-react`, reduced-motion + no-WebGL fallback), centered `Beamly`, one CTA. The CTA is «Создать встречу» for a signed-in user only. A guest goes to `/login` and returns to the button after sign-in. The header is hidden on `/`. The home page no longer includes a paste-a-link block; joining by link still works via `/m/:id` (and `meetingIdFromLink` in [frontend/src/shared/lib/meeting-link.ts](../../frontend/src/shared/lib/meeting-link.ts)); see [docs/decisions.md](../decisions.md). Calling by email is out of this iteration.
- Add `/m/:id` in [frontend/app/routes.ts](../../frontend/app/routes.ts). A guest enters a display name. A signed-in user calls `POST /api/meetings/:id/token` immediately. States: connected, meeting not found, meeting full.

## Done

A signed-in user creates a meeting and opens it. A second browser without an account joins by opening `/m/:id` from the link after entering a name.
