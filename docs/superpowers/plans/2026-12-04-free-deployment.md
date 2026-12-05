# Free Test Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare and publish the existing app on free Render and Neon resources.

**Architecture:** One Docker container runs Nest, React Router SSR, and Caddy on a shared public origin. A Node supervisor controls startup, optional additive schema initialization, and process lifetime. The existing LiveKit Cloud service transports media.

**Tech Stack:** Node 24, Yarn 4.18.0, Caddy 2, existing Nest/React Router/Prisma Next.

**Spec:** `docs/superpowers/specs/2026-12-04-free-deployment-design.md`

## Global Constraints

- Only Free resources are authorized.
- Preserve existing dependencies and meeting/authentication rules.
- Build the frontend with an explicitly empty VITE_API_URL.
- Never print, commit, or bake credentials into images.
- Do not initialize a local or existing database during verification.
- Do not commit implementation changes as a worker.

## Review Focus

- Missing configuration fails without exposing secrets.
- Subprocess failures stop all sibling services and produce a failing exit status.
- SIGTERM shuts down all children, including an in-flight database initialization.
- Forwarded client IPs are trusted only through the loopback proxy.
- Frontend assets and frontend process environment do not include backend secrets.

### Task 1: Deployment package and startup behavior

**Owner:** One worker; no concurrent implementation workers.

**Files:** Create root `Dockerfile`, `.dockerignore`, `render.yaml`, `deploy/Caddyfile`, `deploy/start.mjs`, `deploy/start.test.mjs`, `backend/src/proxy-config.ts`, `backend/src/proxy-config.spec.ts`. Modify `backend/src/main.ts`, `backend/.env.example`. No other files without approval from the orchestrator.

**Interfaces:** Supervisor runs from repository root; public PORT defaults to 10000; API uses 3000 and frontend 3001. Optional `INITIALIZE_DATABASE=true` runs `yarn prisma db init --yes --quiet` in backend before starting services. Enable loopback trust through `TRUST_PROXY=loopback`, absent by default for local development. Derive public URLs only from a valid HTTPS RENDER_EXTERNAL_URL or explicit FRONTEND_URL. Node supervisor uses built-ins only; exports helpers for tests and starts only when executed directly.

- [ ] Read spec, then write failing tests for environment derivation, required values with redacted errors, frontend environment isolation, initialization failure, child failure and termination. Use real tiny subprocesses for supervisor lifecycle checks where practical.
- [ ] Implement startup configuration and supervisor; fail closed on invalid public URL or required credentials (DATABASE_URL, JWT_SECRET, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET). Derive GitHub callback as `/api/auth/github/callback`. Do not log raw child errors or environments.
- [ ] Implement the Docker image using immutable Yarn installs, Node 24, both builds, runtime Caddy, existing SSR entry point, and correct Prisma contract assets. Do not pass runtime secrets into build stages.
- [ ] Implement Caddy routing and canonical forwarded IP configuration from the spec. Add proxy configuration tests with real Express requests to verify loopback trust, spoofed header prefix handling, and disabled-by-default trust.
- [ ] Add Render Blueprint with `plan: free`, Docker runtime, `/api` health check, generated JWT_SECRET, manual `sync: false` secrets, and INITIALIZE_DATABASE=true. Do not use paid-only preDeployCommand. Use runtime derivation for external URLs.
- [ ] Complete `.env.example` with all server variables and comments; retain empty secrets.
- [ ] Run `node --test deploy/start.test.mjs`, backend lint/test/typecheck/build, frontend test/typecheck/build with VITE_API_URL empty. Report exact commands and limitations, including unavailable Docker/Caddy.

### Task 2: Review, documentation and publish

**Owner:** Orchestrator; independent reviewer reads worker diff.

- [ ] Review changes and resolve concrete findings through the worker.
- [ ] Write `docs/deployment.md` with free resource setup, direct Neon SSL URL, additive initialization behavior, OAuth callback settings, deployment URL, and known free-tier sleep/cleanup limitations.
- [ ] Run final verification and inspect built assets for localhost fallback and secret leakage without printing secrets.
- [ ] Commit and push deployment branch after verification, within the user's publication request; preserve main.
- [ ] Use browser to create only free resources, configure environment, deploy branch, verify public URL and application behavior. Respect browser confirmation and takeover requirements.
