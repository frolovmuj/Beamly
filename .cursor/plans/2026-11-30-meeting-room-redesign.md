# Meeting room redesign plan — "Beamly — Call" reference + Paper DotGrid

Status: IMPLEMENTED (2026-11-30).

Reference: `/Users/trembachev/Downloads/Beamly — Call-html.zip` →
`Artboard-scd3.dc.html` (exact values) and the attached render
(`Beamly — Call`, 1440×810). The reference is a fixed design canvas; the app
must stay responsive.

## User decisions (clarified 2026-11-30)

- **Chat is closed by default** (current behavior), not open as in the mockup.
  When opened, it matches the mockup. Below `xl` (1280px) it opens as a drawer
  with a backdrop and Escape close.
- **Room UI copy stays Russian** («Чат», «Пока нет сообщений», «Сообщение»,
  Russian aria-labels). Only the visual language follows the mockup.
- **Other participants sit in a separate column between the stage and the
  chat**, not inside the stage card. Desktop: vertical rail. Below `lg`
  (1024px): horizontal scroll strip under the stage.
- **Use `@paper-design/shaders-react` `DotGrid`** for the white dots on the
  stage card (user request). The package and Fredoka font are already installed;
  **no new dependencies**.
- Keep `selectMainSpeaker` behavior and its tests unchanged.
- Remove the liquid-metal background; the mockup replaces it with a flat dark
  room and a top glow.

## Reference values (exact extraction)

### Room root

```css
position: relative;
width: 100%;
height: 810px;              /* app: 100dvh, responsive */
box-sizing: border-box;
padding: 20px;              /* app: 16px mobile, 20px sm+ */
display: flex;
gap: 16px;
overflow: hidden;
background:
  radial-gradient(ellipse 60% 32% at 40% 0%,
    rgba(255,255,255,.07), rgba(255,255,255,0) 100%),
  #0a0a0a;
color: #ffffff;
font-family: 'Fredoka', system-ui, sans-serif;
font-weight: 500;
letter-spacing: .01em;
```

### Stage card

```css
position: relative;
flex: 1;
min-height: 0;
overflow: hidden;
border-radius: 24px;
background: #101010;
border: 1px solid rgba(255,255,255,.08);
```

Layers inside, in order:

1. **Center glow**
   `radial-gradient(ellipse 34% 44% at 50% 50%, rgba(255,255,255,.1), rgba(255,255,255,0) 100%)`.
2. **Dot grid** — replaced by the Paper `DotGrid` shader (see below), masked:
   `radial-gradient(ellipse 55% 65% at 50% 50%, #000 0%, rgba(0,0,0,0) 100%)`.
   Reference CSS fallback: `radial-gradient(circle, rgba(255,255,255,.3) 1px,
   rgba(255,255,255,0) 1.6px)`, `background-size: 30px 30px`,
   `background-position: center`.
3. **Timer**: absolute `left: 22px; top: 18px; font-size: 16px;
   letter-spacing: .01em; color: rgba(255,255,255,.62)`.
4. **Avatar placeholder** (camera off): absolute centered `104×104`,
   `border-radius: 50%`, `background: rgba(255,255,255,.05)`,
   `border: 1px solid rgba(255,255,255,.14)`,
   `color: rgba(255,255,255,.9)`; user SVG `40×40`, `stroke-width: 1.25`.
5. **Name chip**: absolute `left: 16px; bottom: 16px; height: 36px;
   padding: 0 14px 0 12px; gap: 8px; border-radius: 18px;
   background: rgba(10,10,10,.7); border: 1px solid rgba(255,255,255,.1);
   font-size: 16px; color: rgba(255,255,255,.92)`; mic-off SVG `14×14`,
   `stroke-width: 1.75`.
6. **Main video / screen share** fills the card; no inner tile border. Camera
   video `object-fit: cover`; screen share `object-fit: contain` on a dark
   letterbox.

### Control pill (below the stage, centered)

```css
display: flex; align-items: center; gap: 4px;
padding: 6px; border-radius: 28px;
background: rgba(20,20,20,.9);
border: 1px solid rgba(255,255,255,.1);
```

