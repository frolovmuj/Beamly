# Room audio settings and background voice suppression

## Intent and approval

Make nearby background conversations less audible to other meeting participants. The user chose Krisp, explicitly required the setting to default to off, and approved the settings mockup before requesting an implementation plan. This document records that agreed direction; lifecycle and failure details below are implementation recommendations by the orchestrator.

Visual reference: [`../mockups/2026-12-05-audio-settings.html`](../mockups/2026-12-05-audio-settings.html). This is a standalone, interactive reference, with no microphone access or real processing. Its initially open dialog is for preview only; the product dialog starts closed.

## User experience

- Add a `Settings` Lucide gear between chat and the separator before leave in the existing room control capsule. Accessible label: `Настройки`. Keep it visible on mobile.
- Open a modal titled `Настройки`, with one selected tab, `Аудио`.
- Show one switch, `Подавление фоновых голосов`, and description: `Приглушает постороннюю речь рядом с вами, чтобы собеседники лучше слышали ваш голос.` Show a small `На базе Krisp` attribution using text; do not invent a Krisp logo.
- Default off for every fresh room entry, for guests and signed-in participants. Keep the preference while the same room body remains mounted, including mute/unmute, device changes, dialog closure, and transient reconnects. Do not store it in browser storage, user profiles, or the database.
- Apply changes immediately; no save button. Closing the dialog does not stop the filter. Support X, Escape, backdrop dismissal, keyboard focus containment and return to the gear.
- Use the approved dark styling: room `#0a0a0a`, modal `#171717`, 24px radius, subtle white border, muted secondary copy. Modal width at most 568px, viewport gutters at least 16px, bounded height and scrolling. Inherit the room font even when using a portal.
- In the actual app the dialog starts closed. Do not copy the prototype room, avatars, timer, preview banner, or inline script into product code.

## Setting states

| State | Switch | Status text | Behavior |
| --- | --- | --- | --- |
| Off | Unchecked | `Выключено` | No Krisp processor attached. |
| Waiting for microphone | Checked | `Включится вместе с микрофоном` | Remember intent; do not enable/unmute the microphone or request permission. |
| Loading | Checked, disabled | `Включение…` | Load resources and enable processing. Never label this as active. |
| On | Checked | `Включено` | Processing has been confirmed on the current microphone track. |
| Unsupported | Unchecked, disabled | `В этом браузере функция недоступна` | Leave ordinary meeting audio usable. |
| Error | Retryable; unchecked after failed enable | `Не удалось включить подавление голосов. Попробуйте ещё раз.` | Clear a failed enable request, detach owned processing, restore ordinary audio; preserve mute state. |

If turning off fails, keep the switch at its last confirmed value while reporting `Не удалось выключить подавление голосов. Попробуйте ещё раз.` in the error state. Allow another off attempt; do not claim processing stopped while it remains active. After cleanup actually succeeds, switch to off. This exception is represented by `status: 'error'`, `requested: true`, and the disable-error message.

Use the existing feature state/events on `LocalAudioTrack` and processor confirmation, rather than treating a fulfilled promise as proof of activation. A request can resolve without enabling the filter. Catch rejections and asynchronous disable events. While muted the user intent may stay checked, with the waiting status; this does not assert that microphone audio is being sent.

## Approaches

1. **Selected: LiveKit browser Krisp integration with BVC explicitly enabled.** Runs on the local microphone before publishing and fits the existing LiveKit Cloud setup. Requires a new frontend package, runtime model downloads, supported browser/device, and Cloud feature access.
2. **Browser `noiseSuppression` alone.** Low integration cost, but does not establish background-speaker suppression, which is the user's goal. Keep normal browser audio behavior when the feature is off.
3. **Direct Krisp SDK or server-side processing.** Adds separate SDK/licensing or media routing work. Unnecessary for this feature; no new media service or agent participant.

## Technical decisions

