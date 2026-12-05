# Room Noise Suppression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Follow the repository's orchestration rules: the main agent delegates product code changes to a `worker`, grants exact file ownership, and does not choose the worker model. Workers do not commit; the orchestrator handles any requested commits.

**Goal:** Add the approved room settings modal with an off-by-default switch for Krisp background voice cancellation.

**Architecture:** A room-owned controller manages the local microphone's Krisp processor and exposes immutable snapshots through a small React hook. Settings UI uses existing Base UI primitives; it does not own audio resources. Use the LiveKit browser BVC integration with lazy loading and no backend changes.

**Tech Stack:** React 19, React Router 7, TypeScript, livekit-client 2.24.1, @livekit/components-react 2.9.25, @livekit/krisp-noise-filter 0.4.6, existing @base-ui/react and lucide-react, Vitest in Node.

**Spec:** [`../specs/2026-12-05-noise-suppression-design.md`](../specs/2026-12-05-noise-suppression-design.md)

**Visual reference:** [`../mockups/2026-12-05-audio-settings.html`](../mockups/2026-12-05-audio-settings.html). Open directly in a browser. Rebuild only the gear and dialog in React; the surrounding room is illustrative. Product dialog starts closed.

**Execution status (2026-12-06):** Frontend implementation completed and reviewed with GPT-6 Luna implementing fixes. Final checks: 103 tests across 8 files, typecheck, production build and `git diff --check` passed. Actual two-client listening, interactive browser checks and Cloud BVC entitlement remain unverified. Changes remain uncommitted on `feature/noise-suppression`; checkboxes below preserve the original acceptance checklist and are not a claim that manual checks ran.

## Global Constraints

- Default off for every fresh room entry, for guests and signed-in participants.
- Instantiate `KrispNoiseFilter({ useBVC: true })`.
- Add exactly `@livekit/krisp-noise-filter@0.4.6`; update `frontend/yarn.lock`, without upgrading existing LiveKit packages.
- Use the already-installed Base UI Dialog, Tabs, and Switch primitives; use Lucide for icons. No new UI or DOM-testing dependencies.
- Only the local outbound microphone is processed. Received participant audio and screen-share audio are unaffected.
- Keep the preference while the same room body remains mounted. Do not store it in browser storage, user profiles, or the database.
- Preserve the existing microphone-off join behavior (`audio={false}`), device menus, speaker selection, pinning, chat subscription, screen sharing, timer, connection handling, and leave behavior.
- No backend/API changes, account upgrade, new media service, debug logging, or secret/token logging.
- UI copy is Russian; source, comments, tests, and docs are English. Do not modify `AGENTS.md` or reopen existing room rules.

## Review Focus

1. Enabling before microphone publication must not request permission or unmute; verify waiting-to-on in Task 1 and the real control wiring in Task 2.
2. A filter may resolve `setEnabled` without becoming active, or disable later; verify false/undefined results and SDK feature-disable events in Task 1.
3. Device replacement, same-track restart, and reconnect can destroy/replace processing; verify both identities and late completions in Task 1, then real calls in Task 3.
4. Leaving during import/initialization must not attach a late processor or change a new room; verify disposal and StrictMode-style remount in Task 1.
5. A portal can lose room font/dark styling or keyboard focus; verify inherited styling, dismissal/focus return, and 375px layout in Tasks 2–3.

## File ownership and dependencies

| File | Responsibility |
| --- | --- |
| `frontend/package.json`, `frontend/yarn.lock` | One new pinned runtime dependency. |
| `frontend/src/pages/MeetingPage/model/noise-suppression-controller.ts` | Audio state, resource ownership, event reconciliation, race guards. |
| `frontend/src/pages/MeetingPage/model/noise-suppression-controller.test.ts` | Node-only tests with fake tracks/processors and deferred promises. |
| `frontend/src/pages/MeetingPage/ui/use-noise-suppression.ts` | Bridge the room's local microphone to the controller and React. |
| `frontend/src/pages/MeetingPage/ui/AudioSettingsDialog.tsx` | Controlled accessible settings modal; no LiveKit calls. |
| `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx` | Own dialog state and the audio hook in `RoomBody`. |
| `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx` | Gear button, open callback and accessible state. |
| `frontend/src/pages/MeetingPage/ui/meeting-room.css` | Scoped modal/switch/responsive presentation. |
| `docs/specs/05-meeting-room.md`, `docs/decisions.md` | Record the shipped feature after verification; orchestrator-owned. |

Execute Tasks 1 and 2 sequentially because Task 2 consumes Task 1's controller interface. Keep SDK details in the controller; do not extract a general audio-processing framework.

### Task 1: Implement the microphone suppression controller