- Buttons `44×44`, transparent, `border-radius: 50%`,
  `color: rgba(255,255,255,.88)`, icon `20×20`, stroke `1.5`.
- Hover `rgba(255,255,255,.1)`; focus-visible `2px solid #e6e6e6`, offset `2px`.
- **Off state** for mic/camera: `background: rgba(255,255,255,.1)`.
  On state: transparent.
- **Chat open** / active screen share: `background: rgba(255,255,255,.14)`,
  color `#ffffff`.
- Chevron button: `30×44`, `border-radius: 15px`,
  `color: rgba(255,255,255,.6)`, icon `14×14`, stroke `1.75`.
- Separator: `1×20`, margin `0 6px`, `rgba(255,255,255,.12)`.
- Leave: `64×44`, `border-radius: 22px`, `background: #d9363e`, color white,
  icon `20×20`; hover `#e5484d`.
- At `max-width: 560px` hide chevrons and separators. If the bar still
  overflows, allow horizontal scroll; never wrap.

### Chat card

```css
width: 344px; flex: none; box-sizing: border-box;
display: flex; flex-direction: column; padding: 20px;
border-radius: 24px;
background: rgba(255,255,255,.025);
border: 1px solid rgba(255,255,255,.08);
```

- Title: `18px`, weight 500, white.
- Empty state: `14px`, `rgba(255,255,255,.6)`, margin-top 14px.
- Composer: `margin-top: auto; display: flex; align-items: center; gap: 8px`.
- Attach `44×44`, transparent, `rgba(255,255,255,.7)`, icon 20.
- Input: `height: 44px`, `border-radius: 22px`,
  `background: rgba(255,255,255,.05)`,
  `border: 1px solid rgba(255,255,255,.1)`, padding `0 16px`, font 14,
  placeholder `rgba(255,255,255,.55)`.
- Send `44×44`, `border-radius: 50%`,
  `background: rgba(255,255,255,.08)`, `rgba(255,255,255,.6)`, icon 18.
- Reference hides chat below 820px. **We deviate per user decision:** drawer
  below 1280px.

### Fonts and icons

- Room root: `'Fredoka Variable', 'Inter Variable', system-ui, sans-serif`,
  weight 500, `letter-spacing: .01em`. Fredoka has no Cyrillic, so Russian
  labels fall back to Inter; Latin names/timer stay Fredoka. This is the same
  trade-off already accepted for the home CTA.
- Icons: Lucide. Controls stroke `1.5`; avatar `1.25`; mic-off chip and
  chevrons `1.75`. Leave icon is `Phone` rotated `135deg` (mockup), not
  `PhoneOff`.

## Target layout

At ≥1280px (chat open):

```
┌───────────────────────────────────────────────┐  ┌────────────┐  ┌──────────────┐
│ Stage card (dots, timer, main participant)    │  │ Side rail  │  │ Chat 344px   │
│                                               │  │ 208–224px  │  │ full height  │
└───────────────────────────────────────────────┘  │ (only if   │  │              │
              [ control pill ]                     │  others)   │  │              │
                                                   └────────────┘  └──────────────┘
```

- Room content: `flex gap-4 p-4 sm:p-5`, `min-h-0`, full height.
- Left column: `flex min-w-0 flex-1 flex-col gap-4` → stage `flex-1 min-h-0`,
  control pill `flex-none`.
- Side rail: `hidden lg:flex w-52 xl:w-56 shrink-0 flex-col gap-3
  overflow-y-auto`, full height of the content row. Top-aligned cards.
- Chat: inline third child at `xl+`, full height, 344px. Hidden when closed.
- Below `lg`: side rail becomes a horizontal scroll strip
  (`lg:hidden`, tiles ~144px wide) between the stage and the controls inside
  the left column.
- Below `xl`: chat becomes a fixed drawer `right-4 inset-y-4 z-40`,
  width `min(344px, calc(100vw - 32px))`, with `bg-black/50` backdrop,
  Escape and backdrop click close, and an `xl:hidden` close button.
- Below `560px`: hide chevrons/separators; keep 44px targets.
- `100dvh`, not a fixed 810px. Stage card radius 24 (20 on very small screens).

## Current app state and changes