- Add exactly `@livekit/krisp-noise-filter@0.4.6`, inspected on 2026-12-05. Its peer dependency is `livekit-client: ^2.18.7`; current `livekit-client@2.24.1` and `@livekit/components-react@2.9.25` are compatible. Pin the version and update `frontend/yarn.lock`. Do not upgrade the existing LiveKit packages as part of this feature.
- Instantiate `KrispNoiseFilter({ useBVC: true })`. An unconfigured `KrispNoiseFilter()` is not sufficient evidence of BVC. Use defaults for model quality/buffering and keep debug logs off.
- Dynamically import the module only after the user requests suppression and an enabled local microphone track exists. No runtime import/model warmup on initial room entry, dialog opening, or an off preference. Type-only imports are fine for SSR.
- Use LiveKit's public track processor API, with a small independently testable controller and a room-owned React hook. Keep it alive in `RoomBody`, not the conditional dialog contents.
- Do not use the installed `useKrispNoiseFilter` hook unchanged: its `setEnabled(...).finally(...)` path marks the requested state as enabled even after failure, and it does not meet the error/lifecycle contract here.
- Keep user intent and actual processing state separate. Serialize processor mutations and invalidate stale operations when the track changes, the user turns the setting off, or the room unmounts. Dispose only processors this feature owns; never stop a foreign processor or a microphone track.
- Turn off by detaching the owned processor with `stopProcessor()` so the SDK restores the capture path/constraints. If initialization fails before attachment, explicitly destroy the unattached instance too. Avoid destroying an attached instance twice: LiveKit owns its destruction when stopping/unpublishing the track.
- Let LiveKit handle same-track device restarts; confirm processing after restart. Create a fresh processor if LiveKit destroys it or replaces the local track. Never attach a destroyed instance to a new track.
- Observe relevant public track events (`AudioTrackFeatureUpdate`, `TrackProcessorUpdate`, `Restarted`, `Ended`) and the `enhancedNoiseCancellation` getter. Ignore old-track events and transient feature changes caused by an operation already in progress; reconcile against the current operation before reporting an error.
- Use the already-installed Base UI Dialog, Tabs, and Switch primitives; use Lucide for icons. No new UI or DOM-testing dependencies.
- The controller is local to one room connection lifecycle. Do not add a global MobX store, backend API, database table, or separate auth flow.

## Constraints and limits

Only the local outbound microphone is processed. Received participant audio and screen-share audio are unaffected. Preserve the existing microphone-off join behavior (`audio={false}`), device menus, speaker selection, pinning, chat subscription, screen sharing, timer, connection handling, and leave behavior.

Models are downloaded at runtime. Unsupported browsers, denied Cloud access, download failure, and SDK initialization/activation failure must not disconnect the meeting or silently claim success. Do not log room tokens, credentials, or raw SDK errors that may contain request details. Render the sanitized error copy above.

The public wrapper exposes `useBVC` and general filter activation; it does not expose a documented per-device BVC-active getter. Therefore configuration/unit tests alone cannot prove background voices are suppressed on a particular microphone. Verify the effect in a real two-client call. If the browser wrapper falls back to NC on a device, report that limitation rather than presenting NC as verified BVC. No universal removal guarantee or quantitative quality promise.

LiveKit Cloud feature availability/charges must be checked for the actual project before release. This planning session did not inspect the Cloud account or approve a paid upgrade. A feature-access failure uses the recoverable error state; do not substitute another engine or change the project's plan automatically.

## Acceptance

The approved settings UI is usable at 375px and desktop widths; its dialog/switch behavior matches the table. A real second participant hears reduced background conversation with BVC on, while the primary speaker remains intelligible. On/off, mute/unmute, device changes, reconnect, failure, and leave do not break ordinary audio or leave stale active indicators. Automated tests prove controller transitions and race handling; manual audio listening proves acoustic behavior.

## References

- [LiveKit frontend noise cancellation](https://docs.livekit.io/transport/media/noise-cancellation/#frontend): browser BVC, dynamic model downloads, compatibility checks, and track processor lifecycle.
- [Krisp BVC characteristics](https://developers-docs.krisp.ai/docs/krisp-rtc-bvc-nc): microphone/device limitations and background-speech cancellation purpose.
- [Published package metadata](https://registry.npmjs.org/@livekit%2fkrisp-noise-filter/0.4.6): exact version and peer dependencies. Its `dist/options.d.ts` declares `useBVC?: boolean`; `setEnabled` returns `Promise<boolean | undefined>`.

## Out of scope

Other settings tabs, device selectors inside the modal, saved preferences, strength sliders, voice enrollment, microphone test/recording UI, server audio processing, AI agents, and unrelated room redesigns.
