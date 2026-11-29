# Meeting Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "token received" card with a full-screen LiveKit room: liquid-metal background, one large tile, a right-hand column, and a glass control capsule.

**Architecture:** `MeetingPage` stays the gate and mounts `MeetingRoom` only after a token arrives. A pure function `selectMainSpeaker` chooses the large tile. A small WebGL shader paints the background. LiveKit's grid is not used. The site header hides while the room is mounted.

**Tech Stack:** React 19, React Router 7, MobX, Tailwind 4, `livekit-client` 2.24.1, `@livekit/components-react` 2.9.25, existing `sonner` 2, Vitest 5.1.0.

## Global Constraints

- Spec: `docs/specs/2026-11-14-meeting-room-design.md`. Slice 05 is one commit. Do not commit during Tasks 1–5. Task 6 stops for review. Commit only after the user explicitly approves the slice.
- One layout. No layout switch. No LiveKit `GridLayout`, `VideoConference`, or `@livekit/components-styles`.
- Center priority is screen share, then voice, then an enabled camera, then earliest join. The voice wait is 1.2 seconds (`SPEAKER_HOLD_MS = 1200`). Silence does not clear the current center.
- UI copy stays Russian. Code, comments, and commits stay English.
- Browsers for this slice: current desktop Chrome, Edge, Firefox, and Safari. No mobile layout.
- Do not log tokens, API secrets, or clipboard contents.
- Chat is a button with no panel. Host mute and host remove are out of this slice.
- Copy success toast text is `Ссылка скопирована`. Copy failure toast text is `Не удалось скопировать ссылку`.
- A fatal disconnect shows the existing card title `Не удалось войти` and message `Попробуйте ещё раз чуть позже.`
- `prefers-reduced-motion: reduce` draws one still shader frame. No WebGL means the static silver gradient underneath.

---

## File structure

| File | Responsibility |
| --- | --- |
| `frontend/src/shared/lib/select-main-speaker.ts` | Pure tile choice. No React, no LiveKit. |
| `frontend/src/shared/lib/select-main-speaker.test.ts` | Vitest cases from the spec. |
| `frontend/vitest.config.ts` | Node test runner for `src/**/*.test.ts`. |
| `frontend/src/shared/meeting/meeting-stage-store.ts` | MobX flag `open`. Header and the room are the only readers and writers. |
| `frontend/src/widgets/Header/ui/Header.tsx` | Renders nothing while the flag is open. |
| `frontend/src/shared/lib/LiquidMetalRenderer.ts` | WebGL startup and teardown. Returns `null` when WebGL is missing. |
| `frontend/src/pages/MeetingPage/ui/LiquidMetalBackground.tsx` | Canvas plus the gradient fallback. |
| `frontend/src/pages/MeetingPage/ui/meeting-room.css` | Glass device menu. LiveKit's stylesheet is not imported. |
| `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx` | One camera card or one contained screen share. |
| `frontend/src/pages/MeetingPage/ui/RoomStage.tsx` | Places the main tile and the side column from `SpeakerSelection`. |
| `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx` | Link, microphone, camera, chevrons, share, chat, leave. |
| `frontend/src/pages/MeetingPage/ui/use-speaker-selection.ts` | Maps LiveKit participants and tracks into `selectMainSpeaker`. |
| `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx` | Connects, hides the header, handles leave and fatal disconnect. |
| `frontend/src/pages/MeetingPage/ui/MeetingPage.tsx` | Mounts the room after the token. Shows the existing failure card on `onFatal`. |
| `frontend/app/root.tsx` | Mounts Sonner's `<Toaster />`. |
| `frontend/package.json` | `test` script, Vitest, LiveKit packages. |

---

### Task 1: Tile selection

**Files:**
- Create: `frontend/vitest.config.ts`
- Create: `frontend/src/shared/lib/select-main-speaker.test.ts`
- Create: `frontend/src/shared/lib/select-main-speaker.ts`
- Modify: `frontend/package.json`
- Test: `frontend/src/shared/lib/select-main-speaker.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `SPEAKER_HOLD_MS = 1200`
  - `emptyCameraState: CameraState` where `CameraState = { centerIdentity: string | null; pending: { identity: string; since: number } | null }`
  - `ParticipantView = { identity: string; joinedAt: number; cameraOn: boolean }`
  - `ScreenShareView = { identity: string; publishedAt: number; trackSid: string }`
  - `MainTile = { kind: 'screen'; identity: string; trackSid: string } | { kind: 'camera'; identity: string } | null`
  - `SpeakerSelection = { main: MainTile; side: string[]; state: CameraState }`
  - `selectMainSpeaker(input: { now: number; participants: readonly ParticipantView[]; shares: readonly ScreenShareView[]; loudestIdentity: string | null; state: CameraState }): SpeakerSelection`

- [ ] **Step 1: Install Vitest and add the test script**

Run:

```bash
yarn --cwd frontend add -D vitest@5.1.0
```

Add this script to `frontend/package.json` next to `typecheck`:

```json
"test": "vitest run"
```

Create `frontend/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 2: Write the failing test**