| Current | New |
| --- | --- |
| `LiquidMetalBackground` + `LiquidMetalRenderer` behind the room | Deleted. Flat `#0a0a0a` + top radial glow on the room root. |
| Stage area with padded main tile + side column inside | One stage card; side participants moved to a separate rail/strip. |
| `ControlCapsule` absolutely overlaid at bottom, glass pill | Normal flex child below the stage, dark pill per mockup. |
| `ChatPanel` glass panel with `pt-4 pr-4 pb-28`, closed by default | 344px dark card, closed by default, drawer below `xl`. |
| `ParticipantTile` glass frame with white/35 border | Main: borderless fill of the stage card; side: small dark card (white/8 border, 16px radius). Camera-off main shows only avatar + chip over dots. |
| No timer | `00:12` style call timer, starts on first LiveKit `onConnected`. |
| No DotGrid | `DotGrid` shader on the stage card with CSS fallback. |

Unchanged: `MeetingPage` gate/token flow, `selectMainSpeaker` rules/tests,
`useChat` lifecycle (component stays mounted while hidden), LiveKit connect/
disconnect behavior, copy-link toast, device selection behavior, leave flow,
header hiding via `meetingStageStore`, security rules.

## DotGrid mapping (`@paper-design/shaders-react`)

`DotGrid` is already exported by the installed `0.0.82` package. It is a
**static** shader (no animation), so there is no reduced-motion branch.

Initial props:

```tsx
<DotGrid
  width="100%"
  height="100%"
  colorBack="rgba(0,0,0,0)"          // transparent canvas over #101010
  colorFill="rgba(255,255,255,0.3)"  // reference dot opacity
  size={1}                           // radius in px; reference 1px
  gapX={30}                          // reference 30px grid
  gapY={30}
  strokeWidth={0}
  sizeRange={0}
  opacityRange={0}
  shape="circle"
/>
```

- Wrap in `absolute inset-0 pointer-events-none` with
  `mask-image` / `-webkit-mask-image`:
  `radial-gradient(ellipse 55% 65% at 50% 50%, #000 0%, rgba(0,0,0,0) 100%)`.
- `aria-hidden`.
- Tune `size`/`gapX`/`gapY` in the browser at 1x and 2x DPR if the dots look
  too heavy/light. The reference values above are the starting point.
- **No-WebGL fallback**: render the exact CSS dot layer from the reference
  (30px grid, 1px white/30 dots, same mask) instead of the shader. Use the
  existing WebGL detection; extract it from `GodRaysBackground` into
  `frontend/src/shared/lib/use-webgl-supported.ts` and reuse it in both.
- The shader canvas is transparent; do not stack the CSS fallback behind the
  shader or the dots will double.

## Behavior details

### Timer

- New pure helper `formatCallDuration(ms)` in
  `frontend/src/shared/lib/format-call-duration.ts`:
  - `< 1h` → `mm:ss` (e.g. `00:12`, `59:59`).
  - `≥ 1h` → `h:mm:ss` (e.g. `1:00:00`).
  - Negative/NaN → `00:00`.
- `CallTimer` component receives `startedAt: number | null`; ticks every 1s
  using `Date.now() - startedAt` (not an incrementing counter, so throttled
  tabs stay accurate).
- `MeetingRoom` sets `startedAt` on the first `LiveKitRoom onConnected`:
  `setStartedAt((current) => current ?? Date.now())`. Reconnects do not reset
  it. Render `<time aria-live="off">`.
- Unit tests for the formatter: 0, 12s, 59.999s, 1m, 59m59s, 1h, 1h1m1s,
  negative.

### Chat

- Keep `ChatPanel` mounted at all times; `useChat` must stay subscribed while
  the panel is closed (existing behavior, spec 06).
- `chatOpen` stays in `RoomBody`, default `false`.
- Desktop inline at `xl+`; drawer below `xl`; backdrop/Escape/close button.
- Preserve the existing send/attachment/validation/scroll behavior; only
  restyle and reposition.
- Do not translate copy.

### Controls

- Keep the exact order and behavior: copy link, mic + chevron, camera +
  chevron, screen share, chat, leave.