**Files:** Create the controller and its test at the paths above; modify `frontend/package.json` and `frontend/yarn.lock`. No other files.

**Interfaces produced:**

```ts
export type NoiseSuppressionStatus =
  | 'off' | 'waiting' | 'loading' | 'on' | 'unsupported' | 'error';
export type NoiseSuppressionSnapshot = Readonly<{
  requested: boolean;
  status: NoiseSuppressionStatus;
  error: string | null;
}>;
export type KrispModule = Pick<
  typeof import('@livekit/krisp-noise-filter'),
  'KrispNoiseFilter' | 'isKrispNoiseFilterSupported'
>;
export function createNoiseSuppressionController(
  loadModule?: () => Promise<KrispModule>,
): {
  getSnapshot(): NoiseSuppressionSnapshot;
  subscribe(listener: () => void): () => void;
  setMicrophone(track: import('livekit-client').LocalAudioTrack | undefined,
                enabled: boolean): void;
  setEnabled(enabled: boolean): Promise<void>;
  dispose(): Promise<void>;
};
```

Snapshots are referentially stable until a state change. Subscription notification follows snapshot replacement. All public async actions settle without unhandled rejections; expose sanitized failures in the snapshot. `dispose()` is idempotent and terminal. The optional module loader is a test seam; the production default performs the dynamic import.

- [ ] **Step 1: Check package/Cloud prerequisites without changing product code.** Read the design's linked LiveKit docs and published types. Confirm `useBVC: true`, installed SDK peer compatibility, model-runtime access and the actual Cloud project's BVC availability when account access exists. Do not assume BVC is free or enable a paid tier. If account access is unavailable, record that as a release check rather than a code-design blocker.
- [ ] **Step 2: Add the pinned dependency.** Run `yarn --cwd frontend add --exact @livekit/krisp-noise-filter@0.4.6`; inspect the diff for only the new dependency and necessary lockfile entries. Do not install the direct proprietary Krisp SDK or add an agent plugin.
- [ ] **Step 3: Write failing behavioral tests in `noise-suppression-controller.test.ts`.** Use `vitest` mocks and deferred promises; fake only the public `LocalAudioTrack` surface used by the controller. No real devices, network or audio contexts. Assertions:
  - `starts off without loading Krisp`: initial snapshot equals `{ requested: false, status: 'off', error: null }`; setting an available mic while off never invokes the loader.
  - `waits without capturing audio`: `setEnabled(true)` with no enabled mic sets requested true/waiting and does not load or call any capture API. Supplying an enabled mic advances the same request to on.
  - `explicitly enables BVC`: factory receives `{ useBVC: true }`; attaching precedes activation; on is emitted only after actual activation confirmation.
  - `rejects unsupported and inactive filters`: support false produces unsupported with requested false; `setEnabled(true)` returning false, or undefined with `isEnabled() === false`, produces error, not on. Undefined with confirmed active state is accepted.
  - `recovers from loading and activation failure`: rejected import, initialization/attachment, and activation clear intent and clean owned resources; a later request can succeed. No mic stop/unmute calls and no foreign-processor disposal.
  - `preserves intent across mute and track restart`: muted/no track reports waiting; unmute rechecks current processing; a same-object restart does not blindly allocate a second processor. An SDK-destroyed processor is replaced with a fresh one.
  - `follows the newest track only`: replacement detaches listeners/resources from the old track; old events or deferred success cannot report on for the new track. A new track gets a fresh processor.
  - `disables without losing microphone audio`: off detaches only the owned processor, restores normal capture through the SDK, and leaves publication/mute state untouched. If cleanup rejects while processing remains active, keep requested true, report status error with the design's disable-error message, and permit retry; do not publish a false off success. A successful retry reaches off.
  - `handles asynchronous SDK disable`: a disable event for current processing updates the snapshot/error; an event from an old track or an intermediate self-initiated stop/restart does not override the current operation.
  - `disposes during pending work`: leave during import/attachment releases late resources, cannot emit on, unsubscribes events, and repeated dispose is harmless. A second fresh controller starts off (including StrictMode-style setup/cleanup/setup).

  Start with these executable assertions; extend the same suite with the deferred-track cases listed above:

  ```ts
  it('starts off without loading Krisp', () => {
    const loadModule = vi.fn<() => Promise<KrispModule>>();
    const controller = createNoiseSuppressionController(loadModule);
    expect(controller.getSnapshot()).toEqual({
      requested: false, status: 'off', error: null,
    });
    expect(loadModule).not.toHaveBeenCalled();
  });

  it('waits without capturing audio', async () => {
    const loadModule = vi.fn<() => Promise<KrispModule>>();
    const controller = createNoiseSuppressionController(loadModule);
    await controller.setEnabled(true);
    expect(controller.getSnapshot()).toEqual({
      requested: true, status: 'waiting', error: null,
    });
    expect(loadModule).not.toHaveBeenCalled();
    await controller.dispose();
  });
  ```