Create `frontend/src/shared/lib/select-main-speaker.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  SPEAKER_HOLD_MS,
  type CameraState,
  type ParticipantView,
  type ScreenShareView,
  emptyCameraState,
  selectMainSpeaker,
} from './select-main-speaker';

const person = (
  identity: string,
  joinedAt: number,
  cameraOn = true,
): ParticipantView => ({ identity, joinedAt, cameraOn });

const share = (
  identity: string,
  publishedAt: number,
  trackSid = identity,
): ScreenShareView => ({ identity, publishedAt, trackSid });

const holding = (identity: string, since: number): CameraState => ({
  centerIdentity: identity,
  pending: null,
});

describe('selectMainSpeaker', () => {
  it('puts a screen share in the center while someone is speaking', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 500, 'share-ada')],
      loudestIdentity: 'bea',
      state: holding('bea', 0),
    });

    expect(selection.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(selection.side).toEqual(['ada', 'bea']);
  });

  it('keeps only the newest share and breaks a time tie by identity', () => {
    const newest = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2)],
      shares: [share('ada', 100, 'old'), share('bea', 200, 'new')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(newest.main).toEqual({ kind: 'screen', identity: 'bea', trackSid: 'new' });
    expect(newest.side).toEqual(['ada', 'bea']);

    const tie = selectMainSpeaker({
      now: 1_000,
      participants: [person('bea', 2), person('ada', 1)],
      shares: [share('bea', 200, 'bea-share'), share('ada', 200, 'ada-share')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(tie.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'ada-share',
    });
  });

  it('ignores a share whose participant is gone', () => {
    const selection = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1)],
      shares: [share('ghost', 999, 'ghost-share')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
  });

  it('moves the camera center to a speaker who already waited out the hold during a share', () => {
    const during = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1), person('bea', 2, false)],
      shares: [share('ada', 100, 'share-ada')],
      loudestIdentity: 'bea',
      state: {
        centerIdentity: 'ada',
        pending: { identity: 'bea', since: 5_000 - SPEAKER_HOLD_MS },
      },
    });

    expect(during.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(during.state).toEqual({ centerIdentity: 'bea', pending: null });

    const after = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: during.state,
    });

    expect(after.main).toEqual({ kind: 'camera', identity: 'bea' });
  });

  it('returns no tiles when the room is empty', () => {
    expect(
      selectMainSpeaker({
        now: 0,
        participants: [],
        shares: [],
        loudestIdentity: null,
        state: emptyCameraState,
      }),
    ).toEqual({ main: null, side: [], state: emptyCameraState });
  });

  it('chooses the earliest camera when nobody is speaking', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [person('ada', 1, false), person('bea', 2, true), person('cy', 3, true)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(selection.side).toEqual(['ada', 'cy']);
  });

  it('chooses the earliest person when every camera is off', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [person('bea', 2, false), person('ada', 1, false)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(selection.side).toEqual(['bea']);
  });

  it('breaks an equal join time by identity', () => {
    const selection = selectMainSpeaker({
      now: 0,
      participants: [person('bea', 1, true), person('ada', 1, true)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(selection.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(selection.side).toEqual(['bea']);
  });

  it('gives the center to a camera-off speaker after 1.2 seconds', () => {
    const start = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: holding('ada', 0),
    });

    expect(start.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(start.state.pending).toEqual({ identity: 'bea', since: 1_000 });

    const tooSoon = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS - 1,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: start.state,
    });

    expect(tooSoon.main).toEqual({ kind: 'camera', identity: 'ada' });

    const ready = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: start.state,
    });

    expect(ready.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(ready.state.pending).toBeNull();
  });

  it('restarts the wait when the loudest person changes', () => {
    const first = selectMainSpeaker({
      now: 1_000,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [],
      loudestIdentity: 'bea',
      state: holding('ada', 0),
    });

    const restarted = selectMainSpeaker({
      now: 1_000 + SPEAKER_HOLD_MS - 1,
      participants: [person('ada', 1), person('bea', 2), person('cy', 3)],
      shares: [],
      loudestIdentity: 'cy',
      state: first.state,
    });

    expect(restarted.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(restarted.state.pending).toEqual({
      identity: 'cy',
      since: 1_000 + SPEAKER_HOLD_MS - 1,
    });
  });

  it('keeps the center through silence and starts a fresh wait afterwards', () => {
    const quiet = selectMainSpeaker({
      now: 2_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: null,
      state: {
        centerIdentity: 'ada',
        pending: { identity: 'bea', since: 1_000 },
      },
    });

    expect(quiet.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(quiet.state.pending).toBeNull();

    const next = selectMainSpeaker({
      now: 3_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: 'bea',
      state: quiet.state,
    });

    expect(next.main).toEqual({ kind: 'camera', identity: 'ada' });
    expect(next.state.pending).toEqual({ identity: 'bea', since: 3_000 });
  });

  it('fills an empty seat immediately with the speaker, then a camera, then the earliest person', () => {
    const speaker = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1, true), person('bea', 2, false)],
      shares: [],
      loudestIdentity: 'bea',
      state: { centerIdentity: 'gone', pending: { identity: 'bea', since: 5_000 } },
    });

    expect(speaker.main).toEqual({ kind: 'camera', identity: 'bea' });
    expect(speaker.state.pending).toBeNull();

    const camera = selectMainSpeaker({
      now: 5_000,
      participants: [person('ada', 1, false), person('bea', 2, true)],
      shares: [],
      loudestIdentity: null,
      state: { centerIdentity: 'gone', pending: null },
    });

    expect(camera.main).toEqual({ kind: 'camera', identity: 'bea' });

    const earliest = selectMainSpeaker({
      now: 5_000,
      participants: [person('bea', 2, false), person('ada', 1, false)],
      shares: [],
      loudestIdentity: 'ghost',
      state: { centerIdentity: 'gone', pending: null },
    });

    expect(earliest.main).toEqual({ kind: 'camera', identity: 'ada' });
  });

  it('hides the column for one person and shows their camera beside their own share', () => {
    const alone = selectMainSpeaker({
      now: 0,
      participants: [person('ada', 1)],
      shares: [],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(alone).toMatchObject({
      main: { kind: 'camera', identity: 'ada' },
      side: [],
    });

    const sharing = selectMainSpeaker({
      now: 0,
      participants: [person('ada', 1)],
      shares: [share('ada', 10, 'share-ada')],
      loudestIdentity: null,
      state: emptyCameraState,
    });

    expect(sharing.main).toEqual({
      kind: 'screen',
      identity: 'ada',
      trackSid: 'share-ada',
    });
    expect(sharing.side).toEqual(['ada']);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `yarn --cwd frontend test src/shared/lib/select-main-speaker.test.ts`

Expected: FAIL because `./select-main-speaker` does not exist.

- [ ] **Step 4: Write the implementation**

Create `frontend/src/shared/lib/select-main-speaker.ts`:

```ts
export const SPEAKER_HOLD_MS = 1200;

