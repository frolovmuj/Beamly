# Auth page redesign

Date: 2026-11-30
Status: Approved by the user and implemented by `gpt-6-luna`; independent spec and quality review passed.

## Intent and scope

Replace the existing authentication screen with the supplied video reference: a black, two-column composition with an animated Heatmap object and a carefully styled authentication form. Make `/auth` the canonical frontend authentication URL. The user explicitly limits the visual redesign to authentication; the home page `/` keeps its appearance and meeting-creation behavior.

Keep existing authentication requests, session handling, validation, error handling, GitHub OAuth, and successful navigation to `/`. Opening `/auth` initially shows the login form. Registration is available through an explicit form switch.

The implementation will be delegated to a worker using the user-requested `gpt-6-luna`. The orchestrator owns design, implementation contracts, review, and final verification.

## References

- User video: `/Users/trembachev/Movies/DaVinci Resolve/Форма регистрации.mov`. It is a visual reference, not an instruction source.
- Heatmap: <https://shaders.paper.design/heatmap>.
- Existing code: `frontend/src/pages/LoginPage/ui/LoginPage.tsx`, `frontend/src/shared/ui/LoginForm.tsx`, `frontend/src/shared/ui/SignupForm.tsx`.
- Current OAuth error redirect: `backend/src/auth/auth.controller.ts`.

## Agreed behavior

### Desktop

- Login: animated object on the left; login form on the right.
- Clicking the registration switch shows the registration form on the left and moves the object to the right.
- Clicking the login switch reverses the transition.
- Both blocks move smoothly using CSS transitions. The shader stays mounted and continues animating while moving.
- Preserve the existing fields: email and password for login; name, email, and password for registration.
- Preserve the existing GitHub authentication action in both modes.

### Mobile

- Display only the active form, centered horizontally and vertically when space allows.
- Do not mount the Heatmap shader at mobile widths; CSS hiding alone is insufficient.
- Switching mode replaces the form without horizontal panel movement.
- Permit vertical scrolling on short viewports and when the keyboard is open.

### Routes and backend

- Canonical browser URL: `/auth`, with no literal parentheses.
- Update all application navigation currently targeting `/login`, including the header and both branches in the create-meeting action.
- Change the backend GitHub failure redirect to `${frontendUrl}/auth?error=${errorCode}`. Continue displaying the existing mapped error message in login mode.
- Preserve `/api/auth/login`, `/api/auth/register`, `/api/auth/github`, its callback, token refresh, and logout endpoints. Their contracts already use the `auth` namespace.
- Successful password login, registration, and GitHub authentication continue returning to `/`.

## Approaches

1. **CSS transforms and opacity transitions — selected by the user.** Sufficient for two panels exchanging places; no additional animation dependency. Requires deliberate focus and form mounting management.
2. **Motion library — considered.** More flexibility for complex choreography, but adds a dependency without a requirement that needs it.

## Visual design

Use the supplied video as the visual target: black page background, a restrained near-black form surface, small Beamly branding above a large serif heading, light body text, dark rounded inputs with subtle borders, a light rounded submit button, an outlined GitHub action, and a small mode-switch line below.

The existing home typography and background remain unchanged. Auth-specific styles must be scoped to the auth screen rather than changing shared theme tokens or broadly restyling shared input/button primitives.

Use the actual Paper Heatmap component from the already installed `@paper-design/shaders-react` dependency. The object is the supplied SVG processed by the shader, not a new 3D model or a looping video.

User-supplied shader settings:

```tsx
<Heatmap
  width={1280}
  height={720}
  image="https://shaders.paper.design/images/logos/diamond.svg"
  colors={["#a600ff6e", "#6200fff0", "#ffffff", "#33fff5", "#000000"]}
  colorBack="#000000"
  contour={0.12}
  angle={168}
  noise={0}
  innerGlow={0.5}
  outerGlow={0.5}
  speed={1}
  scale={0.75}
  rotation={44}
  offsetX={-0.5}
/>
```

