# Auth Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign authentication to match the supplied video, move it to `/auth`, and retain existing authentication behavior.

**Architecture:** React Router renders a dedicated AuthPage with login-first local state, scoped CSS, and a desktop-only Paper Heatmap artwork. Existing forms continue using their current mutations and validation. The old URL redirects to the new URL, and the backend OAuth error destination follows it.

**Tech Stack:** React 19, React Router 7, existing Paper shaders, CSS transitions, existing React Hook Form/Zod/TanStack Query/MobX authentication.

**Spec:** `docs/superpowers/specs/2026-11-30-auth-page-redesign-design.md`

## Global Constraints

- Only authentication is visually redesigned; `/` retains its appearance and meeting behavior.
- Use CSS transitions, approximately 700 ms; add no dependencies.
- Start with login. Registration and login exchange sides on desktop.
- Below 768 CSS pixels show the centered form and mount no shader.
- Use the exact shader palette and numeric settings in the approved spec.
- Preserve validation, API contracts, auth/session state, error messages, and navigation to `/` after success.
- Preserve pre-existing uncommitted work; do not commit.
- All implementation changes are made by a worker using `gpt-6-luna`.

## Review Focus

- Direct reload and hydration: login appears first without server/client mismatches; mobile starts no WebGL context.
- Repeated mode switches and viewport changes: final mode/side remain consistent, exactly one active form, no leaked canvas.
- Legacy URLs with OAuth errors: `/login?error=account_exists#section` replaces itself with `/auth?error=account_exists#section` and displays the mapped error.
- Short mobile viewport and keyboard: every field/action remains reachable by scrolling and keyboard focus follows a mode change.
- Reduced motion and unavailable graphics: disable travel and shader motion or show a static fallback while preserving usable authentication.

---

### Task 1: Implement the auth composition and route migration

**Worker-owned files (may create, modify, or delete only these):**

- Create `frontend/app/routes/Auth.tsx`: canonical route adapter.
- Modify `frontend/app/routes/Login.tsx`: compatibility redirect adapter.
- Modify `frontend/app/routes.ts`: register `/auth` and retain `/login` alias.
- Create `frontend/src/pages/AuthPage/index.ts`: export AuthPage.
- Create `frontend/src/pages/AuthPage/ui/AuthPage.tsx`: composition, login-first state, error display, focus handling.
- Create `frontend/src/pages/AuthPage/ui/AuthArtwork.tsx`: client-only desktop artwork, media/WebGL/image fallback handling.
- Create `frontend/src/pages/AuthPage/ui/auth-page.css`: scoped composition, form styling, panel transforms, mobile/reduced-motion rules.
- Delete `frontend/src/pages/LoginPage/index.ts` and `frontend/src/pages/LoginPage/ui/LoginPage.tsx` after migrating their responsibilities.
- Modify `frontend/src/shared/ui/LoginForm.tsx` and `frontend/src/shared/ui/SignupForm.tsx`: reference markup/copy/classes, preserving validation, request hooks, errors, pending state, and successful navigation.
- Modify `frontend/src/widgets/Header/ui/Header.tsx`: suppress header on `/auth` and `/login`, target `/auth` from its sign-in link.
- Modify `frontend/src/pages/HomePage/ui/CreateMeetingButton.tsx`: replace the two `/login` destinations with `/auth`; no visual/behavioral changes otherwise.
- Modify `backend/src/auth/auth.controller.ts`: change only GitHub failure frontend destination from `/login` to `/auth`.

**Interfaces:**

- Produces `AuthPage: FC`, exported through `@pages/AuthPage`.
- Produces `AuthArtwork(): React.JSX.Element | null`; a single stable component in AuthPage. It internally owns desktop/WebGL/reduced-motion capability and cleanup; returns no artwork on mobile.
- Consumes existing `LoginForm({setIsLogin})` and `SignupForm({setIsLogin})`; keep the public `setIsLogin: (isLogin: boolean) => void` interface.
- Consumes existing `githubErrorMessage(code: string | null)`; no auth API changes.
- Compatibility route consumes `useLocation()` and renders replacement navigation preserving `search` and `hash`.

