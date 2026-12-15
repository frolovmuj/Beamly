# AGENTS.md

## Project

Web app for video meetings, built on top of **LiveKit**. Iteration 1 is a basic but working conference app: auth, create/join a meeting, and a room with a speaker-focused layout and a control bar.

Planned for later (do NOT build now): a P2P mode, and an AI agent that joins a room as a participant. Keep room/participant code clean so these can be added later, but do not design for them yet.

## Iteration 1 scope

### Auth
- Sign up / sign in with email.
- Sign in with a GitHub account.
- Use an established auth library or provider. Never hand-roll password hashing, sessions or OAuth.
- Access model: **creating a meeting requires being signed in; joining does not.** Anyone with the meeting link can join as a guest by entering a display name (no account needed). Signed-in users join under their account name. The Telegram bot creates a Telegram-only account on first use; that counts as signed in for bot-created meetings.

### Telegram bot
- `@beamlyCall_bot` (the bot used for Telegram login) accepts `/create` in private chats and `/create@beamlyCall_bot` in groups: it creates a meeting and replies with the link.
- First use auto-creates a Telegram account by numeric Telegram user id (`User.telegram_user_id`); OIDC sign-in links that account via the `id` claim. `User.telegram_id` stays the OIDC `sub`.
- Rate-limit bot creation (10 per hour per Telegram user); no chat history is stored.

### Home page
- "Create meeting" action (signed-in users only; guests are prompted to sign in): creates a room and takes the user into it.
- A small block where anyone (guest or signed-in) can paste a meeting link and join.

### Meeting room

Layout:
- The default speaker view shows the main tile and a side panel. The top-right picker switches between speaker and grid views. Expand individual tiles using their own controls.
- Every tile shows the participant's camera and microphone status, crossed out when off.
- When someone starts speaking, their tile becomes the main one. Avoid flicker when speakers alternate quickly (details are decided in the plan).

Local recording: the round record button in the bottom toolbar captures a browser-selected surface and downloads the recording on stop or leave. Never upload recordings.

Bottom control bar:
- Copy meeting link
- Microphone on/off
- Camera on/off
- Screen share on/off
- Local screen recording on/off
- Leave meeting
- Chat open/close

Device selection:
- Next to the microphone and camera buttons there is a small triangle (chevron). Clicking it opens a list of available devices (microphones / cameras) to choose from.

Chat:
- Realtime, in-session only. No database: messages are not persisted and are gone when the session ends.
- Prefer LiveKit's built-in realtime messaging; confirm this in the plan.

### Out of scope for iteration 1
Server-side recording, persisted chat history, P2P without LiveKit, AI agent participant, waiting room / meeting passwords, anything not listed above.

## Tech stack

- Frontend: React Router 7, React 19, TanStack Query, Axios, MobX, i18next + react-i18next (UI locales: English and Russian).
- Backend: NestJS 12, Prisma Next on Postgres, `@nestjs/jwt`, bcrypt, Arctic for GitHub OAuth.
- Meetings: LiveKit Cloud. The API issues room tokens with `livekit-server-sdk`. `@nestjs/throttler` limits creation and token issuance. `@nestjs/schedule` deletes expired meetings hourly.
- Prisma `DateTime` values need `temporal-polyfill` on Node 24.
- UI copy lives in `frontend/src/shared/i18n/locales/{en,ru}.json`. Never hardcode user-facing text, `aria-label`, `title`, placeholder, toast or validation copy. The locale is stored in the `beamly_locale` cookie and resolved on the server in the root loader.

Room rules are in `docs/decisions.md`. Do not reopen them without the user.

## Commands

Run from the repository root.

```
install: yarn --cwd backend && yarn --cwd frontend
dev: yarn --cwd backend start:dev
     yarn --cwd frontend dev
build: yarn --cwd backend build && yarn --cwd frontend build
typecheck: yarn --cwd backend exec tsc --noEmit --incremental false && yarn --cwd frontend typecheck
lint: yarn --cwd backend lint
test: yarn --cwd backend test
e2e: yarn --cwd backend test:e2e
```

## How we work

## Orchestration

### Roles
- **Orchestrator (main session):** architecture, slicing, contracts, review, final verification, the only one who talks to the user (in Russian).
- **Coder (a `worker` subagent):** implements one slice, writes its tests, runs its own checks, reports back. Makes no design decisions.

### Rules
1. Do not write or edit project code yourself. Delegate every code change to a `worker` subagent via `spawn_agent`, even when it looks faster to do it yourself.
   Exceptions: docs (`AGENTS.md`, `docs/`), config files, and fixes of 1-2 lines found during review.
2. Do not choose the subagent model yourself; it comes from the `[agents]` defaults in config.toml.
...

### Coder rules (for any spawned subagent)
If you were spawned with a contract, you are the coder. The orchestration rules above are not for you: implement the contract.
- Touch only the files listed in the contract. If you need another file, stop and ask.
- Do not change architecture, public interfaces or dependencies. Do not edit AGENTS.md or docs/decisions.md.
- Never modify a test just to make it pass; if a test looks wrong, report it.
- If a requirement is ambiguous, return a question instead of guessing.
- Run the checks listed in the contract, fix failures, and repeat until green.
- Do not commit. Do not start work outside the contract.
- Finish with a report: files changed; commands run with pass/fail; deviations from the contract and why; open questions.

## Security rules (hard)
- LiveKit API key/secret live only on the server, in environment variables. Never in client code, never committed. Commit `.env.example` only.
- LiveKit access tokens are generated server-side, and only after validating the request (the room exists; the caller is a signed-in user or a guest with a display name).
- Anyone with a meeting link can join, so room IDs must be long and unguessable (never sequential). Rate-limit room creation and token issuance.
- Never log secrets or tokens.
- Never expose raw user records or unauthenticated user creation over HTTP. Users are created only by the auth flows or the Telegram bot through `UsersService`; password hashes and provider ids never leave the server.

## Communication
- Reply to the user in Russian.
- Code, comments, identifiers, commit messages and docs in English.
- Commits: small, imperative mood, one logical change each.

## Maintaining this file
Keep it short. If you notice yourself repeating the same mistake or the user correcting the same thing twice, propose a new rule here instead of silently working around it.