- Off mic/camera get the filled `white/10` state; on state transparent.
- Chat open and active screen share get `white/14` + white icon.
- Keep `MediaDeviceMenu`; restyle `.lk-device-menu` to the dark popover
  (`rgba(20,20,20,.95)`, white/10 border, 16px radius, 44px items,
  hover white/10, active white/14).
- Keep the Sonner copy toast strings.

### Main stage / participants

- `RoomStage` renders the stage card chrome (glow, dots, timer) and the main
  participant content from `selection.main`.
- Camera off main: no full-card frosted layer; only the 104px avatar circle
  and the name chip, so the dot grid stays visible.
- Camera on main: video fills the card; timer/name chip remain overlaid.
  Add a subtle text shadow to the timer for contrast on bright video.
- Screen share: contained video on a dark letterbox; name chip remains.
- Side participants: use the existing `selection.side` list and
  `findCamera` lookup; do not change `selectMainSpeaker`.
- Side card: `aspect-video`, 16px radius, `#101010`, white/8 border,
  video cover; camera-off shows a 40px avatar; small name chip at bottom-left
  (28px height, 13px text, mic-off icon 12).
- Single participant + no side rail = exact mockup composition.

## Slices

### Slice 1 — Room shell, stage, DotGrid, timer, main participant, side rail

Files:

- `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx` — remove
  `LiquidMetalBackground`; add room background/top glow; new flex layout;
  `startedAt`; chat state; pass props.
- `frontend/src/pages/MeetingPage/ui/RoomStage.tsx` — stage card, glow,
  DotGrid, timer, main content; side list removed to `SideParticipants`.
- `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx` — `stage` vs `card`
  variants; new avatar/name chip; no heavy glass on camera-off stage.
- `frontend/src/pages/MeetingPage/ui/StageDotGrid.tsx` — new shader +
  CSS fallback + mask.
- `frontend/src/pages/MeetingPage/ui/CallTimer.tsx` — new.
- `frontend/src/pages/MeetingPage/ui/SideParticipants.tsx` — new rail/strip.
- `frontend/src/pages/MeetingPage/ui/track-lookup.ts` — new small helpers
  (`findCamera`, `findShare`) shared by stage/side.
- `frontend/src/shared/lib/format-call-duration.ts` + `.test.ts` — new.
- `frontend/src/shared/lib/use-webgl-supported.ts` — new; extracted from
  `GodRaysBackground`.
- `frontend/src/shared/ui/GodRaysBackground.tsx` — import the extracted hook.
- `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx` — only reposition
  from absolute overlay to normal flex child in this slice; full restyle in
  Slice 2.
- `frontend/src/pages/MeetingPage/ui/ChatPanel.tsx` — only container slot
  (inline third child, hidden by default); full restyle/drawer in Slice 3.
- Delete `frontend/src/pages/MeetingPage/ui/LiquidMetalBackground.tsx` and
  `frontend/src/shared/lib/LiquidMetalRenderer.ts`.

Checks: typecheck, frontend tests (new formatter tests), build; manual at
1440×810: dots render, timer ticks, camera-off composition matches, no liquid
metal, one participant has no side column.

### Slice 2 — Control bar and device menus

Files:

- `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx` — full mockup
  restyle, off/on states, icons, chevrons, separators, leave, focus rings.
- `frontend/src/pages/MeetingPage/ui/meeting-room.css` — `.lk-button-menu`
  30×44, dark `.lk-device-menu`, items/hover/active.
- `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx` — only if wrapper
  spacing needs adjustment.

Checks: typecheck, lint, tests, build; manual mic/camera toggles, device
menus, share, chat toggle, copy toast, leave, focus-visible, <560px
chevrons/separators hidden.

### Slice 3 — Chat panel and drawer

Files:

- `frontend/src/pages/MeetingPage/ui/ChatPanel.tsx` — mockup styling, Russian
  copy, desktop inline 344px, drawer below `xl`, backdrop/Escape/close,
  message bubbles and composer restyle; keep `useChat` mounted.
- `frontend/src/pages/MeetingPage/ui/ChatAttachment.tsx` — only color/spacing
  adjustments if needed.
- `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx` — pass `onClose`.
- `frontend/src/pages/MeetingPage/ui/meeting-room.css` — drawer/backdrop
  helpers if Tailwind arbitrary classes get unwieldy.

