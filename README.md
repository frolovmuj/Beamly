<div align="center">

# Beamly

### A link. A conversation. Nothing in the way.

Browser-based video meetings with a speaker-focused layout, screen sharing, and realtime chat. Create a room, share the link, and let guests join without an account.

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![LiveKit](https://img.shields.io/badge/Powered_by-LiveKit-8B5CF6?style=flat-square)](https://livekit.io/)

[Features](#features) · [Getting started](#getting-started) · [Tech stack](#tech-stack) · [Deployment](#deployment)

<img src="docs/assets/beamly-demo.gif" alt="Beamly landing page with animated purple light rays and a Create meeting button" width="960" />

*An animated preview of the Beamly landing page, captured from the app.*

</div>

## Meet Beamly

Beamly keeps the meeting experience simple: a calm, dark interface, a large stage for the current speaker, and the controls you need within reach. The landing page sets the tone with animated purple light rays; inside a call, the focus stays on people and what they share.

Sign in to host a meeting. Everyone else can open your link, enter a display name, and join directly in their browser.

## Features

- **Invite by link** — create a meeting while signed in; guests join without registering.
- **Email and GitHub sign-in** — use an email/password account or connect a GitHub account.
- **Speaker-focused stage** — the active speaker takes the main area, with a short switching delay to avoid flicker and a side panel for other participants.
- **Screen sharing** — shared content takes priority on the stage, so presentations stay in view.
- **Local tile pinning** — expand a participant or screen share without changing anyone else's layout.
- **In-session chat** — exchange messages through LiveKit, with JPEG and PDF attachments up to 10 MiB per file. No persisted chat history.
- **Device controls** — toggle your microphone and camera, and select input devices from the control bar.
- **Optional microphone processing** — choose Krisp or DeepFilterNet in audio settings; both start off, and only one can be active at a time.
- **Responsive interface** — a dark meeting room with an adaptive participant rail and chat drawer, plus reduced-motion support on the landing page.

> Krisp availability depends on your LiveKit Cloud entitlement and browser support. DeepFilterNet loads its processing assets on demand. Audio suppression quality depends on the device and environment; it is not a guarantee of separating overlapping voices.

## How it works

1. **Create** — sign in and select **Создать встречу** (“Create meeting”).
2. **Invite** — copy the meeting link from the call controls and send it to your guests.
3. **Connect** — guests enter a display name; signed-in participants join under their account name.
4. **Collaborate** — talk, share your screen, and send messages or attachments without leaving the room.

Meetings currently support **up to 8 participants**. Links expire after **3 days**. Chat is live and in-memory: it is not a durable history and does not carry over to a new session.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, React Router 7, TypeScript, Vite, Tailwind CSS 4 |
| State & data | TanStack Query, Axios, MobX |
| UI & visuals | Base UI, Lucide, Paper Shaders |
| Backend | NestJS 12, Passport, JWT, bcrypt, Arctic for GitHub OAuth |
| Database | PostgreSQL, Prisma Next (`8.0.0-rc.11`) |
| Realtime media & chat | LiveKit Cloud, LiveKit React components and server SDK |
| Audio processing | Krisp, DeepFilterNet Web |
| Deployment | Docker, Caddy, Render, Neon |

The API handles authentication, meeting metadata, and room-token issuance. Browsers connect directly to **LiveKit Cloud** for media and realtime messaging. PostgreSQL stores users and meetings, not chat history.

Despite the repository's original name, the current app uses LiveKit Cloud, **not a standalone P2P transport**.

## Getting started

### Prerequisites

- **Node.js 24** and **Yarn 4.18.0** (the versions used by the deployment image).
- A **PostgreSQL** database dedicated to local development.
- A **LiveKit Cloud** project with its WebSocket URL, API key, and API secret.
- A **GitHub OAuth app** if you want to test GitHub sign-in.

### 1. Clone and install

```sh
git clone https://github.com/frolovmuj/LiveKit-demo-app.git
cd LiveKit-demo-app

corepack enable
corepack prepare yarn@4.18.0 --activate
yarn --cwd backend
yarn --cwd frontend
```

### 2. Configure the backend

```sh
cp backend/.env.example backend/.env
```

Fill in `backend/.env` using your own development credentials:

| Variable | Local development value |
| --- | --- |
| `DATABASE_URL` | Connection string for your development PostgreSQL database |
| `JWT_SECRET` | A strong, randomly generated secret |
| `FRONTEND_URL` | `http://localhost:5173` |
| `LIVEKIT_URL` | Your project's `wss://…livekit.cloud` URL |
| `LIVEKIT_API_KEY` | Your LiveKit API key — server-side only |
| `LIVEKIT_API_SECRET` | Your LiveKit API secret — server-side only |
| `GITHUB_CLIENT_ID` | Your GitHub OAuth app's client ID |
| `GITHUB_CLIENT_SECRET` | Your GitHub OAuth app's client secret |
| `GITHUB_CALLBACK_URL` | `http://localhost:3000/api/auth/github/callback` |

Keep the example's local defaults for `NODE_ENV`, `HOST`, and `PORT`. Configure the same callback URL in your GitHub OAuth app. GitHub credentials are needed for GitHub sign-in, not email/password sign-in.

The frontend defaults to `http://localhost:3000` for API requests. If your API runs elsewhere, set `VITE_API_URL` in `frontend/.env` to its origin, without the `/api` suffix.

> Never commit `.env` files or put LiveKit secrets, GitHub client secrets, or JWT secrets in frontend variables. Only the API issues room access tokens.

### 3. Initialize the database

For a **fresh development database**, run:

```sh
yarn --cwd backend contract:emit
yarn --cwd backend db:init
```

This project uses **Prisma Next**, not the classic Prisma Client workflow. Use the repository's contract and database commands rather than `prisma migrate dev`. Node 24's `DateTime` support is supplied by the app's `temporal-polyfill` integration.

### 4. Start the app

Run these in two terminals from the repository root:

```sh
# Terminal 1 — API at http://localhost:3000
yarn --cwd backend start:dev
```

```sh
# Terminal 2 — app at http://localhost:5173
yarn --cwd frontend dev
```

Open **http://localhost:5173**, create an account, and start a meeting. To try the guest flow, open the meeting link in a private window or another browser. Allow microphone and camera access when prompted. Remote deployments need HTTPS for browser media features; localhost is suitable for development.

## Development

Run all commands from the repository root.

| Task | Command |
| --- | --- |
| Build | `yarn --cwd backend build && yarn --cwd frontend build` |
| Backend typecheck | `yarn --cwd backend exec tsc --noEmit --incremental false` |
| Frontend typecheck | `yarn --cwd frontend typecheck` |
| Backend lint | `yarn --cwd backend lint` |
| Backend tests | `yarn --cwd backend test` |
| Frontend tests | `yarn --cwd frontend test` |
| Backend end-to-end tests | `yarn --cwd backend test:e2e` |
| Deployment supervisor tests | `node --test deploy/start.test.mjs` |

### Project structure

```text
.
├── frontend/          # React Router app, meeting UI, auth, and client state
├── backend/           # NestJS API, authentication, meetings, and Prisma contract
├── deploy/            # Caddy configuration and service supervisor
├── docs/              # Architecture decisions, specifications, and deployment guide
│   └── assets/        # README demo
├── Dockerfile         # Combined production image
└── render.yaml        # Render deployment blueprint
```

## Deployment

The repository includes a single-service deployment: **Caddy + NestJS + React Router SSR** in one Docker image, backed by **Neon PostgreSQL** and **LiveKit Cloud**. The frontend and API share an HTTPS origin, while media connects directly to LiveKit.

See the **[deployment guide](docs/deployment.md)** for environment variables, database initialization, OAuth callbacks, verification steps, and free-tier limitations. Free-tier services have usage limits and may sleep when idle.

## Project notes

Beamly is an early-stage meeting app. Recording, persisted chat history, standalone P2P calls, and AI participants are not part of the current implementation.

- [Architecture & room rules](docs/decisions.md)
- [Feature specifications](docs/specs/)
- [Deployment guide](docs/deployment.md)

No open-source license is currently included in this repository.
