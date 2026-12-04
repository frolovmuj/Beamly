# Free test deployment

## Intent
Publish the existing meeting app for a few test calls using free Render compute, Neon PostgreSQL, and the existing LiveKit Cloud integration. The user accepted this provider combination and requested execution. Preserve all meeting and authentication rules.

## Deployment
Use one Render Free Docker web service. Run the existing Nest API on loopback port 3000 and the existing React Router SSR server on loopback port 3001. Caddy listens on Render's PORT (default 10000), forwards `/api` and `/api/*` without rewriting to the API, and forwards other paths to the frontend. Render terminates HTTPS. Build the frontend with an explicitly empty VITE_API_URL so API and OAuth requests use the same origin. This preserves current SameSite=Lax cookies without cross-site changes.

Use Node 24, Yarn 4.18.0, immutable lockfiles, and existing dependencies. Exclude credentials, local environments, dependencies, Git data, and build artifacts from the Docker context. Keep dev dependencies in the backend image because the installed Prisma Next CLI is needed to initialize the fresh Neon database; optimize image size later.

A small Node process supervisor derives FRONTEND_URL and GITHUB_CALLBACK_URL from RENDER_EXTERNAL_URL when unset, verifies required settings without printing their values, optionally initializes the database with Prisma's additive-only `db init`, then starts and supervises all three processes. Stop siblings on process failure or termination. Keep frontend child environment free of backend credentials. Do not initialize a local or existing database during verification.

Caddy trusts private upstream proxy ranges with strict right-to-left parsing and overwrites the forwarded client address with its parsed client IP. Nest trusts only its loopback proxy when explicitly configured by the deployment. Validate proxy behavior with the platform before claiming per-IP limits are verified online.

## Approaches
Two separate Render services preserve the current processes but share the 750-hour free allowance and require additional same-origin routing for cookies. A single Docker service retains SSR and avoids that complexity; this is the implementation choice. Changing the frontend to an SPA or adopting another hosting runtime would change application behavior unnecessarily.

## Resources and access
Only Free resources are authorized. Do not select paid plans or enter payment details. The user chose browser access instead of plugins. Account sign-in, terms acceptance, CAPTCHA, and new repository permissions may require user participation under the browser policy. Existing local credentials must never be printed or committed. Configure secrets only in the hosting dashboard, with any required browser confirmation at action time.

## Verification
Run existing builds, typechecks, backend lint, and test suites. Add meaningful startup/supervisor and proxy trust tests. Validate the Docker build and Caddy configuration when tools are available; explicitly report if unavailable. Before calling the deployment complete, confirm the public URL serves the app and API, schema exists, and sign-in/create/join work. A two-person media call requires two real clients.