- [ ] **Step 4: Run the tests and confirm they fail for the missing controller.** `yarn --cwd frontend test src/pages/MeetingPage/model/noise-suppression-controller.test.ts`.
- [ ] **Step 5: Implement the contract.** Keep requested intent, current track/processor ownership and an operation generation separate. Serialize mutations and invalidate obsolete results. Check `isKrispNoiseFilterSupported()` before construction. Never use `finally` to set on. Reconcile `processor.isEnabled()` and the current track's public feature state/events; filter ownership matters more than processor name alone. Use the design's six states and sanitized errors. Observe `TrackEvent.Restarted`, `Ended`, `TrackProcessorUpdate`, and `AudioTrackFeatureUpdate` with cleanup. Do not import `@livekit/protocol` just to compare a feature enum: re-read `track.enhancedNoiseCancellation` on feature updates.
- [ ] **Step 6: Verify cleanup details against installed SDK source.** `LocalAudioTrack.setProcessor()` can fail before storing the processor; destroy unattached instances explicitly. An attached instance is destroyed by `stopProcessor()`/LiveKit track teardown. Do not reuse destroyed instances. Do not override browser echo cancellation or capture constraints manually; the integration manages suppression constraints and restoration.
- [ ] **Step 7: Verify.** Run the focused test command again (all cases pass), then `yarn --cwd frontend typecheck` (exit 0). Review diff for no backend changes and no eager module import.
- [ ] **Step 8: Report for review.** Worker reports changed files, commands/results and deviations; no commit. Optional orchestrator commit after review: `feat: add microphone background voice suppression`.

### Task 2: Connect the approved settings UI to the room

**Files:** Create `ui/use-noise-suppression.ts` and `ui/AudioSettingsDialog.tsx`; modify `ui/MeetingRoom.tsx`, `ui/ControlCapsule.tsx`, `ui/meeting-room.css`. No changes to the controller contract or dependencies without returning to the orchestrator.

**Interfaces consumed:** Task 1's `NoiseSuppressionSnapshot` and `createNoiseSuppressionController`.

**Interfaces produced:**

```ts
export function useNoiseSuppression(): {
  snapshot: NoiseSuppressionSnapshot;
  setEnabled(enabled: boolean): Promise<void>;
};
export type AudioSettingsDialogProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  snapshot: NoiseSuppressionSnapshot;
  onEnabledChange(enabled: boolean): void;
};
// Added ControlCapsule props:
// settingsOpen: boolean;
// onOpenSettings: () => void;
// settingsTriggerRef: React.RefObject<HTMLButtonElement | null>;
```

- [ ] **Step 1: Wire the room-owned hook.** Obtain `microphoneTrack?.track` and `isMicrophoneEnabled` from `useLocalParticipant`. Accept only `LocalAudioTrack` from the local microphone publication. Create/dispose a controller per mounted effect lifecycle, subscribe to stable snapshots and forward track/enable changes. Effect setup must allocate a fresh controller after cleanup so React StrictMode cannot reuse a disposed instance. Importing or rendering the hook on the server must not touch `window`, AudioContext or Krisp runtime code. Do not add capture calls or change room connection props.
- [ ] **Step 2: Add the gear and state.** `RoomBody` owns `settingsOpen=false`, the gear ref and `useNoiseSuppression()`. Add `Settings` from `lucide-react` between chat and the existing separator before leave; match existing 44px controls and `strokeWidth={1.5}`. Pass `aria-haspopup="dialog"`, `aria-expanded`, matching `aria-controls`, `aria-label="Настройки"` and the ref. Opening settings must not reset chat/pin state or remount `RoomAudioRenderer`.
- [ ] **Step 3: Build the controlled dialog.** Use `Dialog` from `@base-ui/react/dialog`, `Tabs` from `@base-ui/react/tabs`, and `Switch` from `@base-ui/react/switch`. One real Audio tab/panel, title, description, X and attribution as in the mockup/design. The checked state represents `snapshot.requested`; show `snapshot.error` for error state, otherwise the exact state text from the design, and disable interaction only while loading or unsupported. Use `role="status"`/polite announcement for transitions and accessible switch labeling/description. Wire the callback without a save step. Keep audio work outside the dialog even if its portal contents unmount.
- [ ] **Step 4: Match responsive/portal styling.** Width `min(568px, calc(100vw - 32px))`, 24px radius, modal `#171717`, white/13 border, backdrop dim/blur and bounded vertical scroll. Apply the room's font explicitly to the portaled popup and scope selectors with a dedicated modal class (the portal is outside `.meeting-room`). Layer popup above the room's `z-50` and existing device menu `z-70`. Use Base UI's initial focus and `finalFocus={triggerRef}`; preserve built-in modal containment and Escape/backdrop dismissal. Keep the gear available below 560px. At 375px the existing controls plus gear must fit; retain the existing mobile chevron/separator hiding.
- [ ] **Step 5: Check the real interactions.** In the running app verify closed-by-default, gear open, keyboard traversal, X/Escape/backdrop close, focus return, state retained across reopen, and all six state copies. Check microphone-off enable does not request permissions or change the mic icon; then unmute to activate. Test portals with device menu/chat open. Record observed results; do not claim controller mocks prove modal focus behavior.
- [ ] **Step 6: Verify.** Run `yarn --cwd frontend test`, `yarn --cwd frontend typecheck`, `yarn --cwd frontend build`; require exit 0. The current Vitest config is Node-only and includes `src/**/*.test.ts`; do not add ineffective `.test.tsx` files or new DOM test libraries. Inspect SSR/build output for browser-global failures.
- [ ] **Step 7: Report for review.** Worker reports files/checks and any visual or device limitations; no commit. Optional orchestrator commit after review: `feat: add room audio settings dialog`.

