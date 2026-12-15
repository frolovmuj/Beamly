# Decisions

## 2026-12-14 — Bilingual UI with i18next

**Decision.** The frontend supports two locales, `en` and `ru`, through `i18next` and `react-i18next`. All user-facing copy — visible text, validation messages, `aria-label`, `title`, placeholders, toasts and empty/error states — lives in `frontend/src/shared/i18n/locales/{en,ru}.json`; a key-parity test keeps both dictionaries in sync. The language switcher renders in the `Header` (all pages including guest join), on the home page and on the auth page. The live meeting room has no switcher: viewers keep the locale they entered with.

The locale is chosen from the `beamly_locale` cookie, then `Accept-Language`, and defaults to English. The root route loader reads the same request headers during SSR and passes the locale to `LocaleProvider`; the client reuses it during hydration, so there is no flash of the wrong language and `<html lang>` is correct. Switching calls `i18n.changeLanguage` without navigation and persists the cookie for a year.

Pure helpers do not return translated copy. `validateChatAttachment` returns `ChatAttachmentError` codes, the screen recorder returns `RecordingError` codes, the noise-suppression controller returns `NoiseSuppressionError` codes, and `formatAttachmentSize` takes a unit translator so byte/KB/MB labels come from the dictionaries. Auth forms map `ApiError` statuses and OAuth callback codes to translation keys; `ApiError` itself no longer carries Russian display strings. Number and size formatting follows the active locale via `Intl`.

**Why.** The user asked to add an i18n library and make the site available in English and Russian. The previous UI mixed hardcoded English and Russian, so a single resource layer was needed to keep both versions complete and reviewable.

**Alternatives.** URL-prefixed locales (`/en/...`, `/ru/...`) were rejected because meeting links (`/m/:id`) must stay stable and shareable; client-only language detection was rejected because SSR would flash English before hydration; a custom translation layer was rejected in favor of the established i18next pair. Backend and Telegram bot copy remain out of scope (the bot intentionally replies in Russian per its own decision).

**Verification.** Frontend `tsc` typecheck, Vitest (26 files, 224 tests) and production build pass. SSR smoke checks returned `<html lang="ru">` and Russian home/auth/guest-join copy for `Accept-Language: ru`, `<html lang="en">` and English copy for `Accept-Language: en`, and the cookie overrode `Accept-Language`. `lint:fsd` reports only the pre-existing `src/entities/meeting/api/meetings.test.ts` public-API sidestep; no new FSD findings. Spec: `docs/superpowers/specs/2026-12-14-i18n-design.md`.

## 2026-12-12 — Remove unauthenticated legacy users API

**Decision.** Delete `UsersController` and unregister it from `UsersModule`, removing `GET /api/users/:id` and `POST /api/users`. These were unused Nest scaffold routes with no auth guard and no validation. The GET returned the full user row, including the password hash, email and linked GitHub/Telegram ids. The POST passed arbitrary fields straight to `UsersService.create`, including a raw `password` (not hashed) and unique `github_id` / `telegram_id` / `telegram_user_id`.

An attacker could pre-create a row with a victim's GitHub or numeric Telegram id and a known bcrypt hash; when the victim first signs in through that provider, the auth flow finds the row by provider id and issues tokens for it, while the attacker's password still works — account takeover. The route also allowed email squatting and database pollution.

`UsersService` remains the only user-creation path, called internally by the email/password, GitHub, Telegram OIDC and Telegram bot flows. `CreateUserDto` remains an internal input type. No HTTP endpoint returns raw user records; auth responses continue to strip passwords.

**Why.** Security: unauthenticated PII/password-hash disclosure and arbitrary-field injection. The new `telegram_user_id` made the pre-existing hole directly exploitable for Telegram account linking.

**Alternatives.** Guard the controller with `JwtAuthGuard` (rejected: leaves dead code, still lets any authenticated user inject provider ids and does not fix the password-hash disclosure); sanitize only the POST payload (rejected: leaves the GET disclosure); keep the routes for a future admin API (rejected: no consumer and no admin role).

**Verification.** Backend `tsc --noEmit`, lint, tests (12 suites, 86 tests) and build pass. A local smoke test against the built app returns 200 for `GET /api` and 404 for `GET /api/users/1`, `GET /api/users` and `POST /api/users`. The new `users.module.spec.ts` regression test asserts the module registers no HTTP controllers. The existing `test:e2e` suite remains blocked by the pre-existing Jest ESM/CommonJS cycle.

## 2026-12-12 — Telegram bot meeting creation and account linking

**Decision.** The Telegram bot used for Telegram login (`@beamlyCall_bot`) accepts `/create` in private chats and `/create@beamlyCall_bot` in groups. It creates a meeting through the existing `MeetingsService`, hosted by the sender's Telegram account, and replies in Russian with the `{FRONTEND_URL}/m/{id}` link, an inline "Открыть встречу" button, the 3-day lifetime and the guest-join note. `/start` and `/help` return short instructions. Creation is limited in memory to 10 meetings per hour per Telegram user, matching the web creation limit. The bot stores no chat history and does not persist messages.

