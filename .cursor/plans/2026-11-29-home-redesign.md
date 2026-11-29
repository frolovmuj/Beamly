# Home page redesign plan — "Beamly" reference

Status: IMPLEMENTED (all slices). Not committed. Verified typecheck/lint/test/build.

## User decisions (from clarifying questions)

- Full visual redesign of home; **reference is exact target**: keep design as sent.
- Use **`@paper-design/shaders-react` `GodRays`** purple background (user request);
  reference's static CSS rays are a visual guide for palette, not a replacement
  for the shader.
- Replace current burgundy aurora; **remove `JoinByLink`**, **remove aurora**,
  **remove `AuroraBlock`**, **hide header on home** ("все убрать"; home ==
  reference only: `Beamly` + CTA). "пока" → can be re-added later.
- **Update `docs/specs/04-home-and-join.md`** (remove home JoinByLink block
  requirement) **and `docs/decisions.md`** (supersede "home aurora stays
  burgundy"; note home simplification).
- **Naming/language:** app name **Beamly**; `<title>Beamly</title>`; h1
  **Beamly** (Unbounded 400); CTA **«Создать встречу»** (Russian) instead of
  reference "Create meeting"; **rest of app NOT translated**; app stays Russian
  elsewhere; only home changed. App title/name in English.
- **Keep `CreateMeetingButton` behavior** (functional, not visual): created only
  for signed-in users; guest → `/login` and back; 401 → `/login`; 429 message;
  `/m/:id`. NOT removed. NOT renamed logic.
- **God Rays animation:** `speed=0.75` + `prefers-reduced-motion` → `speed=0`.
- **Palette:** extracted from reference; tune `bloom/intensity/density/spotty/
  midSize/midIntensity/offsetY` manually in browser.
- Join-by-link capability in app (`/m/:id`, `meetingIdFromLink`) remains in code
  and reachable directly; only the home UI block is removed. Update spec wording
  accordingly, not backend.

## Reference analysis (`/Users/trembachev/Downloads/Beamly — Landing Screen.html`)

Saved bundled page "Beamly — Home"; inner template plain HTML/CSS (no JS logic;
empty `Component.renderVals()`); canvas **1440×810** (`hz:canvas-width=1440`,
`hz:canvas-height=810`, `data-canvas-width="1440"`, `data-canvas-height="810"`,
role `page`, label `Beamly — Home`); `<html lang="en">`; `<title>Beamly</title>`;
`body{margin:0;background:#07080f}`; fonts Fredoka/Unbounded (SIL OFL; bundled +
Google Fonts). Real app must be responsive (reference fixed canvas is a
snapshot): `width/height:100%`, `min-h-svh`.

### Exact extracted styles

Root: `position:relative; width:100%; height:810px; overflow:hidden;
background:#07080f; color:#ffffff; font-family:'Fredoka',system-ui,sans-serif`.

Rays layer: `position:absolute; inset:-4%; isolation:isolate; filter:blur(3px);
aria-hidden="true";`
`mask-image: radial-gradient(125% 108% at 50% 4%, #000 20%, rgba(0,0,0,.72) 55%, transparent 94%);`
`-webkit-mask-image: <same>`. Children `position:absolute; inset:0;
mix-blend-mode:screen`:

1. `repeating-conic-gradient(from 90deg at 50% 0%, rgba(59,47,214,0) 0deg, rgba(59,47,214,.95) 1.8deg, rgba(59,47,214,0) 4.2deg, rgba(59,47,214,0) 6.1deg)`
2. `repeating-conic-gradient(from 90deg at 50% 0%, rgba(139,92,246,0) 0deg, rgba(139,92,246,.75) 1.2deg, rgba(139,92,246,0) 2.8deg, rgba(139,92,246,0) 8.7deg)`
3. `repeating-conic-gradient(from 90deg at 50% 0%, rgba(56,152,255,0) 0deg, rgba(56,152,255,.7) 1.4deg, rgba(56,152,255,0) 3.2deg, rgba(56,152,255,0) 13.3deg)`
4. `repeating-conic-gradient(from 90deg at 50% 0%, rgba(196,181,253,0) 0deg, rgba(196,181,253,.6) .7deg, rgba(196,181,253,0) 1.9deg, rgba(196,181,253,0) 17.9deg)`
5. `repeating-conic-gradient(from 90deg at 50% 0%, rgba(34,110,220,0) 0deg, rgba(34,110,220,.55) 3deg, rgba(34,110,220,0) 7deg, rgba(34,110,220,0) 23.7deg)`
6. `radial-gradient(55% 38% at 50% 4%, rgba(167,139,250,.6), rgba(167,139,250,0) 72%)`

Overlay layer: `position:absolute; inset:0; aria-hidden="true";
radial-gradient(ellipse 36% 28% at 50% 49%, rgba(6,7,14,.66), rgba(6,7,14,0) 100%),
linear-gradient(to bottom, rgba(7,8,15,0) 52%, rgba(7,8,15,.88) 100%),
radial-gradient(ellipse 100% 100% at 50% 30%, rgba(7,8,15,0) 55%, rgba(7,8,15,.7) 100%)`.

Content: `position:absolute; inset:0; display:flex; flex-direction:column;
align-items:center; justify-content:center; gap:36px`.
- h1 `font-family:'Unbounded','Fredoka',system-ui,sans-serif; font-weight:400;
  font-size:76px; line-height:1.1; letter-spacing:-.04em; color:#ffffff;
  margin:0`, text Beamly.
- `button.cta` `height:48px; padding:0 30px; background:rgba(9,10,22,.6);
  border:1px solid rgba(255,255,255,.3); border-radius:14px; color:#ffffff;
  font-size:16px; font-weight:500; letter-spacing:.01em; cursor:pointer;
  font-family:inherit`.
- `.cta:hover{ border-color:rgba(255,255,255,.75); background:rgba(18,19,38,.62) }`
- `.cta:focus-visible{ outline:2px solid #a5b4fc; outline-offset:3px }`
- `button{font-family:inherit}`.

Colors: bg `#07080f`; text `#ffffff`; rays `#3b2fd6`,`#8b5cf6`,`#3898ff`,
`#c4b5fd`,`#226edc`; glow `#a78bfa`; overlays `rgba(6,7,14,.66)`,
`rgba(7,8,15,.88)`,`rgba(7,8,15,.7)`; CTA `rgba(9,10,22,.6)`,`rgba(18,19,38,.62)`;
border `rgba(255,255,255,.3)`/`.75`; focus `#a5b4fc`.
(CTA label in our app: «Создать встречу», not reference "Create meeting".)

Fonts: **Unbounded** 400 (+cyrillic) heading; **Fredoka** 400/500 body
(**no Cyrillic**; home text English name + Russian CTA → CTA may fall back to
system-ui for Cyrillic unless Unbounded used for CTA too — confirm visually;
could set CTA font-family Unbounded to keep Cyrillic crisp; reference uses
inherit Fredoka). App currently `@fontsource-variable/inter` + geist-mono; keep
for rest of app; home uses Unbounded/Fredoka.

## Current app state (from code)

- `HomePage` = `<main>` + `<AuroraBlock action={<CreateMeetingButton/>}/>` +
  `<JoinByLink/>`; global `<Header/>` in `app/root.tsx`.
- `AuroraBlock` (`frontend/src/widgets/AuroraBlock/...`): burgundy gradient
  `#050303→#780f20→#050303` + `AuroraBackground` + `NoiseOverlay` + hero texts.
- `AuroraBackground` + `AuroraRenderer` custom WebGL; used ONLY by `AuroraBlock`.
- `NoiseOverlay` usage check before delete.
- `CreateMeetingButton`: logic as described; visual currently shared `Button`.
- `JoinByLink` + `meetingLink` parse: **block removed from home; keep
  `meetingIdFromLink` lib + `/m/:id` route + backend**.
- `Header`: auth UI; rendered in root for all routes; hides on meeting stage;
  no app name/logo; Russian labels. Hide on home route.
- `app/root.tsx`: no `<title>`; `<html lang="en">`; `className="dark"`.
- app name: no current name → introduce **Beamly**.
- Spec 04 + decisions 2026-11-14 conflict as noted; will update docs.
- Iteration-1 scope unchanged: no P2P, no persisted chat, no AI participant,
  no waiting room, etc. Backend unchanged.

## Constraints (AGENTS.md)

- Plan → approval → implement; small slices; review each; don't commit.
- No new deps without justification. Adds `@paper-design/shaders-react` (user);
  Fredoka + Unbounded fonts (reference; replaces nothing for home; keep Inter/
  Geist Mono elsewhere). Exact package names verified at install.
- Record decisions in `docs/decisions.md`. Reply RU; code/docs EN.
- Verify: typecheck + lint + tests + build; report unverified manual items.
- Stay in scope; no unrelated refactors. **But removing JoinByLink/Header from
  home is now explicitly requested** + spec/docs update.

## GodRays mapping (`@paper-design/shaders-react`)

`yarn --cwd frontend add @paper-design/shaders-react`;
`import { GodRays } from '@paper-design/shaders-react';`

Docs: `colors`≤5; `colorBack`; `colorBloom`; `bloom`0–1; `intensity`0–1;
`density`0–1; `spotty`0–1; `midSize`0–1; `midIntensity`0–1; `speed`(0 stop);
`frame`; `scale`; `rotation`; `offsetX/Y`; `width/height`; `fit`; `originX/Y`;
`minPixelRatio`; `maxPixelCount`.

```tsx
<GodRays
  width="100%" height="100%" fit="cover"
  colorBack="#07080f"
  colors={["#3b2fd6", "#8b5cf6", "#3898ff", "#c4b5fd", "#226edc"]}
  colorBloom="#a78bfa"
  bloom={0.4} intensity={0.8} density={0.3} spotty={0.3}
  midSize={0.2} midIntensity={0.4}
  speed={reducedMotion ? 0 : 0.75}
  offsetY={-0.55}
/>
```
- Keep reference overlays on top (vignette/bottom darkening); final tuned set
  confirmed in browser; `aria-hidden`; `pointer-events-none`; absolute inset-0.
- `prefers-reduced-motion` → `speed=0` (+`motion-reduce`).
- No-WebGL fallback: render fallback + CSS `#07080f` + purple radial glow;
  verify runtime (no explicit error callback in docs); never break render.

## Slices

**Slice 1 — Dependencies.** add `@paper-design/shaders-react`; add Fredoka +
Unbounded; `@import` in `frontend/app/app.css`. Nothing else.
Checks: typecheck; build; fonts render.

**Slice 2 — GodRays background.** new
`frontend/src/shared/ui/GodRaysBackground.tsx`. Reference overlays. Reduced-
motion + no-WebGL fallback. Checks: typecheck + lint + tests; manual.

**Slice 3 — Home = reference.**
`frontend/src/pages/HomePage/ui/HomePage.tsx` rebuild:
`<main>` full-bleed `min-h-svh bg-[#07080f] text-white font-[Fredoka...]`;
`<GodRaysBackground/>` + overlays; content `inset-0 flex flex-col items-center
justify-center gap-[36px]`; h1 `Beamly` Unbounded 400 responsive
(`text-[76px]`→clamp) `leading-1.1 tracking-[-.04em]`; CTA `.cta` styling on
existing `<CreateMeetingButton/>` with label «Создать встречу»; keep logic.
`<title>Beamly</title>` in `app/root.tsx`; app name Beamly. No `JoinByLink`.
Checks: typecheck + lint + tests; manual contrast/focus/hover/responsive.

**Slice 4 — Header on home.** hide `<Header/>` on `/` (render nothing) —
reference has no header; other routes unchanged. Confirm no global removal.
NOTE: removes logout/«Войти» affordance from home (user explicitly requested
"все убрать"); guests still reach `/login` via CTA. Flag once.

**Slice 5 — Remove old code.** delete `AuroraBlock`,
`frontend/src/shared/ui/AuroraBackground.tsx`,
`frontend/src/shared/lib/AuroraRenderer.ts`, `NoiseOverlay` (if unused),
`JoinByLink.tsx` (+ its `Card` usage cleanup if now unused; keep `Card` shared),
remove `animate-aurora-blob`, burgundy gradient; `grep` no dangling imports.
(Keep `meeting-link.ts` + `meetingIdFromLink`.)

**Slice 6 — Docs.** `docs/specs/04-home-and-join.md`: home section → reference
design; **remove requirement that home has a paste-link block**; note JoinByLink
removed from UI but `/m/:id` + paste still works manually / `meetingIdFromLink`
kept; note header hidden on home; `Create meeting` label → «Создать встречу»;
app name Beamly. `docs/decisions.md` new entry 2026-11-29 (see below); mark
2026-11-14 "The home aurora stays burgundy" superseded.

## docs/decisions.md entry (English)

**Decision.** Home page = reference "Beamly" landing: centered `Beamly` + one
CTA «Создать встречу» (signed-in only; guest → `/login`); app name **Beamly**;
background **GodRays purple** via `@paper-design/shaders-react`
(`colorBack=#07080f`, rays `#3b2fd6/#8b5cf6/#3898ff/#c4b5fd/#226edc`,
`colorBloom=#a78bfa`, reference overlays; `speed=0.75`, reduced-motion→0;
no-WebGL fallback); fonts **Unbounded + Fredoka**; home **JoinByLink removed**;
**header hidden on home**; `/m/:id` join-by-link retained in app; meeting room
`LiquidMetalBackground` unaffected. **Supersedes** 2026-11-14 "The home aurora
stays burgundy". Custom `AuroraRenderer` + `AuroraBlock` + `NoiseOverlay`
removed. **Why:** user-requested redesign + shader library; match reference;
smaller code. **Alternatives:** static CSS conic gradients (reference); keep
custom renderer; keep JoinByLink/header (overridden by user); Google Fonts vs
fontsource; animated vs static (chose animated + reduced-motion).

And update spec 04 accordingly.

## Files (anticipated)

- `frontend/package.json` (+ lock) add `@paper-design/shaders-react`, fonts.
- `frontend/app/app.css` font imports; remove aurora CSS; home tokens; `.cta`.
- `frontend/app/root.tsx` `<title>Beamly</title>`; hide header on `/`.
- `frontend/src/pages/HomePage/ui/HomePage.tsx` rebuild.
- `frontend/src/pages/HomePage/ui/CreateMeetingButton.tsx` CTA label + `.cta`
  styling; logic unchanged.
- NEW `frontend/src/shared/ui/GodRaysBackground.tsx`.
- `frontend/src/widgets/Header/ui/Header.tsx` hide on home route.
- DELETE `frontend/src/widgets/AuroraBlock/**`,
  `frontend/src/shared/ui/AuroraBackground.tsx`,
  `frontend/src/shared/lib/AuroraRenderer.ts`,
  `frontend/src/pages/HomePage/ui/JoinByLink.tsx`,
  `frontend/src/shared/ui/NoiseOverlay.tsx` (if unused).
- `docs/specs/04-home-and-join.md`, `docs/decisions.md`.

## Verification (per AGENTS.md)

```
yarn --cwd backend exec tsc --noEmit --incremental false
yarn --cwd frontend typecheck
yarn --cwd backend lint
yarn --cwd backend test
yarn --cwd frontend test
yarn --cwd backend build && yarn --cwd frontend build
```
Keep `meeting-link` tests. Manual only: shader render/match, tuning, reduced-
motion, no-WebGL, hover/focus, contrast, responsive/mobile, fonts incl.
Cyrillic CTA, no console errors, header hidden on home only.

## Notes / concerns (stated once)

- **Logout / «Войти» on home removed** (user asked to remove header + everything;
  reference has neither). Signed-in users can still create; reach `/login`
  manually. Other routes keep header. Confirm if global removal intended.
- **JoinByLink removed from home** per user; contradicts spec 04 → updating
  spec 04. Backend join + `/m/:id` unaffected.
- **`CreateMeetingButton` logic kept** despite visual simplification (AGENTS
  hard requirement); label changed to «Создать встречу».
- **Fredoka lacks Cyrillic**; Russian CTA may need Unbounded/system fallback;
  verify visually.
- **Header scope:** removing on home route vs removing `<Header/>` globally in
  `app/root.tsx` — proposed home-only; confirm.
- Reference fixed 1440×810 → made responsive; exact pixel match only at 1440×810.
- App currently no name → introduce **Beamly**; only home strings + title change.