### Task 3: Verify real audio and finish the handoff

**Files:** Orchestrator may update only `docs/specs/05-meeting-room.md` and `docs/decisions.md` after the feature works. Route any product fixes back to the responsible worker with exact file ownership.

**Inputs:** Task 1 controller, Task 2 integration, the approved design/reference and a LiveKit Cloud test meeting. No interface changes produced.

- [ ] **Step 1: Run a two-client listening check.** Use headphones to prevent acoustic feedback. One sender speaks near the mic with a second person speaking farther away; a second client listens. Compare off/on using the same mic and volume. Confirm primary speech stays intelligible and background speech decreases; repeat with background speech during the primary speaker's silence. Test at least a built-in microphone and a headset when available. Document device/browser and what was heard; absence of access is an explicit unverified item, never a pass.
- [ ] **Step 2: Exercise microphone lifecycle.** Toggle off/on, mute/unmute, switch microphones while active and while muted, unplug the current mic, reconnect the network, close/reopen settings during loading, and leave while models are loading. Verify no late activation or leaked resources after leave and a new room starts off. Confirm SDK restart does not leave a checked/on label on an unprocessed new stream.
- [ ] **Step 3: Exercise fallback paths.** Block model downloads and simulate unsupported-browser/Cloud-access rejection. Verify a useful inline status, ordinary usable microphone audio, retry where appropriate, and no room disconnect. Test actual supported desktop Chrome/Edge plus available Firefox/Safari using runtime capability checks rather than browser-name assumptions. Do not equate browser support or general filter-active status with per-device BVC success.
- [ ] **Step 4: Review visual and room regressions.** At 375px and desktop widths compare gear/modal with the reference, keyboard focus, Russian text wrapping, portal font, and scrolling. Verify copy link, mic/camera/device menus, screen share with audio, chat retention, pin/unpin, active speaker and leave still work. The mockup's open initial modal and fake meeting UI must not appear in the product.
- [ ] **Step 5: Run final automated checks after the last fix.** `yarn --cwd frontend test`, `yarn --cwd frontend typecheck`, `yarn --cwd frontend build`, and `git diff --check`; require exit 0. Backend tests/e2e are unnecessary when the diff is frontend-only. Inspect final dependency and file diffs; preserve pre-existing unrelated files.
- [ ] **Step 6: Record the shipped decision and evidence.** Add a dated section to `docs/decisions.md` and update room spec with the switch/default/provider/local-mic scope and lifecycle behavior. State tested browser/device combinations and any unverified Cloud entitlement/audio checks. Do not change past room-selection/auth decisions or imply a paid upgrade was approved.
- [ ] **Step 7: Deliver.** Provide implementation summary, automated results, real-audio/UI evidence and remaining limitations. Optional orchestrator commit when requested: `docs: document room background voice suppression`.

## Handoff instructions for another model

Read `AGENTS.md`, the linked design, this plan, and the standalone mockup before implementation. The user approved the UI and provider; this session is delivering a plan, not authorizing changes to Cloud billing. Keep the controller contract between tasks stable. Follow the repository's worker ownership/no-commit rules. Do not replace BVC with ordinary NC, rewrite the room, or implement the prototype's surrounding UI. If the pinned package cannot provide the requested behavior on the target devices, report the concrete limitation before changing engines or scope.
