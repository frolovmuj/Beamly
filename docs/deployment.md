# Free test deployment

Run the app as one **Render Free web service**, with a **Neon Free PostgreSQL database** and the existing LiveKit Cloud project. The frontend and `/api` share one HTTPS origin, so the existing secure, SameSite=Lax refresh and OAuth cookies work without cross-site exceptions. Media connects directly to LiveKit Cloud.

## Source and build

Use the repository root as the Docker build context and the root `Dockerfile`. The older `frontend/Dockerfile` is not used by this deployment. The image uses Node 24, Yarn 4.18.0, immutable lockfiles, React Router SSR, Nest, and Caddy. The frontend is built with `VITE_API_URL=""`, not a localhost API URL.

`render.yaml` declares a Free service on `deploy/render-free`. Select that branch when deploying manually. Keep Root Directory empty and Dockerfile Path at `./Dockerfile`. Do not select a paid compute plan, disk, or paid pre-deploy command. Prefer Frankfurt for both Render and Neon.

## Environment

Configure these only in Render's environment settings:

| Variable | Value |
|---|---|
| `DATABASE_URL` | New Neon database's direct PostgreSQL connection string, including SSL parameters |
| `JWT_SECRET` | New random secret; the Blueprint generates it automatically |
| `LIVEKIT_URL` | Public `wss://…livekit.cloud` URL |
| `LIVEKIT_API_KEY` | Server-side LiveKit API key |
| `LIVEKIT_API_SECRET` | Server-side LiveKit API secret |
| `GITHUB_CLIENT_ID` | GitHub OAuth application's client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth application's client secret |
| `TELEGRAM_CLIENT_ID` | Telegram bot's Client ID from @BotFather (Login Widget → OpenID Connect) |
| `TELEGRAM_CLIENT_SECRET` | The matching Telegram Client Secret |
| `TELEGRAM_BOT_TOKEN` | The same bot's API Token from @BotFather; enables `/create`. Optional: without it the bot is disabled |
| `INITIALIZE_DATABASE` | `true` for the fresh test database; see initialization below |

The supervisor sets `NODE_ENV=production` and separate internal ports. It derives `FRONTEND_URL` from Render's `RENDER_EXTERNAL_URL`, `GITHUB_CALLBACK_URL` as `{FRONTEND_URL}/api/auth/github/callback`, and `TELEGRAM_CALLBACK_URL` as `{FRONTEND_URL}/api/auth/telegram/callback`. Optional explicit URLs must be HTTPS and use the same origin. Do not copy localhost URL settings from a local `.env`.

Never commit environment files or put secrets in frontend build variables, Docker arguments, or command-line arguments. The SSR child receives an environment allowlist without backend credentials. The Docker context excludes environment files and local credentials.

## Database initialization

In Neon, create a new project on the Free plan. From Connect, turn off Connection pooling and copy the direct PostgreSQL connection string with SSL enabled. Use a fresh database dedicated to this test deployment.

With `INITIALIZE_DATABASE=true`, the supervisor runs `yarn prisma db init --yes --quiet` before starting the API and frontend. This installed Prisma Next command creates missing structures additively, leaves compatible structures unchanged, and refuses destructive conflicts. It does not run `db update`, reset, or drop operations. Initialization runs again on each cold start while the flag remains true; disable the flag after the first successful initialization if desired.

The Telegram bot adds a nullable unique `User.telegram_user_id` column. If `INITIALIZE_DATABASE` was already disabled, re-enable it for one deployment (or apply the additive schema update in a safe environment) before relying on account linking. The column is nullable, so the migration does not rewrite or lose existing users.

The backend image retains Prisma's CLI dependencies and source contract to support this step. Do not change the live schema directly or initialize an existing production database for this test.

## GitHub OAuth

Set an allowed GitHub OAuth callback to the deployed HTTPS URL followed by `/api/auth/github/callback`. Keep the local callback too if the OAuth application's settings permit multiple callbacks. Verify the callback in GitHub before testing GitHub sign-in. Email/password sign-in can be verified independently.

## Telegram Login