Checks: typecheck, lint, tests, build; manual open/close, messages,
attachments, close/reopen retains history, mobile drawer, Escape/backdrop.

### Slice 4 — Docs, cleanup, final verification

Files:

- `docs/specs/05-meeting-room.md` — redesign section, new components,
  updated design link, manual checks; keep speaker rules.
- `docs/specs/2026-11-14-meeting-room-design.md` — top note that background,
  tile chrome, capsule placement and chat styling are superseded by this
  redesign; speaker-selection rules remain.
- `docs/decisions.md` — new 2026-11-30 entry (see below); mark the liquid-metal
  background / bottom-overlay capsule parts of the 2026-11-14 decision
  superseded.
- `grep` for `LiquidMetal`, old glass classes, dangling imports.

Checks: full repository verification (below), `git diff --check`, manual
two-browser check.

## docs/decisions.md entry (draft, English)

**Decision.** The connected room is rebuilt to the "Beamly — Call" reference:
`#0a0a0a` room with a top radial glow; one stage card (`#101010`, white/8
border, 24px radius) with a masked Paper `DotGrid` (transparent back,
white/30 dots, 30px gap, static, CSS fallback without WebGL), a center glow,
a call timer and the main participant; a separate participant rail between
the stage and the chat (horizontal strip below 1024px); a centered dark
control pill below the stage; a 344px dark chat card. Room copy stays Russian;
Fredoka with Inter fallback. Chat starts closed; below 1280px it is a drawer
with backdrop/Escape close. The timer starts on the first successful LiveKit
connection and shows `mm:ss` / `h:mm:ss`. Control order and
`selectMainSpeaker` are unchanged. Removed: `LiquidMetalBackground`,
`LiquidMetalRenderer`, liquid-glass tile/capsule styling, bottom-overlay
capsule. **Supersedes** the background, tile chrome, capsule placement and
chat styling parts of the 2026-11-14 meeting-room decision; the speaker
selection rules there still apply.

**Why.** User-requested redesign matching a concrete mockup; the requested
Paper shader gives the exact dot texture; the layout keeps the existing
multi-participant rules.

**Alternatives.** Keep the liquid-metal background (rejected: not in the
reference); CSS-only dots (rejected: user explicitly requested the Paper
shader); chat open by default (rejected by user); side participants inside
the stage card (rejected by user); translate the room to English (rejected by
user).

## Verification

Automated:

```bash
yarn --cwd backend exec tsc --noEmit --incremental false
yarn --cwd frontend typecheck
yarn --cwd backend lint
yarn --cwd backend test
yarn --cwd frontend test
yarn --cwd backend build && yarn --cwd frontend build
git diff --check
```

Manual (two browsers):

- One participant, camera off, mic off: stage matches the mockup (dots, timer,
  avatar, name chip, control states).
- Camera on: video fills the stage; timer/name readable; side rail/strip
  appears only with other participants.
- Speaker changes still move the main tile without flicker; screen share
  takes the stage; share ends returns to the camera/speaker.
- Chat closed by default; opens inline at ≥1280 and as a drawer below 1280;
  Escape/backdrop/close work; messages and attachments still work; close/reopen
  keeps history.
- Device menus open dark and select devices; copy toast; leave returns home.
- WebGL disabled: CSS dots look the same. 1x/2x DPR: dot size/gap acceptable.
- 1440×810, 1280, 1024, 820, 560 and 360 widths; no overflow, 44px targets,
  focus-visible outlines, no console errors.
- No `LiquidMetal` references remain.

## Risks / notes

- The initial screen differs from the mockup because chat is closed (user
  decision). The chat panel matches when opened.
- Fredoka lacks Cyrillic; Russian chat labels render in Inter. Accepted
  trade-off; check visually.
- The side rail is not in the mockup; its width/styling is a product
  extension of the existing rules. Tune after the first browser review.
- DotGrid is static; no reduced-motion branch. The CSS fallback must match the
  shader closely.
- Timer is new; starts at connection, not page load.
- Chat drawer below 1280 is a deliberate deviation from the reference's
  hidden chat, needed for usability.
- No backend, API, token, or security changes. No new dependencies.