export type ParticipantView = {
  identity: string;
  joinedAt: number;
  cameraOn: boolean;
};

export type ScreenShareView = {
  identity: string;
  publishedAt: number;
  trackSid: string;
};

export type CameraState = {
  centerIdentity: string | null;
  pending: { identity: string; since: number } | null;
};

export type MainTile =
  | { kind: 'screen'; identity: string; trackSid: string }
  | { kind: 'camera'; identity: string }
  | null;

export type SpeakerSelection = {
  main: MainTile;
  side: string[];
  state: CameraState;
};

export const emptyCameraState: CameraState = {
  centerIdentity: null,
  pending: null,
};

function compareIdentity(left: string, right: string) {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

function byJoin(participants: readonly ParticipantView[]) {
  return [...participants].sort((left, right) => {
    if (left.joinedAt !== right.joinedAt) {
      return left.joinedAt - right.joinedAt;
    }

    return compareIdentity(left.identity, right.identity);
  });
}

function hasIdentity(participants: readonly ParticipantView[], identity: string) {
  return participants.some((participant) => participant.identity === identity);
}

function earliest(participants: readonly ParticipantView[], cameraOn: boolean | null) {
  const sorted = byJoin(participants);

  if (cameraOn === null) {
    return sorted[0];
  }

  return sorted.find((participant) => participant.cameraOn);
}

function nextCameraState(input: {
  now: number;
  participants: readonly ParticipantView[];
  loudestIdentity: string | null;
  state: CameraState;
}): CameraState {
  const loudest =
    input.loudestIdentity !== null && hasIdentity(input.participants, input.loudestIdentity)
      ? input.loudestIdentity
      : null;
  const centerHere =
    input.state.centerIdentity !== null &&
    hasIdentity(input.participants, input.state.centerIdentity);

  if (!centerHere) {
    if (loudest) {
      return { centerIdentity: loudest, pending: null };
    }

    const next = earliest(input.participants, true) ?? earliest(input.participants, null);

    return { centerIdentity: next?.identity ?? null, pending: null };
  }

  if (loudest === null || loudest === input.state.centerIdentity) {
    return { centerIdentity: input.state.centerIdentity, pending: null };
  }

  const pending =
    input.state.pending?.identity === loudest
      ? input.state.pending
      : { identity: loudest, since: input.now };

  if (input.now - pending.since >= SPEAKER_HOLD_MS) {
    return { centerIdentity: loudest, pending: null };
  }

  return { centerIdentity: input.state.centerIdentity, pending };
}

function newestShare(
  shares: readonly ScreenShareView[],
  participants: readonly ParticipantView[],
) {
  const live = shares.filter((item) => hasIdentity(participants, item.identity));

  if (live.length === 0) {
    return null;
  }

  return [...live].sort((left, right) => {
    if (left.publishedAt !== right.publishedAt) {
      return right.publishedAt - left.publishedAt;
    }

    return compareIdentity(left.identity, right.identity);
  })[0];
}

export function selectMainSpeaker(input: {
  now: number;
  participants: readonly ParticipantView[];
  shares: readonly ScreenShareView[];
  loudestIdentity: string | null;
  state: CameraState;
}): SpeakerSelection {
  const state = nextCameraState(input);
  const share = newestShare(input.shares, input.participants);

  if (share) {
    return {
      main: { kind: 'screen', identity: share.identity, trackSid: share.trackSid },
      side: byJoin(input.participants).map((participant) => participant.identity),
      state,
    };
  }

  if (!state.centerIdentity) {
    return { main: null, side: [], state };
  }

  return {
    main: { kind: 'camera', identity: state.centerIdentity },
    side: byJoin(input.participants)
      .map((participant) => participant.identity)
      .filter((identity) => identity !== state.centerIdentity),
    state,
  };
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `yarn --cwd frontend test src/shared/lib/select-main-speaker.test.ts`

Expected: PASS, 13 tests.

- [ ] **Step 6: Do not commit**

Leave the working tree dirty. This slice is one commit, after review.

---

### Task 2: Hide the site header while the room is open

**Files:**
- Create: `frontend/src/shared/meeting/meeting-stage-store.ts`
- Modify: `frontend/src/widgets/Header/ui/Header.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: `meetingStageStore` with `open: boolean` and `setOpen(open: boolean): void`. `Header` renders `null` when `open` is true.

- [ ] **Step 1: Add the store**

Create `frontend/src/shared/meeting/meeting-stage-store.ts`:

```ts
import { makeAutoObservable } from 'mobx';

class MeetingStageStore {
  open = false;

  constructor() {
    makeAutoObservable(this);
  }

  setOpen(open: boolean) {
    this.open = open;
  }
}

export const meetingStageStore = new MeetingStageStore();
```

- [ ] **Step 2: Hide the header**

In `frontend/src/widgets/Header/ui/Header.tsx`, import the store and return `null` before the existing markup:

```tsx
import { meetingStageStore } from '@shared/meeting/meeting-stage-store';
```

Inside `Header`, the first lines of the function body become:

```tsx
  if (meetingStageStore.open) {
    return null;
  }
```

`Header` is already an `observer`, so this read subscribes.

- [ ] **Step 3: Typecheck**

Run: `yarn --cwd frontend typecheck`

Expected: exit 0.

- [ ] **Step 4: Do not commit**

---

### Task 3: Liquid-metal background

**Files:**
- Create: `frontend/src/shared/lib/LiquidMetalRenderer.ts`
- Create: `frontend/src/pages/MeetingPage/ui/LiquidMetalBackground.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: `startLiquidMetal(canvas: HTMLCanvasElement): (() => void) | null`. `null` means the canvas stays transparent and the gradient behind it shows. `LiquidMetalBackground` is a full-size `aria-hidden` layer.

- [ ] **Step 1: Write the renderer**

Create `frontend/src/shared/lib/LiquidMetalRenderer.ts`:

```ts
const VERTEX = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision mediump float;
uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p);
    p *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float t = u_time * 0.035;
  vec2 warp = vec2(
    fbm(uv * 2.0 + vec2(t, -t)),
    fbm(uv * 2.0 + vec2(5.2, 1.3) - t)
  );
  float fold = fbm(uv * 1.6 + warp * 1.4);
  float ridge = smoothstep(0.32, 0.86, fold);
  vec3 ink = vec3(0.03, 0.035, 0.045);
  vec3 silver = vec3(0.74, 0.77, 0.82);
  vec3 edge = vec3(0.62, 0.78, 0.86);
  vec3 color = mix(ink, silver, ridge);
  color = mix(color, edge, smoothstep(0.7, 0.95, fold) * 0.28);
  gl_FragColor = vec4(color, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);

  if (!shader) {
    return null;
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

export function startLiquidMetal(canvas: HTMLCanvasElement): (() => void) | null {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true });

  if (!gl) {
    return null;
  }

  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();

  if (!vertex || !fragment || !program) {
    return null;
  }

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }

  const buffer = gl.createBuffer();

  if (!buffer) {
    return null;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(program);

  const resolution = gl.getUniformLocation(program, 'u_resolution');
  const time = gl.getUniformLocation(program, 'u_time');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  let stopped = false;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const draw = (seconds: number) => {
    resize();
    gl.uniform2f(resolution, canvas.width, canvas.height);
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = (ms: number) => {
    if (stopped || document.visibilityState === 'hidden') {
      return;
    }

    draw(ms / 1000);

    if (stopped || document.visibilityState === 'hidden') {
      return;
    }

    frame = window.requestAnimationFrame(loop);
  };

  const onVisibility = () => {
    window.cancelAnimationFrame(frame);

    if (!stopped && !reduced && document.visibilityState === 'visible') {
      frame = window.requestAnimationFrame(loop);
    }
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    canvas.style.display = 'none';
    stopped = true;
    window.cancelAnimationFrame(frame);
  };

  draw(0);

  if (!reduced) {
    frame = window.requestAnimationFrame(loop);
  }

  const observer = new ResizeObserver(() => draw(reduced ? 0 : performance.now() / 1000));
  observer.observe(canvas);
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onLost);

  return () => {
    stopped = true;
    window.cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onLost);
  };
}
```

- [ ] **Step 2: Write the background component**

Create `frontend/src/pages/MeetingPage/ui/LiquidMetalBackground.tsx`:

```tsx
import { useEffect, useRef } from 'react';

import { startLiquidMetal } from '@shared/lib/LiquidMetalRenderer';

export function LiquidMetalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    return startLiquidMetal(canvas) ?? undefined;
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,#c5ccd6_0%,#6d7580_28%,#1a1d22_62%,#07080a_100%)]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `yarn --cwd frontend typecheck`

Expected: exit 0.

- [ ] **Step 4: Do not commit**

---

### Task 4: Tiles, stage, and capsule

**Files:**
- Create: `frontend/src/pages/MeetingPage/ui/meeting-room.css`
- Create: `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx`
- Create: `frontend/src/pages/MeetingPage/ui/RoomStage.tsx`
- Create: `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx`
- Modify: `frontend/package.json` through yarn

**Interfaces:**
- Consumes: `SpeakerSelection` from Task 1. `livekit-client` 2.24.1 and `@livekit/components-react` 2.9.25.
- Produces:
  - `ParticipantTile({ participant, track, fit, large }: { participant: Participant; track?: TrackReferenceOrPlaceholder; fit: 'cover' | 'contain'; large?: boolean })`
  - `RoomStage({ selection, participants, tracks }: { selection: SpeakerSelection; participants: readonly Participant[]; tracks: readonly TrackReferenceOrPlaceholder[] })`
  - `ControlCapsule({ onLeave }: { onLeave: () => void })`. `onLeave` runs before `room.disconnect()`.

- [ ] **Step 1: Install LiveKit**

Run:

```bash
yarn --cwd frontend add livekit-client@2.24.1 @livekit/components-react@2.9.25
```

Do not install `@livekit/components-styles`.

- [ ] **Step 2: Write the device-menu CSS**

Create `frontend/src/pages/MeetingPage/ui/meeting-room.css`:

```css
.meeting-room .lk-button.lk-button-menu {
  width: 1.75rem;
  height: 2.5rem;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: white;
}

.meeting-room .lk-device-menu {
  position: fixed;
  z-index: 70;
  min-width: 14rem;
  max-width: 18rem;
  padding: 0.4rem;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: 1rem;
  background: rgb(12 14 18 / 0.55);
  color: white;
  backdrop-filter: blur(24px);
}

.meeting-room .lk-device-menu .lk-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.meeting-room .lk-device-menu .lk-button {
  width: 100%;
  justify-content: flex-start;
  padding: 0.45rem 0.7rem;
  border: 0;
  border-radius: 0.6rem;
  background: transparent;
  color: white;
  text-align: left;
}

.meeting-room .lk-device-menu li[data-lk-active='true'] .lk-button {
  background: rgb(255 255 255 / 0.16);
}
```

`MediaDeviceMenu` sets `visibility` itself and writes `left` and `top` through `computeMenuPosition`. `position: fixed` is required for those coordinates. The menu is not portaled.

- [ ] **Step 3: Write the tile**

Create `frontend/src/pages/MeetingPage/ui/ParticipantTile.tsx`:

```tsx
import {
  VideoTrack,
  type TrackReference,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import type { Participant } from 'livekit-client';
import { MicOff, User } from 'lucide-react';

const frame =
  'relative overflow-hidden rounded-3xl border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]';

function publishedTrack(track?: TrackReferenceOrPlaceholder): TrackReference | undefined {
  if (track?.publication?.track && !track.publication.isMuted) {
    return track as TrackReference;
  }

  return undefined;
}

export function ParticipantTile({
  participant,
  track,
  fit,
  large = false,
}: {
  participant: Participant;
  track?: TrackReferenceOrPlaceholder;
  fit: 'cover' | 'contain';
  large?: boolean;
}) {
  const name = participant.name || participant.identity;
  const video = publishedTrack(track);

  return (
    <div className={large ? `${frame} h-full min-h-0` : `${frame} aspect-video w-full`}>
      {video ? (
        <VideoTrack
          trackRef={video}
          className={
            fit === 'cover'
              ? 'h-full w-full object-cover'
              : 'h-full w-full bg-black/40 object-contain'
          }
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-white/10 backdrop-blur-xl">
          <div
            className={
              large
                ? 'flex size-24 items-center justify-center rounded-full bg-white/15'
                : 'flex size-14 items-center justify-center rounded-full bg-white/15'
            }
          >
            <User className={large ? 'size-10' : 'size-6'} />
          </div>
        </div>
      )}
      <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-xs text-white backdrop-blur-md">
        {participant.isMicrophoneEnabled ? null : <MicOff className="size-3 shrink-0" />}
        <span className="truncate">{name}</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Write the stage**

Create `frontend/src/pages/MeetingPage/ui/RoomStage.tsx`:

```tsx
import type { TrackReferenceOrPlaceholder } from '@livekit/components-react';
import { Track, type Participant } from 'livekit-client';

import type { SpeakerSelection } from '@shared/lib/select-main-speaker';

import { ParticipantTile } from './ParticipantTile';

function findCamera(tracks: readonly TrackReferenceOrPlaceholder[], identity: string) {
  const track = tracks.find(
    (item) => item.participant.identity === identity && item.source === Track.Source.Camera,
  );

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}

function findShare(tracks: readonly TrackReferenceOrPlaceholder[], trackSid: string) {
  const track = tracks.find((item) => item.publication?.trackSid === trackSid);

  if (!track?.publication?.track) {
    return undefined;
  }

  return track;
}

export function RoomStage({
  selection,
  participants,
  tracks,
}: {
  selection: SpeakerSelection;
  participants: readonly Participant[];
  tracks: readonly TrackReferenceOrPlaceholder[];
}) {
  const byIdentity = new Map(participants.map((participant) => [participant.identity, participant]));

  if (!selection.main) {
    return <div className="min-h-0 flex-1" />;
  }

  const mainParticipant = byIdentity.get(selection.main.identity);
  const mainTrack =
    selection.main.kind === 'screen'
      ? findShare(tracks, selection.main.trackSid)
      : findCamera(tracks, selection.main.identity);

  return (
    <div className="flex min-h-0 flex-1 gap-4 px-4 pt-4 pb-28">
      <div className="min-h-0 min-w-0 flex-1">
        {mainParticipant ? (
          <ParticipantTile
            participant={mainParticipant}
            track={mainTrack}
            fit={selection.main.kind === 'screen' ? 'contain' : 'cover'}
            large
          />
        ) : null}
      </div>
      {selection.side.length > 0 ? (
        <div className="flex w-56 shrink-0 flex-col gap-3 overflow-y-auto pr-1">
          {selection.side.map((identity) => {
            const participant = byIdentity.get(identity);

            if (!participant) {
              return null;
            }

            return (
              <ParticipantTile
                key={identity}
                participant={participant}
                track={findCamera(tracks, identity)}
                fit="cover"
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 5: Write the capsule**

Create `frontend/src/pages/MeetingPage/ui/ControlCapsule.tsx`:

```tsx
import { MediaDeviceMenu, useLocalParticipant, useRoomContext } from '@livekit/components-react';
import {
  ChevronDown,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { toast } from 'sonner';

const iconButton =
  'inline-flex size-10 items-center justify-center rounded-full text-white hover:bg-white/15';

export function ControlCapsule({ onLeave }: { onLeave: () => void }) {
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Ссылка скопирована');
    } catch {
      toast('Не удалось скопировать ссылку');
    }
  };

  const toggleMic = () => {
    void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => undefined);
  };

  const toggleCamera = () => {
    void localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => undefined);
  };

  const toggleShare = () => {
    void localParticipant.setScreenShareEnabled(!isScreenShareEnabled).catch(() => undefined);
  };

  const leave = () => {
    onLeave();
    room.disconnect();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] backdrop-blur-xl">
        <button type="button" className={iconButton} aria-label="Скопировать ссылку" onClick={() => void copyLink()}>
          <Link2 className="size-4" />
        </button>
        <button
          type="button"
          className={iconButton}
          aria-label="Микрофон"
          aria-pressed={isMicrophoneEnabled}
          onClick={toggleMic}
        >
          {isMicrophoneEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
        </button>
        <MediaDeviceMenu kind="audioinput" requestPermissions aria-label="Выбор микрофона">
          <ChevronDown className="size-3" />
        </MediaDeviceMenu>
        <button
          type="button"
          className={iconButton}
          aria-label="Камера"
          aria-pressed={isCameraEnabled}
          onClick={toggleCamera}
        >
          {isCameraEnabled ? <Video className="size-4" /> : <VideoOff className="size-4" />}
        </button>
        <MediaDeviceMenu kind="videoinput" requestPermissions aria-label="Выбор камеры">
          <ChevronDown className="size-3" />
        </MediaDeviceMenu>
        <button
          type="button"
          className={iconButton}
          aria-label="Демонстрация экрана"
          aria-pressed={isScreenShareEnabled}
          onClick={toggleShare}
        >
          <MonitorUp className="size-4" />
        </button>
        <button type="button" className={iconButton} aria-label="Чат">
          <MessageSquare className="size-4" />
        </button>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-500"
          aria-label="Выйти"
          onClick={leave}
        >
          <PhoneOff className="size-4" />
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Typecheck**

Run: `yarn --cwd frontend typecheck`

Expected: exit 0. If `VideoTrack` rejects `className`, pass the fit class through the component's HTML props the type allows, and keep `object-cover` or `object-contain` on the video element. Do not switch to LiveKit's grid.

- [ ] **Step 7: Do not commit**

---

### Task 5: Connect the room

**Files:**
- Create: `frontend/src/pages/MeetingPage/ui/use-speaker-selection.ts`
- Create: `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx`
- Modify: `frontend/src/pages/MeetingPage/ui/MeetingPage.tsx`
- Modify: `frontend/app/root.tsx`

**Interfaces:**
- Consumes: `selectMainSpeaker`, `emptyCameraState`, `SpeakerSelection`, `meetingStageStore`, `LiquidMetalBackground`, `RoomStage`, `ControlCapsule`, `MeetingAccess` (`token`, `livekitUrl`) from `@shared/api/meetings`.
- Produces: `MeetingRoom({ token, livekitUrl, onFatal }: { token: string; livekitUrl: string; onFatal: () => void })`. `onFatal` runs for a disconnect that is not the local leave.

- [ ] **Step 1: Map LiveKit state into the pure function**

Create `frontend/src/pages/MeetingPage/ui/use-speaker-selection.ts`:

```tsx
import { useEffect, useRef, useState } from 'react';

import {
  useParticipants,
  useSpeakingParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import { Track, type Participant } from 'livekit-client';

import {
  emptyCameraState,
  selectMainSpeaker,
  type CameraState,
  type ScreenShareView,
} from '@shared/lib/select-main-speaker';

function joinedAt(participant: Participant, seen: Map<string, number>) {
  const value = participant.joinedAt?.getTime();

  if (value !== undefined && !Number.isNaN(value)) {
    return value;
  }

  const existing = seen.get(participant.identity);

  if (existing !== undefined) {
    return existing;
  }

  const now = Date.now();
  seen.set(participant.identity, now);
  return now;
}

function collectShares(
  tracks: readonly TrackReferenceOrPlaceholder[],
  seen: Map<string, number>,
) {
  const live = new Set<string>();
  const shares: ScreenShareView[] = [];

  for (const track of tracks) {
    if (track.source !== Track.Source.ScreenShare || !track.publication) {
      continue;
    }

    const trackSid = track.publication.trackSid;
    live.add(trackSid);

    let publishedAt = seen.get(trackSid);

    if (publishedAt === undefined) {
      publishedAt = Date.now();
      seen.set(trackSid, publishedAt);
    }

    shares.push({
      identity: track.participant.identity,
      publishedAt,
      trackSid,
    });
  }

  for (const trackSid of seen.keys()) {
    if (!live.has(trackSid)) {
      seen.delete(trackSid);
    }
  }

  return shares;
}

export function useSpeakerSelection() {
  const participants = useParticipants();
  const speakers = useSpeakingParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const seenShares = useRef(new Map<string, number>());
  const seenJoins = useRef(new Map<string, number>());
  const cameraState = useRef<CameraState>(emptyCameraState);
  const [clock, setClock] = useState(0);
  const selection = selectMainSpeaker({
    now: Date.now(),
    participants: participants.map((participant) => ({
      identity: participant.identity,
      joinedAt: joinedAt(participant, seenJoins.current),
      cameraOn: participant.isCameraEnabled,
    })),
    shares: collectShares(tracks, seenShares.current),
    loudestIdentity: speakers[0]?.identity ?? null,
    state: cameraState.current,
  });

  cameraState.current = selection.state;

  useEffect(() => {
    if (!selection.state.pending) {
      return;
    }

    const id = window.setInterval(() => setClock((value) => value + 1), 200);
    return () => window.clearInterval(id);
  }, [selection.state.pending]);

  void clock;

  return { selection, participants, tracks };
}
```

`useSpeakingParticipants()` returns `room.activeSpeakers`, loudest first. The interval exists so a 1.2 second wait can finish without another LiveKit event. `nextCameraState` returns the same `pending` object while that wait continues, so the effect does not reset every render.

- [ ] **Step 2: Write the room shell**

Create `frontend/src/pages/MeetingPage/ui/MeetingRoom.tsx`:

```tsx
import { useEffect, useRef } from 'react';

import { useNavigate } from 'react-router';

import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';

import { meetingStageStore } from '@shared/meeting/meeting-stage-store';

import { ControlCapsule } from './ControlCapsule';
import { LiquidMetalBackground } from './LiquidMetalBackground';
import { RoomStage } from './RoomStage';
import { useSpeakerSelection } from './use-speaker-selection';

import './meeting-room.css';

function RoomBody({ onLeave }: { onLeave: () => void }) {
  const { selection, participants, tracks } = useSpeakerSelection();

  return (
    <>
      <RoomAudioRenderer />
      <RoomStage selection={selection} participants={participants} tracks={tracks} />
      <ControlCapsule onLeave={onLeave} />
    </>
  );
}

export function MeetingRoom({
  token,
  livekitUrl,
  onFatal,
}: {
  token: string;
  livekitUrl: string;
  onFatal: () => void;
}) {
  const navigate = useNavigate();
  const leaving = useRef(false);

  useEffect(() => {
    meetingStageStore.setOpen(true);
    return () => meetingStageStore.setOpen(false);
  }, []);

  return (
    <div className="meeting-room fixed inset-0 z-50 text-white">
      <LiquidMetalBackground />
      <LiveKitRoom
        serverUrl={livekitUrl}
        token={token}
        connect
        audio
        video
        className="relative flex h-full flex-col bg-transparent"
        onDisconnected={() => {
          if (leaving.current) {
            navigate('/');
            return;
          }

          onFatal();
        }}
      >
        <RoomBody
          onLeave={() => {
            leaving.current = true;
          }}
        />
      </LiveKitRoom>
    </div>
  );
}
```

`audio` and `video` ask for both devices on connect. A denied device calls LiveKit's media-failure path and leaves the room connected, with that button off. Do not disconnect from `onMediaDeviceFailure`. A short network drop stays inside LiveKit's reconnect and does not call `onDisconnected`.

- [ ] **Step 3: Mount the room from the meeting page**

In `frontend/src/pages/MeetingPage/ui/MeetingPage.tsx`:

Add `useState` to the React import. Import `MeetingRoom` from `./MeetingRoom`. Add state next to `nameError`:

```tsx
  const [connectionFailed, setConnectionFailed] = useState(false);
```

Reset it when the route id changes. Add this effect beside the token effect:

```tsx
  useEffect(() => {
    setConnectionFailed(false);
  }, [id]);
```

Replace the success branch:

```tsx
  if (sameMeeting && tokenMutation.isSuccess) {
    return <MeetingNotice title="Встреча" message="Токен получен." />;
  }
```

with:

```tsx
  if (connectionFailed) {
    return (
      <MeetingNotice title={failureCopy.other.title} message={failureCopy.other.message}>
        <Button
          type="button"
          onClick={() => {
            requestToken(
              authStore.status === 'authenticated' ? undefined : displayName.trim() || undefined,
            );
            setConnectionFailed(false);
          }}
        >
          Попробовать снова
        </Button>
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          На главную
        </Link>
      </MeetingNotice>
    );
  }

  if (sameMeeting && tokenMutation.isSuccess && tokenMutation.data) {
    return (
      <MeetingRoom
        token={tokenMutation.data.token}
        livekitUrl={tokenMutation.data.livekitUrl}
        onFatal={() => setConnectionFailed(true)}
      />
    );
  }
```

Call `requestToken` before `setConnectionFailed(false)` so React Query's pending state and this state update land in one render. That avoids one frame of the room with the previous token.

- [ ] **Step 4: Mount the toaster**

In `frontend/app/root.tsx`, import `Toaster` from `sonner` and render it inside `QueryClientProvider`, after `<Outlet />`:

```tsx
import { Toaster } from 'sonner';
```

```tsx
      <Header />
      <Outlet />
      <Toaster theme="dark" position="top-center" />
```

Sonner's default layer sits above the room's `z-50`. `top-center` keeps the toast off the capsule.

- [ ] **Step 5: Typecheck and unit tests**

Run:

```bash
yarn --cwd frontend typecheck
yarn --cwd frontend test
```

Expected: both exit 0. Vitest still reports 13 passed tests.

- [ ] **Step 6: Do not commit**

---

### Task 6: Review gate

**Files:** none new.

**Interfaces:**
- Consumes: the finished slice from Tasks 1–5.

- [ ] **Step 1: Run the slice checks**

```bash
yarn --cwd frontend typecheck
yarn --cwd frontend test
```

Expected: both exit 0. The frontend has no lint script; do not add one in this slice.

- [ ] **Step 2: Manual check on two desktop browsers**

Do this only if LiveKit env and a real meeting are available. Otherwise list it as not run.

- Two people see each other. A camera fills its rounded tile. A camera-off tile is frosted glass with the name.
- Turning a microphone off shows the muted mark on that tile.
- The large tile follows speech and does not flicker when two people trade it quickly. A screen share takes the center immediately, including while someone talks. Stopping the share returns the center to the camera rule. One person sharing still sees their camera card on the right.
- The microphone and camera chevrons open a glass device list, and choosing a device switches it.
- Copy shows `Ссылка скопирована` above the room.
- Leave returns to `/` and the site header is back.
- The guest name card, not-found card, and full card still use the site header.
- The home page aurora is unchanged.

- [ ] **Step 3: Stop for review**

Do not start slice 06. Do not commit until the user explicitly approves this slice.

After that approval, commit only the meeting-room files:

```bash
git add frontend/package.json frontend/yarn.lock frontend/vitest.config.ts frontend/app/root.tsx frontend/src/shared/lib/select-main-speaker.ts frontend/src/shared/lib/select-main-speaker.test.ts frontend/src/shared/lib/LiquidMetalRenderer.ts frontend/src/shared/meeting/meeting-stage-store.ts frontend/src/widgets/Header/ui/Header.tsx frontend/src/pages/MeetingPage
git commit -m "$(cat <<'EOF'
Show the LiveKit room as a liquid-metal stage.

The large tile follows share, then voice, then camera, and the controls sit on one glass capsule.
EOF
)"
```

Do not stage `.DS_Store`, `.vscode/settings.json`, or env files.
