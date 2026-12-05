# 05. Meeting room

Status: done. One commit. Depends on [04](04-home-and-join.md).

Plan: [.cursor/plans/iteration-1-livekit.md](../../.cursor/plans/iteration-1-livekit.md).
Redesign plan: [.cursor/plans/2026-11-30-meeting-room-redesign.md](../../.cursor/plans/2026-11-30-meeting-room-redesign.md).

## Review

Stop when this spec is ready. Do not commit it, and do not start the next spec, until the user has reviewed it and explicitly approved moving on.

Dependencies: `livekit-client`, `@livekit/components-react`, `@paper-design/shaders-react`. Build the layout here. Do not use LiveKit's stock grid.

## Design

Speaker-selection rules (priority, 1.2s wait, side list, share handling) and failure behavior: [2026-11-14-meeting-room-design.md](2026-11-14-meeting-room-design.md).

**Appearance (2026-11-30 redesign).** The connected room matches the "Beamly — Call" reference; see [2026-11-14-meeting-room-design.md](2026-11-14-meeting-room-design.md) speaker rules and the redesign plan above. Summary:

- Room root `#0a0a0a` + top radial glow; Fredoka (with Inter fallback for Cyrillic) weight 500, `letter-spacing .01em`; Russian copy. Full viewport, `100dvh`, `overflow-hidden`, 16/20px padding, 16px gap; header hidden via `meetingStageStore`.
- One stage card `#101010`, `border-white/8`, 24px radius, center glow `rgba(255,255,255,.1)`, a **Paper `DotGrid`** masked white-dot grid, a small non-interactive `00:12`-style timer pill centered above the stage card (rendered in the left column before the stage; starts on first `onConnected`, `mm:ss`/`h:mm:ss`, `formatCallDuration`), borderless main participant filling the card. The local participant's own camera is mirrored via CSS (`scaleX(-1)`) in the stage and side cards; remote cameras and screen shares are never mirrored. Camera-off main shows only a 104px avatar + name chip; camera `object-cover`, screen share `object-contain`. Side camera cards are a separate participant column between stage and chat (see `SideParticipants`). (The 2026-11-14 liquid-metal background, liquid-glass tiles, bottom-overlay capsule, and `LiquidMetalBackground`/`LiquidMetalRenderer` are removed.)
- Control pill **below** the stage, centered: dark `rgba(20,20,20,.9)`, 28px radius, 44px buttons, 30×44 chevrons, separators; order unchanged; off mic/camera transparent (crossed-out icon only); chat/active share `white/14`; red leave `#d9363e`. Restyled `MediaDeviceMenu` popover. Below 560px hide chevrons/separators. Below 1280px chat is a drawer.
- Chat panel 344px dark card `bg-white/2.5`, `border-white/8`, 24px radius, 20px padding; closed by default; Russian «Чат»/«Пока нет сообщений»/«Сообщение»; see [06](06-chat.md). On `<xl`, fixed drawer `right-4 inset-y-4`, backdrop, Escape, mobile close. Chat stays mounted (`useChat` subscription active while closed).

### Components

`MeetingRoom`, `RoomStage`, `ParticipantTile`, `ControlCapsule`, `ChatPanel`, `SideParticipants`, `StageDotGrid`, `CallTimer`, `track-lookup`, `selectMainSpeaker`. New shared helpers `format-call-duration`, `use-webgl-supported`. Room CSS `meeting-room.css` restyles LiveKit device menus + drawer.

### DotGrid (Paper `@paper-design/shaders-react` `DotGrid`)

`colorBack="rgba(0,0,0,0)"`, `colorFill="rgba(255,255,255,0.3)"`, `size=1`, `gapX=30`, `gapY=30`, `strokeWidth=0`, `sizeRange=0`, `opacityRange=0`, `shape="circle"`; `100%/100%`; mask `radial-gradient(ellipse 55% 65% at 50% 50%, #000 0%, rgba(0,0,0,0) 100%)`. Static shader (no animation). No-WebGL CSS fallback (same 30px `1px` white/30 dots + mask); `aria-hidden`; `pointer-events-none`. No new dependency.

## Work

- One main tile and a **separate** participant column between the stage and chat. No layout switch. Pure function `selectMainSpeaker`, tested with Vitest. Priority is screen share, then voice, then an enabled camera, then earliest join, as in the design. Speaker rules are unchanged.
- **Control pill below the stage**: copy link (Sonner toast), microphone + chevron, camera + chevron, screen share, chat, leave. A chevron beside microphone and camera opens `MediaDeviceMenu`. Chat panel is [06](06-chat.md). Screen share, device selection, copy toast, and leave behavior unchanged.
- Call timer; stage DotGrid; camera-off composition; responsive rail/strip; chat drawer.

## Audio settings (2026-12-06)

A gear between chat and leave opens a closed-by-default modal with the `Аудио` tab. `Подавление фоновых голосов` uses `@livekit/krisp-noise-filter@0.4.6` with `useBVC: true` on the local outbound microphone only. The setting starts off on every room entry; no persisted preference. Enabling while muted waits for the microphone without capturing or unmuting it. Closing settings does not stop processing. Loading, unsupported browsers, and failures have explicit Russian status messages. The room-owned controller handles microphone replacement/restart and releases owned processing on disable/leave.

Design and acceptance checks: [noise suppression design](../superpowers/specs/2026-12-05-noise-suppression-design.md). Real two-client listening, device/browser compatibility, actual modal keyboard interactions and Cloud feature entitlement remain unverified in this implementation session. Automated controller tests do not establish acoustic effectiveness.

## Second audio switch (2026-12-06)

The Audio dialog now has `Krisp` followed by `DeepFilterNet`. Only one may be active; selecting another first cleans up the old processor. Both default off and preferences remain connection-local. DeepFilterNet runs locally using `@lofcz/deepfilternet-web@0.1.0`; its bundled WASM/model is downloaded from this app only on activation. No paid API/key. Preserve loading, unsupported/error handling, muted waiting and device lifecycle behavior. Actual HyperX/background-voice effectiveness still requires a real listening comparison; this is not a promise of target-speaker isolation. See [second-switch design](../superpowers/specs/2026-12-06-deepfilter-switch-design.md).

## Existing room acceptance

Two people on desktop see each other. The active speaker becomes the large tile without flicker. Screen share takes the center. Microphone and camera selection works. The redesigned room matches the reference on a single participant; side participants use a separate column. Chat closed by default.

## Redesign manual checks (2026-11-30)

1440×810 one camera-off participant matches the mockup; dots render (WebGL + CSS fallback); timer ticks as a non-clickable pill centered above the stage card; speaker switches without flicker; share takes stage; device menus; copy toast; chat closed default + inline at `xl+` / drawer below 1280px + Escape/backdrop/close; attachments; mic/camera off states (no hover-like fill); local camera mirrored for the local user only, remote cameras and shares not mirrored; `<560px` chevrons hidden; no console errors; no `LiquidMetal` references.