- [x] Step 1: Read the approved spec, relevant existing code, and repository instructions. Confirm the allowed files exist; ask the orchestrator before touching any additional file.
- [x] Step 2: Implement route migration and update the listed frontend navigation and backend error destination. `/api/auth/login` remains unchanged. Verify by searching production source for browser destinations `/login`; only the compatibility route should remain.
- [x] Step 3: Implement AuthPage with login-first state, a stable artwork host, one active form, existing GitHub error handling, and scoped CSS import. On user mode changes focus the new form heading or first field after it mounts. Keep current reset-on-switch behavior.
- [x] Step 4: Implement AuthArtwork with the spec's exact parameters. Do not mount Heatmap until client-side desktop capability is known. Observe breakpoint/reduced-motion changes; use WebGL2 support detection and reliable image-load failure handling, clean up resources through React/library lifecycles. Preserve the artwork while switching mode. Keep fallback decorative and aria-hidden.
- [x] Step 5: Match the reference using black/near-black surfaces, serif wordmark/heading, dark rounded fields, white rounded primary action, outlined GitHub link, and the spec's Russian mode-switch phrases. Scope styles to `.auth-page`. Do not modify primitive styles or global theme. Use approximately 700 ms transform transitions, reduced-motion overrides, and mobile centering/scrolling.
- [x] Step 6: Run `yarn --cwd frontend typecheck`, `yarn --cwd frontend build`, and `yarn --cwd frontend test`. Expected: all commands exit 0. Run `yarn --cwd backend exec tsc --noEmit --incremental false`, `yarn --cwd backend build`, `yarn --cwd backend lint`, and `yarn --cwd backend test --runInBand`. Expected: exit 0 or a precisely documented pre-existing/environment failure. Fix introduced issues only.
- [x] Step 7: Review the worker's diff against file ownership, preservation constraints, and the spec. Report changed files, commands/results, deviations, and any open questions. Do not commit.

No unit tests are requested for CSS/markup or the one-line redirect change: these are reversible presentation/routing edits and source-mirroring tests would not validate the experience. Existing regression suites plus the concrete browser checks below provide the appropriate evidence without new dependencies.

### Task 2: Orchestrator review and integration verification

**Ownership:** Orchestrator owns review/verification and the design/plan documents. Any substantive product-code fixes go back to the same worker under a narrowed contract. A fresh read-only reviewer may inspect all changed code.

- [x] Step 1: Review the complete diff for preserved mutation payloads/validation/session logic, exact shader parameters, scoped CSS, correct routes, and no unrelated changes. Request a read-only independent review and resolve material findings.
- [x] Step 2: Use the local application in a browser to verify login-first `/auth`, both mode switches, both errors/disabled submit states where available, animation settling after repeated toggles, and legacy URL query/hash preservation.
- [x] Step 3: Inspect desktop login and registration at a representative 1440-by-900 viewport; compare the form and artwork with the supplied video. Inspect mobile at 390-by-844 and 390-by-600: no artwork canvas, form controls reachable, no horizontal overflow. Check keyboard focus after switching.
- [x] Step 4: Verify reduced-motion and unavailable-graphics fallback where browser tooling permits. Confirm SSR/reload produces no hydration errors. If tooling cannot emulate these, inspect the controlling code and clearly report the limit rather than claiming a browser check.
- [x] Step 5: Re-run affected checks after fixes; otherwise use fresh successful worker outputs and integration evidence. Confirm `/` remains visually unchanged and the only home code change is navigation destinations.
- [x] Step 6: Mark plan progress and report delivered behavior, validation, and any genuine environment limits. Leave changes uncommitted.

## Completion evidence

Implemented by the requested gpt-6-luna worker, independently reviewed, and corrected in two scoped review rounds. Final spec and quality review: PASS. Frontend typecheck/build/39 tests and backend typecheck/build/lint/14 tests passed; the last CSS-only correction passed frontend build and diff whitespace verification.

Native Chrome checks covered desktop framing and side exchange, 1280x600 and 1024x600 scrolling, 800px compact desktop layout, mobile 390x844 and 390x600, original signup validation errors, legacy query/fragment preservation, reduced-motion emulation, forced image network failure with static fallback, and restored ordinary rendering conditions. OAuth missing-state HTTP response redirects to /auth?error=invalid_state; /auth SSR responds 200 with initial login and no canvas. Home source retains only the requested navigation destination changes and its appearance was inspected.

Limits: no real mobile virtual keyboard or successful credential/GitHub sign-in was exercised. Existing auth logic and mutation contracts were reviewed unchanged. During the final home button check, an existing authenticated browser session unexpectedly created one test meeting. The test tab was promptly closed, ending its media connection; no meeting link was shared. The user was informed.

Changes remain uncommitted in the current checkout because git metadata writes/worktree creation are unavailable. Unrelated existing modifications were preserved. The virtual artwork canvas is twice the column width to frame the exact negative shader offset correctly.