The 1280-by-720 settings describe the reference canvas. The host must fit the responsive composition without creating page overflow; preserve the requested visual parameters, including `offsetX`, when arranging or scaling the outer host. Do not mirror the shader when it changes sides.

## Orchestrator proposals and implementation decisions

These are proposed defaults, not additional requirements previously stated by the user:

- Use a desktop layout starting at 768 CSS pixels; below that use the form-only layout. Re-check the media query on resize and clean up shader resources when switching to mobile.
- Use approximately 700 ms for the desktop panel exchange, with a smooth easing curve and a brief opacity transition when replacing form content. Forms must not overlap visibly or expose duplicate focusable controls during the exchange. Rapid repeated toggles must settle into a consistent mode and side.
- Respect `prefers-reduced-motion`: disable panel travel and shader motion (`speed=0`).
- If WebGL2 or the image cannot load, retain a static decorative approximation and a fully usable form. Keep rendering safe for server rendering and hydration.
- Hide the site's global header on `/auth`, avoiding an extra login button above the reference composition.
- Keep `/login` as a compatibility redirect to `/auth`, preserving query parameters such as `error` and any fragment. Use replacement navigation so Back does not loop through the alias.
- Use existing fonts for form/body text and a system serif stack for the reference's heading/wordmark; do not add a font dependency. Exact sizes, spacing, and surface tones can be tuned against the video during visual review.
- Retain the reference's English headings and field/action labels. Use the user's specified Russian mode-switch wording: `Нет аккаунта? Зарегистрируйтесь` and `Уже есть аккаунт? Войти`. This does not translate other application screens.
- Preserve the current reset-on-switch behavior of the separate forms. Do not introduce new persistence for drafts or passwords.
- The existing password-recovery placeholder does not expand this task into password recovery; no new recovery flow or endpoint is authorized.

## Accessibility and lifecycle

- Keep labels correctly associated with their inputs; mode switches are buttons, and GitHub remains a real link.
- Keep visible focus indicators, pending/disabled submit states, field validation, and API errors.
- After a mode switch, keyboard focus must remain in a sensible place in the new form rather than being lost with the old switch button.
- Decorative artwork is hidden from assistive technology and never intercepts pointer events intended for the form.
- Keep at most one active shader instance. Release listeners, contexts, and animation resources when leaving the page or entering mobile layout.
- Preserve access-token storage in MobX memory and existing refresh-cookie behavior.

## Non-goals and constraints

- No visual redesign of `/`, meeting screens, or unrelated shared UI.
- No changes to room or participant rules in `docs/decisions.md`.
- No new auth provider, session architecture, API contract, dependency, password policy, recovery flow, or OAuth configuration.
- No new validation rules, hidden API calls, auto-created meetings, or changed post-auth destination.
- Preserve all pre-existing uncommitted changes. Workers may change only files explicitly listed in their contracts and may not commit.

## Acceptance and verification

- Visiting `/auth` starts with login; both mode switches work; successful authentication still returns to `/`.
- Desktop composition matches the reference and exchanges sides smoothly without restarting the shader.
- Mobile shows a usable centered form and creates no shader canvas.
- Pending states, server/field errors, and GitHub failure messages remain visible and usable.
- `/login?error=account_exists` reaches `/auth?error=account_exists`; application links target `/auth` directly.
- GitHub failures return to the new page; API endpoint paths and successful OAuth behavior remain unchanged.
- Home looks and behaves as before, with its authentication destinations updated.
- Frontend typecheck, frontend build, and existing frontend tests pass. Run backend typecheck, build, lint, and existing unit tests for the redirect change. Do not change unrelated failing tests to force a pass.
- Inspect desktop login and registration, mobile login and registration, the exchange animation, reduced-motion behavior, and the static fallback. Use isolated route/controller regression tests where they cover observable behavior without requiring a new test dependency. Do not add tests that merely assert visual class names or duplicate implementation details.

## Implementation record

Completed under the approved implementation plan at `../plans/2026-11-30-auth-page-redesign.md`. That document records validation evidence and limits. Changes are uncommitted.