Telegram OIDC `sub` and Bot API `from.id` are different identifiers: `sub` is opaque and remains in `User.telegram_id`; the numeric id is the OIDC `id` claim and `from.id`, stored in a new nullable unique `User.telegram_user_id`. Bot first use finds or creates a Telegram-only user by `telegram_user_id`. OIDC sign-in reads `id` (the existing `openid profile` scope supplies it), backfills `telegram_user_id` on an existing `sub` account, links a bot-created account by setting `telegram_id`, and when both accounts already exist merges the bot-created Telegram-only account into the `sub` account: its meetings are reassigned and the duplicate user is deleted. `telegram_id` keeps its existing meaning for compatibility.

Receiving: on every production boot the backend calls `getMe`, registers `{FRONTEND_URL}/api/telegram/webhook` with `setWebhook` (`allowed_updates: ['message']`) and publishes `/create`, `/help`, `/start` through `setMyCommands`. The webhook validates the `X-Telegram-Bot-Api-Secret-Token` header; the secret is HMAC-SHA256 keyed with `TELEGRAM_BOT_TOKEN` over the fixed label `telegram-webhook`, so no additional webhook env is needed and a token rotation re-registers it on restart. The endpoint returns HTTP 200 to Telegram even when internal processing fails, so Telegram does not retry and create duplicate meetings. `TELEGRAM_BOT_TOKEN` is optional: without it the bot is disabled and the site is unaffected. Webhook registration is skipped outside `NODE_ENV=production` and when `FRONTEND_URL` is not HTTPS.

**Why.** The user requested `/create` in their bot and approved automatic Telegram account creation, groups support and linking the bot account with the site Telegram account. The bot token is already available from BotFather. Webhook registration on boot fits the existing single Render service and avoids long-polling conflicts after Render Free sleeps. Auto-creation removes a separate sign-in step while preserving one Beamly account per Telegram user. Node 24's `fetch` and `crypto` avoid new dependencies.

**Alternatives.** Long polling (rejected: Render cold starts, duplicate pollers, no need for the public origin); a manual one-time `setWebhook` command (rejected: easy to forget after a URL or token change); requiring a site sign-in before `/create` (rejected by user); allowlisting only the owner's Telegram id (rejected by user); keeping bot accounts separate from OIDC accounts (rejected by user); deleting the OIDC account instead of the bot-created duplicate during a merge (rejected: risk to non-Telegram credentials and the identity used by the current sign-in).

**Verification.** Backend `tsc --noEmit`, lint, tests (11 suites, 85 tests) and build pass; the deploy supervisor tests pass (14 tests); `prisma db update --dry-run` reports 0 pending operations after the additive column migration. A local webhook smoke test against the built app returns 401 without the secret and with a wrong secret, and 200 with the derived secret for a non-command update. The existing `test:e2e` suite still fails to start on a pre-existing Jest ESM/CommonJS cycle in `@nestjs/throttler`, unrelated to this change. Not verified: the live Telegram round-trip (requires `TELEGRAM_BOT_TOKEN` on Render, a redeploy, `/create` in a real chat, opening the link and joining as a guest) and the presence of the numeric `id` claim in a real Telegram OIDC ID token with the current `openid profile` scope. If the claim is absent, the bot still works but account linking is skipped; verify by signing in through Telegram on the deployed site and checking that `User.telegram_user_id` is populated on the same row as `User.telegram_id`.
## 2026-12-12 — Meeting layouts, device status and local screen recording

**Decision.** Each viewer starts in speaker view. The top-right picker switches between speaker view and an equal grid (one camera or placeholder per participant plus each active share). Only the expand icon on a camera or share tile pins it locally; collapsing it or losing that tile restores the previous view. Speaker and share selection continue in the background. Every tile shows the owner's actual microphone and camera state, even on a screen share.

The round record icon next to screen sharing in the bottom toolbar asks the browser for a display surface with optional audio. `MediaRecorder` records only the returned stream, without publishing it to LiveKit, opening a microphone, or uploading data. Stopping from the room or browser, or leaving the room, finalizes a local WebM or MP4 download. Available audio, capture permissions and the download location depend on the browser. Closing the tab before finalization can lose the recording.

**Why.** The user requested per-viewer layouts, explicit device indicators and local recording. This supersedes the earlier single-layout and no-recording limits, without changing meeting access, speaker timing, concurrent share priority or server behavior.

## 2026-12-10 — Telegram login via official OIDC