Telegram sign-in uses Telegram's official OpenID Connect provider at `oauth.telegram.org`. In @BotFather, select the bot, open **Login Widget**, switch it to **OpenID Connect**, and register the redirect URI `{deployed HTTPS URL}/api/auth/telegram/callback` exactly as written. BotFather rejects `localhost`, so local verification needs a public HTTPS tunnel origin registered the same way. The supervisor derives `TELEGRAM_CALLBACK_URL` from the public origin; no extra URL configuration is needed on Render. Telegram sign-in creates an account without an email (`User.email` is nullable). `User.telegram_id` keeps the opaque OIDC `sub`; the numeric `id` claim is stored in `User.telegram_user_id` and is the same value the bot receives as `from.id`, so bot-created accounts link to the site account. Verify sign-in, reload with the refresh cookie, and that email/password and GitHub sign-ins still work.

## Telegram bot

The `/create` command uses the same bot as Telegram login but a different credential. In @BotFather open the bot and copy the **API Token** into `TELEGRAM_BOT_TOKEN`; this is not the OIDC Client Secret. Without the token the bot is disabled and the site is unaffected.

On a production boot the backend calls `getMe`, registers `{deployed HTTPS origin}/api/telegram/webhook` with Telegram, and publishes `/create`, `/help` and `/start` in the bot menu. The webhook secret is derived from `TELEGRAM_BOT_TOKEN`, so no separate webhook variable is needed; rotating the token re-registers it on the next restart. Only one deployed environment should use the same bot token, otherwise environments overwrite each other's webhook. Webhook registration is skipped outside `NODE_ENV=production`, so local development does not take over the production webhook; verify the bot on the deployed service.

In a private chat send `/create`. In groups send `/create@beamlyCall_bot`; Telegram's privacy mode only delivers commands addressed to the bot. The first use creates a Telegram-only account (email is null) keyed by `telegram_user_id`; a later Telegram sign-in on the site links that account. Creation is limited to 10 meetings per hour per Telegram user, and links live 3 days.

Verify after deploy: send `/start` or `/create`. A reply means the webhook is registered and the backend reached Telegram. The supervisor suppresses child stdout, so the backend's own registration log is not expected in Render logs; use Telegram's `getWebhookInfo` with the bot token if you need to inspect the registered URL. Open the returned link and join as a guest. If the bot is silent, check that `TELEGRAM_BOT_TOKEN` is set on the service, the token still matches BotFather, and the deployed origin is HTTPS.

## Verification

From the repository root:

```sh
node --test deploy/start.test.mjs
yarn --cwd backend lint
yarn --cwd backend test --runInBand
yarn --cwd backend exec tsc --noEmit --incremental false
yarn --cwd backend build
yarn --cwd frontend test
yarn --cwd frontend typecheck
VITE_API_URL="" yarn --cwd frontend build
```

Where Docker is available, also run `docker build -t beamly-test .`. Never pass production environment variables into the image build. The public `/api` endpoint is the Render process health check, not a database health check. Visit `/`, register/sign in, reload to check the refresh cookie, create a meeting, and open the meeting link in a second browser as a guest. Check microphone, camera, screen sharing, chat, and leaving with two real participants. Send `/create` to the bot in a private chat and `/create@beamlyCall_bot` in a group, open each returned link, and confirm that a later Telegram sign-in reaches the same account.

The loopback-only Nest proxy setting works with Caddy's canonical forwarded client address. Verify the actual platform proxy chain before treating per-IP rate limiting as independently verified online.

## Free-tier behavior

Render Free sleeps after 15 minutes without inbound traffic and has a shared monthly allowance of 750 service hours. A cold start can take roughly a minute. A sleeping API's hourly meeting cleanup resumes with the process; token issuance must still reject expired meetings. Neon and LiveKit also have free usage limits. Keep all resources on Free and inspect their usage dashboards before broader testing.

Service process logs contain fixed supervisor lifecycle messages; child output is suppressed to avoid credential-bearing dependency diagnostics. If startup fails, check required settings and reproduce with non-secret test values locally.

References: [Render Free](https://render.com/docs/free), [Blueprint fields](https://render.com/docs/blueprint-spec), [Neon connections](https://neon.com/docs/connect/connect-from-any-app), [Neon pricing](https://neon.com/pricing), [LiveKit pricing](https://livekit.com/pricing), [GitHub OAuth app settings](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app).