**Decision.** The auth page gets a third button, "Continue with Telegram", next to GitHub. Sign-in runs through Telegram's official OpenID Connect provider at `https://oauth.telegram.org` (the legacy iframe Login Widget is archived): `GET /api/auth/telegram` generates a random `state` and a PKCE code verifier, stores them in a 10-minute HttpOnly `telegram_oauth` cookie scoped to `/api/auth/telegram`, and redirects to Telegram's authorization endpoint with `scope=openid profile`. `GET /api/auth/telegram/callback` validates the state, exchanges the code with PKCE, validates the ID token (signature via Telegram's JWKS, `iss`, `aud`, `exp`), finds or creates the user, issues the same JWT access/refresh pair as the other flows, sets the refresh cookie, and redirects to the frontend. Failures redirect to `/auth?error=telegram_invalid_state` or `telegram_error` with Russian copy. The code exchange and ID-token validation use the new backend dependency `openid-client` v6 (Arctic has no Telegram provider and does not verify ID tokens).

A Telegram identity is its own account, keyed by `User.telegram_id` (the OIDC `sub` claim): there is no email matching and no linking with existing GitHub or email/password accounts in this iteration; a "link Telegram" action for signed-in users may come later. **Amendment (2026-12-12):** Telegram accounts additionally carry the numeric `User.telegram_user_id` so the Telegram bot can map the same person to the same account; see the Telegram bot decision above. Telegram provides no email claim, so `User.email` becomes nullable — GitHub and email/password flows still require a real email, and Telegram accounts are created with `email: null`. Scopes are `openid profile` only; no `phone` and no `telegram:bot_access`. Telegram's manual-OIDC authorize URL does not use a `nonce`, so the transaction is bound by `state` + PKCE kept in the server-side HttpOnly cookie. `TELEGRAM_CLIENT_ID` / `TELEGRAM_CLIENT_SECRET` live only in server env; the deploy supervisor derives `TELEGRAM_CALLBACK_URL` as `{FRONTEND_URL}/api/auth/telegram/callback`, mirroring the GitHub callback. BotFather requires exact HTTPS redirect URIs and rejects `localhost`, so live verification happens on the deployed origin (`beamly-demo.onrender.com`), not on local dev.

**Why.** The user requested Telegram sign-in and approved: nullable email over a synthetic placeholder address, separate accounts with linking deferred, and the `openid-client` dependency. A full-page redirect flow matches the existing GitHub pattern, keeps the client secret server-side, and avoids the popup-based `telegram-login.js` library's third-party script, popup-blocking and COOP constraints.

**Alternatives.** Legacy iframe Login Widget (archived by Telegram); `telegram-login.js` popup returning an `id_token` to the browser (third-party script, popup/COOP constraints, still needs server-side ID-token validation); synthetic internal email like `tg<sub>@telegram.invalid` (rejected by user: fake data in DB and API); implementing account linking now (deferred by user); phone scope (unnecessary for this app).

**Verification.** Backend lint/tests/typecheck/build, frontend typecheck/tests/build and the deploy supervisor tests pass (recorded with the feature commit). Not verified by automated tests: the live Telegram round-trip. Live check on the deployed origin after Render env vars are set: sign in with a real Telegram account, reload to confirm the refresh cookie, confirm email/password and GitHub sign-ins still work.

## 2026-12-06 — Per-participant volume

**Decision.** Every remote participant tile (stage, side rail, mobile strip) shows a volume button at its top-left, visually mirroring the existing pin button. Clicking it opens a small popover with a slider 0–100% (step 5) and a percent label; the icon is a crossed-out speaker at 0%. The control affects all remote audio of that participant (microphone and screen-share audio) for the current viewer only; the local participant's own tile has no control. Volumes live in memory for the current room session only: a rejoin resets everything to 100%. No persistence, no backend, no new dependencies.

**Implementation.** `RemoteAudioTrack.setVolume` (livekit-client) stores the volume on the track object and re-applies it on every attach, so `RoomAudioRenderer` is untouched and a `ParticipantVolumeSync` observer applies per-identity volumes on top of it (skipping tracks already at the target, per-call try/catch). State is `participantVolumeStore` (MobX singleton next to `meeting-stage-store`; set/clamp/reset/snapshot). `TileVolumeControl` renders the button + Base UI `Popover` + Base UI `Slider` per the library's documented styling pattern. Reset on room unmount in `MeetingRoom`.

**Why.** User requested per-participant loudness control; LiveKit already owns audio element attachment and exposes the volume API on the track, so a custom Web Audio graph or replacing `RoomAudioRenderer` would duplicate it.

**Alternatives.** Custom `AudioRenderer`/Web Audio gain nodes (rejected: duplicates LiveKit volume persistence across attach cycles); persisted preferences (rejected: the room's other audio settings are also per-session); mute-only toggle (slider to 0 covers it with finer control).

**Verification.** `yarn --cwd frontend typecheck`, `yarn --cwd frontend test` (148 passed), `yarn --cwd frontend build` pass. Store behavior covered by unit tests. Not verified: actual loudness change in a live room with two clients.

## 2026-12-06 — Concurrent screen shares

**Decision.** The first (earliest observed) active screen share keeps the main stage. Other concurrently active shares render as tiles at the top of the side panel (desktop rail ≥1024px, mobile strip below), fitted whole (`object-contain`), each with the existing expand/pin button so the viewer can manually move one to the main stage. Pinning an extra share uses the existing local pin mechanism unchanged: while pinned the side panel stays hidden, a second press restores automatic layout, and the pin releases when the publication ends. When the earliest share ends, the next-earliest share automatically becomes the main tile. Camera/speaker selection rules are untouched; no backend or dependency changes.

**Implementation.** `selectMainSpeaker` now keeps live shares sorted ascending by `publishedAt` (tie → smaller identity) and picks the first as `main`; the new `SpeakerSelection.extraShares` field carries the rest in the same order. `SideParticipants` takes `shares` + `onTogglePinScreen` and renders share tiles (via `findShare`) before camera tiles. `RoomBody` wires `extraShares` to both rail and strip and pins via `{ kind: 'screen', identity, trackSid }`.

**Why.** User-reported: with two simultaneous shares, the second silently overrode the first on the stage and was unselectable, because the previous rule picked the newest share and the side panel showed only cameras.

**Supersedes.** The "newest share is main" rule in the 2026-11-14 meeting room stage decision and its restatement in the 2026-11-12 LiveKit rooms decision; speaker priority and hold rules there still apply.

**Verification.** `yarn --cwd frontend typecheck`, `yarn --cwd frontend test` (143 passed), `yarn --cwd frontend build` pass. Not verified: real two-client simultaneous sharing in a live room.

## 2026-12-06 — Connection quality indicators

**Decision.** Every participant tile in the meeting room shows a three-bar connection quality icon with a tooltip, including the local participant's own tile. The level is LiveKit's server-computed `participant.connectionQuality` ('excellent' | 'good' | 'poor' | 'unknown'), refreshed via `ParticipantEvent.ConnectionQualityChanged`; no custom `getStats`, no backend change, no new dependencies. Presentation: excellent → 3 green bars, good → 2 green bars, poor → 1 red bar, unknown → not rendered. The livekit-only transient `'lost'` value is presented as `poor`. Bars sit in the name chip between the mic-off icon and the name, so stage tiles, the side rail and the mobile strip get them through `ParticipantTile` unchanged. The tooltip is Base UI (`@base-ui/react/tooltip`, installed but previously unused) with Russian labels («Качество связи: отличное / хорошее / плохое»), trigger is a non-interactive span, delay 300 ms. No summary pill near the timer (user's choice): the own-tile indicator is the only view of one's own connection.

**Implementation.** Pure mapping in `shared/lib/connection-quality.ts` (DOM-free, node-testable; `toQualityLevel` normalizes raw values), tests in `connection-quality.test.ts`; `use-connection-quality.ts` hook subscribes to `ConnectionQualityChanged` and re-derives during render when the participant prop changes; `QualityBars.tsx` renders the SVG + tooltip and returns `null` for unknown. Pure CSS class fills, no `meeting-room.css` changes.

**Why.** The user requested connection quality indicators for all participants plus their own, as bars with a tooltip. LiveKit already measures RTT/loss/jitter on the SFU and pushes the level, so a custom measurement would duplicate it.

**Alternatives.** A summary pill next to the timer (rejected by user); `getStats`-based numeric details in the tooltip (out of scope); a native `title` fallback (not needed — the Base UI tooltip works via Portal); hysteresis on level changes (not needed unless flicker is observed).

**Verification.** Frontend test (139 passed), typecheck and production build pass. Not verified: real multi-client quality downgrades in a live room. Spec: `docs/superpowers/specs/2026-12-06-connection-quality-design.md`.

**Amendment (2026-12-06, user-reported).** The user saw indicators only on their own tile with a second client that published nothing. Confirmed from livekit-server (`pkg/rtc/room.go` `connectionQualityWorker`): the SFU sends each client its own quality plus the quality of participants **whose tracks that client is subscribed to**. A participant with no published tracks is never included, so their `connectionQuality` stays `unknown` and the bars stay hidden by design. Quality for such a participant is not observable client-side at all. Bars appear on a remote tile automatically once that participant publishes audio/video. No code change.

## 2026-12-06 — In-session emoji reactions

**Decision.** Participants can send one of eight fixed emoji (👍 👎 ❤️ 😂 😮 😢 🎉 👏) from the control pill. A smile button sits between share and chat (the gear from the audio-settings decision stays after chat). Clicking it opens a small popover above the button; picking an emoji sends it and closes the popover.

Reactions travel over the LiveKit data channel, not chat: `localParticipant.publishData` with `topic: 'reactions'` and `lossy: true`. The payload is JSON `{ emoji }`; the receiver validates the emoji against the fixed set and discards anything else. Sender info comes from the `DataReceived` event's participant. A client-side throttle of roughly 1 second between sends limits spam; no backend change is involved — the token already grants `canPublishData`.

Incoming reactions float up from the control capsule and fade out after about 3 seconds; `prefers-reduced-motion` keeps them as brief fades. The sender's own reaction is shown locally at send time (publishData does not echo back to the sender). No new dependencies; stage selection and pinning are untouched. Spec: `docs/superpowers/specs/2026-12-06-reactions-design.md`.

**Why.** Reactions are transient, so a lossy channel is enough and a lost packet costs nothing. A separate topic keeps them out of the `useChat` message stream, whose custom-handler rejection only covered chat itself. `setLocalMetadata` carries one value per participant and would not show rapid repeated reactions.

**Alternatives.** Sending reactions as chat messages would pollute the chat panel and the empty-text chunk workaround. A reliable channel would add ordering guarantees a floating emoji does not need. Rendering reactions next to the participant tile would touch the stage selection logic this feature must leave alone.

## 2026-12-06 — Second suppression provider switch

**Decision.** Audio settings contain two switches, first `Krisp`, then `DeepFilterNet`. Both start off on room entry. Enabling either selects it exclusively: stop the old processor before attaching the new one. Preserve the selected provider while muted and across device restarts; if cleanup fails, retain the actual old provider with a retryable error instead of reporting the new one active.

**Implementation.** Keep Krisp BVC unchanged. DeepFilterNet uses pinned `@lofcz/deepfilternet-web@0.1.0`, with embedded model weights in a roughly 34 MB WASM served by the app and loaded only when selected for an enabled microphone. Use a LiveKit adapter, a locally attributed worklet with explicit ready/error/disposal messages, and initial attenuation limit 80 dB. No API key, audio uploads, paid service or backend change. The original candidate `deepfilternet3-noise-filter@1.3.0` was rejected because its asset CDN returned 403 and initialization errors could silently bypass processing.

**Verification.** Automated controller/adapter tests, typecheck and production build pass; a VM check runs the actual bundled WASM in the vendored worklet, receives ready, processes 80 blocks with finite output and receives disposed. Browser smoke was attempted but could not complete while native browser control was interrupted by active user interaction. Actual two-client listening on the user's HyperX remains unverified. DeepFilterNet is noise suppression, not a guarantee of separating overlapping voices. Spec: `docs/superpowers/specs/2026-12-06-deepfilter-switch-design.md`.

## 2026-12-06 — Room audio settings and Krisp background voices

**Decision.** Add a gear between chat and leave opening `Настройки` with one `Аудио` tab and `Подавление фоновых голосов`. Use the browser integration `@livekit/krisp-noise-filter@0.4.6` with `useBVC: true`, loaded only when requested for an enabled local microphone. Default off on each room entry; no persisted preferences. Preserve intent across dialog closure, mute/unmute and microphone changes within the mounted room. Processing affects only the outbound microphone. No backend, account billing or existing room-selection changes.

The room owns the controller independently of the dialog. Confirm activation, report sanitized failure/unsupported states and retain ownership until cleanup succeeds. Enabling before microphone capture waits without requesting permissions. Base UI supplies modal, tabs and switch primitives; Lucide supplies the gear. Spec: `docs/superpowers/specs/2026-12-05-noise-suppression-design.md`.

**Why.** The user requested suppressing background conversations and approved the UI and Krisp provider. Plain browser noise suppression does not establish background-speaker suppression. The installed LiveKit React helper does not meet the required failure/lifecycle behavior unchanged.

**Verification limits.** Actual Cloud BVC entitlement, two-client listening with competing speech, device compatibility and interactive keyboard/browser checks remain unverified. Controller tests and builds do not prove acoustic suppression on a particular device. No paid upgrade was performed.

## 2026-12-05 — Local participant tile pinning

**Decision.** Add a persistent expand/collapse control at the top-right of participant tiles. Expanding a camera or the main screen-share tile pins that exact tile in the existing video area and hides both the desktop participant rail and mobile strip. The timer, call controls, and chat remain available. The pin belongs only to the current viewer and connection; no browser fullscreen or persistence is used. A second press restores the current automatic layout. A participant leaving or the pinned screen-share publication ending releases the pin, and a later rejoin/new publication does not restore it.

Automatic speaker selection and screen-share priority keep updating behind this local override; their existing rules are unchanged. Preserve tile fit, local camera mirroring, speaking indicators, and audio/chat lifecycles. No backend, API, or dependency changes.

**Why.** The user requested expanding a selected participant and explicitly confirmed hiding the other participant cards. Spec: `docs/superpowers/specs/2026-12-05-pin-participant-design.md`.

## 2026-11-30 — Meeting room "Beamly — Call" redesign with Paper `DotGrid`

**Decision.** The connected room is rebuilt to the "Beamly — Call" reference (`Beamly — Call-html.zip`, 1440×810, made responsive). Room root `#0a0a0a` + top radial glow (`ellipse 60% 32% at 40% 0% rgba(255,255,255,.07)`); 16/20px padding; 16px gap; Fredoka (with Inter fallback for Cyrillic) weight 500, `letter-spacing .01em`; Russian copy. One stage card (`#101010`, `border-white/8`, 24px radius) with a center glow (`ellipse 34% 44% at 50% 50% rgba(255,255,255,.1)`), a **Paper `@paper-design/shaders-react` `DotGrid`** masked white-dot layer, a small non-interactive timer pill centered above the stage card, and a borderless main participant; camera-off main shows a 104px avatar + name chip; camera `object-cover`, screen share `object-contain`. A **separate participant column between the stage and the chat** (vertical rail ≥1024px; horizontal strip below; dark cards, `border-white/8`, 16px radius). A **centered dark control pill below the stage** (`rgba(20,20,20,.9)`, `border-white/10`, 28px radius, 6px padding, 44px buttons, 30×44 chevrons, 1×20 separators, hover `white/10`, focus `#e6e6e6`, off mic/camera transparent (crossed-out icon only), chat/active share `white/14`, red leave `#d9363e`→`#e5484d`, `Phone` rotated 135°; order: copy, mic+chevron, camera+chevron, share, chat, leave; restyled `MediaDeviceMenu`; <560px hide chevrons/separators; no overlay). A **344px dark chat card** (`rgba(255,255,255,.025)`, `border-white/8`, 24px radius, 20px padding; title 18px, empty 14px, 44px composer `rgba(255,255,255,.05)`/`white/10` 22px, attach/send 44px; message bubbles; attachments unchanged; **closed by default**; **<1280px drawer** `right-4 inset-y-4`, backdrop, Escape, mobile close; stays mounted).

**Timer.** `CallTimer` starts on the first successful LiveKit `onConnected`, ticks 1s, `Date.now() - startedAt`, `mm:ss` `<1h`, `h:mm:ss` `≥1h`, clamp negative/NaN; pure `formatCallDuration` + tests. It is rendered in the left column before `RoomStage`, as a small non-interactive pill centered above the stage card (`<time>`, 32px high, rounded-full, dark `rgba(20,20,20,.9)` background, white/10 border, white/70 text, `pointer-events:none`, no hover/button semantics), so it never sits inside or overlays the card. **Local camera mirror.** The local participant's own camera video is mirrored with CSS `transform: scaleX(-1)` wherever it is shown (stage and side cards), using `participant.isLocal` plus the camera track source. Remote cameras and all screen shares stay unmirrored; the avatar, name chip and mic icon are not mirrored. **DotGrid.** `colorBack="rgba(0,0,0,0)"`, `colorFill="rgba(255,255,255,0.3)"`, `size=1`, `gapX=30`, `gapY=30`, `strokeWidth=0`, `sizeRange=0`, `opacityRange=0`, `shape="circle"`, 100%/100%; mask `radial-gradient(ellipse 55% 65% at 50% 50%, #000 0%, rgba(0,0,0,0) 100%)`; **static** (no animation, no reduced-motion branch); no-WebGL **CSS fallback** (same 30px `1px` white/30 dots + mask); `aria-hidden`; `pointer-events-none`; `StageDotGrid`. `useWebglSupported` extracted to `frontend/src/shared/lib/use-webgl-supported.ts` and reused by `GodRaysBackground`.

**Amendment (2026-11-30).** Per the user review, the timer is a small non-interactive pill centered above the stage card instead of sitting inside its top-left corner, and the off-state microphone/camera buttons no longer carry the persistent `white/10` fill that looked like hover; the crossed-out icons alone show the off state, while normal hover/focus feedback remains. The local participant's own camera is mirrored via CSS for that participant only; remote cameras and screen shares are not mirrored.

**Unchanged.** `selectMainSpeaker` rules/tests; `useSpeakerSelection`; `useChat` lifecycle (panel stays mounted, history in-memory, attachments); LiveKit connect/disconnect, `onDisconnected`, `leaving`, `meetingStageStore`; copy toasts; device selection; leave; `MeetingPage`; chat copy (Russian); no backend/API/security changes; **no new dependencies** (`@paper-design/shaders-react`, `@fontsource-variable/fredoka` already installed).

**Removed.** `LiquidMetalBackground`, `LiquidMetalRenderer`, liquid-glass tile/capsule styling, bottom-overlay capsule, `LiquidMetal`. New `StageDotGrid`, `CallTimer`, `SideParticipants`, `track-lookup`, `format-call-duration`, `use-webgl-supported`. `meeting-room.css` restyled for dark `.lk-device-menu` + 30×44 `.lk-button-menu`.

**Supersedes.** The background, tile chrome, capsule placement and chat styling parts of the 2026-11-14 meeting-room decision (and `LiquidMetalBackground`/`LiquidMetalRenderer`); the speaker-selection rules there still apply. The 2026-11-30 home entry's "Meeting room `LiquidMetalBackground` unaffected" is superseded by this removal. Spec `docs/specs/05-meeting-room.md` + `docs/specs/2026-11-14-meeting-room-design.md` updated; `docs/specs/06-chat.md` styling unaffected.

**Why.** User-requested redesign matching a concrete mockup + explicitly required Paper `DotGrid` shader; the requested `@paper-design/shaders-react` library already present; flat dark room + stage card matches the reference.

**Alternatives.** Keep liquid-metal background (rejected); CSS-only dots (rejected; user requested shader); chat open by default (rejected by user); side participants inside the stage card (rejected by user); translate room to English (rejected by user); use `PhoneOff` leave icon (reference uses rotated handset; `Phone` chosen); add a new dependency (not needed).

## 2026-11-30 — Home page "Beamly" redesign with GodRays background

**Decision.** The home page is rebuilt as the "Beamly" landing reference (source: `Beamly — Landing Screen.html`, canvas 1440×810, made responsive): full-bleed `#07080f`, centered `Beamly`, one CTA «Создать встречу». App name is **Beamly** (`<title>Beamly</title>`); CTA label is Russian; the rest of the app is not translated. No header on `/` (hidden via route check; other routes keep it). No paste-a-link block on home.

Background is **GodRays purple** via **`@paper-design/shaders-react`** `GodRays` (new dependency, user-requested; replaces the custom WebGL `AuroraRenderer` + `AuroraBackground`). `frontend/src/shared/ui/GodRaysBackground.tsx`: `colorBack=#07080f`, rays `#3b2fd6 / #8b5cf6 / #3898ff / #c4b5fd / #226edc`, `colorBloom=#a78bfa`, `bloom=0.4 intensity=0.8 density=0.3 spotty=0.3 midSize=0.2 midIntensity=0.4`, `speed=0.75`, `offsetY=-0.55`, `fit=cover`; reference CSS overlays (mask/blur, vignette, bottom/edge darkening); `prefers-reduced-motion` → `speed=0`; no-WebGL static fallback; `aria-hidden`. The reference itself renders rays with static CSS conic gradients; we use the requested shader with the same palette. CTA styling `.cta` per reference (hover/focus `#a5b4fc`). Fonts **Unbounded** + **Fredoka** (`@fontsource-variable/unbounded`, `@fontsource-variable/fredoka`; new dependencies, reference; `* Variable` family names; Fredoka has no Cyrillic → system fallback for the Russian CTA; Unbounded has Cyrillic; Inter/Geist Mono kept elsewhere).

Removed: `AuroraBlock`, `AuroraBackground`, `AuroraRenderer`, `NoiseOverlay`, `JoinByLink` (home block; `/m/:id` join + `meetingIdFromLink` retained), burgundy gradient, aurora CSS. **Meeting room `LiquidMetalBackground` unaffected by this home redesign** (superseded 2026-11-30 by the meeting-room redesign; `LiquidMetalBackground`/`LiquidMetalRenderer` removed). Functional behavior of `CreateMeetingButton` unchanged: created only for signed-in users; guest → `/login`; 401 → `/login`; 429 message; `/m/:id`. Spec 04 updated.

**Supersedes** the 2026-11-14 "The home aurora stays burgundy" note.

**Amendment (2026-11-30).** Per refined reference `бимли-2.html`: hero `Beamly` size `clamp(72px,12vw,168px)` (kept Unbounded; reference uses Newsreader `<em>Beam</em>ly`, `line-height:1`, `tracking-[-.035em]`, `weight 500`, `#f5f5f5`, `#0a0a0a`, greyscale god-rays + dot-grid + `JetBrains Mono`, `Free video meetings`, `Create meeting` — NOT adopted, only the two requested changes); CTA `.cta` restyled: `height:52px`, `padding:0 26px 0 28px`, `inline-flex`, `gap:10px`, `background:#e6e6e6`, `border:0`, `border-radius:999px`, `color:#0a0a0a`, `font-size:17px`, `font-weight:500`, `+ arrow svg`, hover `background:#ffffff`, `focus-visible outline:2px solid #e6e6e6; offset:3px`. CTA label stays «Создать встречу».

**Home text reveal (2026-11-30).** No Framer Motion added. Home hero `Beamly` + CTA get a CSS-only appear animation using existing `tw-animate-css`: `animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 ease-out`, CTA `delay-150`, `motion-reduce:animate-none` (honors `prefers-reduced-motion`); SSR-safe. `GodRaysBackground` keeps its own shader `speed` + reduced-motion handling. Why: simple reveal needs no JS animation library. Alternative considered: `motion`/`framer-motion` (not added).

**Why.** User-requested redesign matching a concrete reference + explicitly required `@paper-design/shaders-react` GodRays; a maintained shader library over a bespoke renderer; reduced-motion and no-WebGL resilience.

**Alternatives.** Static CSS conic gradients from the reference (not chosen; user requires the shader); keep custom `AuroraRenderer`; keep `JoinByLink`/header on home (removed on user instruction, "пока"); Google Fonts `@import` vs fontsource (chose fontsource); animated vs static (chose animated + reduced-motion + static fallback); global header removal (chose home-only).

## 2026-11-26 — Chat attachments

**Decision.** Use the existing `useChat` attachment support: `send(text, { attachments })` and received `attachedFiles`. Allow one JPG/JPEG or PDF per message, at most 10 MiB (10,485,760 bytes), with optional text. Validate extension, MIME when present, and header bytes; normalize missing MIME after validation. Render JPEG previews and download links for both formats using object URLs that are revoked when no longer needed. PDF files are downloadable cards, without an embedded viewer.

Files stay in connection-local memory and are delivered only to participants present when sent. Closing the panel keeps the subscription alive. Leaving drops the in-app history; downloaded copies remain on recipients' devices.

For a file-only message, send a single transport space and hide whitespace-only text in the UI. In the installed SDK, empty text produces no text chunk, so `useChat` cannot associate the incoming attachment. A packet-loopback regression test verifies actual SDK delivery with and without compression; turning compression off alone does not fix empty-text delivery. Validate incoming attachment containers and reject non-File entries, including malformed payloads accepted by the SDK's legacy chat path.

**Why.** The installed LiveKit components already associate file streams with chat messages. A bounded file size and restricted formats keep this first attachment slice small and consistent with the existing chat lifecycle.

**Alternatives.** A custom byte-stream protocol would duplicate attachment association and receipt. Server object storage would add retention and access rules outside the approved connection-only behavior. Header validation identifies formats but is not full file validation or malware scanning.

## 2026-11-26 — In-session chat

**Decision.** Use `useChat` from `@livekit/components-react` for realtime text. Keep its subscription active while the chat panel is closed so participants can see messages received earlier in the same call. Keep chat history in memory for the current connection.

**Why.** LiveKit already transports chat messages. A continuous subscription keeps messages available when the panel reopens.

**Alternatives.** A custom LiveKit data handler would duplicate message handling. Database or browser storage would retain messages beyond the current connection.

## 2026-11-14 — Meeting room stage

**Decision.** The connected room is a full-screen stage on `/m/:id`. The site header is hidden while that stage is mounted. Pre-join cards stay under the header. The home aurora stays burgundy. (Superseded 2026-11-30: home no longer uses aurora; see the home redesign entry above. Meeting room is unaffected.)

The stage background is a small WebGL fragment shader: dark metal folds, a silver highlight, and a faint iridescent edge, drifting over about half a minute. `prefers-reduced-motion` keeps a single frame. If WebGL is unavailable, the background is a static silver gradient. Tiles and the control pill are liquid glass (`backdrop-filter`). Camera video fills a rounded tile. A screen share is fitted whole inside its tile. There is no layout switch and no LiveKit grid.

Center priority is share, then voice, then camera, then join order. The newest screen share is the center immediately, even while someone is speaking. Older shares are not shown as cards. With no share, a new loudest speaker takes the center only after staying loudest for 1.2 seconds. Voice wins over an enabled camera, so a speaker with the camera off can be the center. Silence does not replace the current center. An enabled camera, and then earliest join, is used when the center seat is empty. The camera decision keeps updating during a share. This refines the client tile rules in the 2026-11-12 LiveKit rooms decision.

Copy confirmation uses the existing `sonner` dependency. The app mounts its toaster above the stage.

**Why.** The room should look like the liquid-metal references without a video asset or a graphics library. The home aurora cannot draw those folds. Share stays in front of speech so a presentation is not covered by the person talking. The 1.2 second wait stops the center from flickering when two people trade the loudest spot.

**Alternatives.** Layered CSS gradients would not match the folds. A looping video would match the stills and would add a heavy asset. Reusing the aurora renderer would keep the burgundy home look inside the call.

## 2026-11-12 — LiveKit rooms

**Decision.** Meetings run on LiveKit Cloud. Only a signed-in user can create one. Anyone with the link can join: a signed-in user under their account name, a guest after a display name of 1–40 characters. The link is `{FRONTEND_URL}/m/{id}`, where `id` is 128 random bits encoded as base64url.

A meeting row lasts 3 days. After `expiresAt` the API deletes the row and the LiveKit room and does not issue another token. LiveKit closes an empty room after 5 minutes (`emptyTimeout` 300). The same link can open a new LiveKit room until the row expires. Chat from the previous session is not kept.

At most 8 participants. Issuing a token for an identity that is already in the room does not take a new seat. A signed-in identity is `user:{id}`. A guest identity is `guest:{random}`. The token lasts 6 hours and may join, publish, subscribe, and send data. It has no `roomAdmin` grant. Mute and remove stay on the server, and only for the host, in a later spec.

Creating a meeting is limited to 10 rooms per hour per user. Issuing a token is limited to 30 requests per minute per IP. `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` stay in `backend/.env`. The browser receives `LIVEKIT_URL` and the token.

A screen share takes the main area as soon as it is published. If several shares are active, the newest one is main. When sharing stops, the main tile returns to speaker selection. Speaker selection keeps the previous camera tile for 1.2 seconds. Silence does not clear it. The 2026-11-14 meeting room decision refines this client rule. Those client rules are implemented in later specs.

`Meeting.hostId` stores the creator's user id. It is not a foreign key. Prisma Next 8.0.0-rc.11 emits a to-one relation whose TypeScript contract omits `nullable`, and `tsc` then rejects the client.

**Why.** LiveKit Cloud avoids operating a media server. Unguessable ids and the two rate limits matter because anyone with the link can join. Admin actions stay on the server so a participant token cannot mute or remove anyone. A 6-hour token covers a meeting and expires the same day.

**Alternatives.** Self-hosted LiveKit would mean running the media server. A token that lasts all 3 days would stay valid after the holder leaves. Putting `roomAdmin` on the participant token would let any client mute and remove. A real foreign key is the better host link once the contract generator emits `nullable`.

## 2026-11-12 — Temporal polyfill for Prisma DateTime

**Decision.** Load `temporal-polyfill/full/global` from `backend/src/prisma/db.ts` before the Prisma client is created.

**Why.** Prisma Next reads and writes `DateTime` as `Temporal.Instant`. Node 24 does not provide `Temporal`, so the first read or write of `User.createdAt` or `Meeting.expiresAt` throws `RUNTIME.TEMPORAL_UNAVAILABLE`. This is the polyfill Prisma documents for that runtime.

**Alternatives.** `TimestamptzString` would avoid Temporal for new columns and would leave the existing `User` timestamps broken. Node 26.8.2 ships `Temporal`, which this machine does not run.

## 2026-11-12 — Frontend API client, queries, and session state

**Decision.** Talk to the API through one Axios instance. Run server reads and writes through TanStack Query. Keep the signed-in user and access token in a MobX store, not in React context and not in `localStorage`.

**Why.** Axios interceptors attach the in-memory access token and, on 401, call `GET /api/auth/update-token` with the refresh cookie, store the new access token, and retry the request. The same call runs once on load, because a reload drops the access token from memory while the cookie remains. Query owns loading, errors, and cache for each request. The store is the place the header and the request interceptor both read, without a provider around the tree.

**Alternatives.** `fetch` in each call site would repeat credentials, headers, and error parsing. A React context would put session state back into the component tree. Persisting the access token in `localStorage` would keep it after the tab closes, which this iteration does not want.

## 2026-11-10 — Auth stack for iteration 1

**Decision.** Keep NestJS with `@nestjs/jwt` and `bcrypt`. Use Arctic for the GitHub OAuth code exchange. Do not adopt Better Auth or Clerk.

**Why.** Email/password sign-in and the user table already exist. Arctic replaces the hand-written token request with an OAuth client and does not need `express-session`. Passwords stay on `bcrypt`, which is a hashing library, not a custom hash.

**Alternatives.** Better Auth has no adapter for Prisma Next (`@prisma/orm-postgres`), so adopting it would mean changing the database layer for auth that already works. Clerk would move users to a vendor even though guests join a meeting without an account. `passport-github2` wants `express-session`, which this API does not use.
