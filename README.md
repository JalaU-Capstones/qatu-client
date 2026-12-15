# Qatu Marketplace Frontend Client

[![CI Status](https://github.com/JalaU-Capstones/qatu-client/actions/workflows/ci.yml/badge.svg)](https://github.com/JalaU-Capstones/qatu-client/actions/workflows/ci.yml)
[![CD Status](https://github.com/JalaU-Capstones/qatu-client/actions/workflows/cd.yml/badge.svg)](https://github.com/JalaU-Capstones/qatu-client/actions/workflows/cd.yml)

Frontend client for the Qatu Marketplace, a digital marketplace for buyers and sellers. Built as the capstone project for Jala University SD4.

## CI/CD and Image Publishing

- GitLab CI and GitHub Actions are mirrored and must maintain job/condition parity.
- Image creation and publication are allowed only for exact tags `vX.Y.Z`, `DEV-X.Y.Z`, or `LTS-X.Y.Z`.
- Branch builds and non-matching tags do not build or publish images.
- There is no manual image publish workflow. The tag version must match `package.json.version`.
- All CI jobs must pass before image publication or main-branch CD promotion. GitHub CD uses `workflow_run` after successful `main` CI; GitLab CD uses explicit `needs` dependencies.
- `deploy-dev` runs automatically after `push-image` on an exact `vX.Y.Z` tag. It recreates the Development client with Ansible (`client_recreate: always`, Recreate strategy) and validates `/healthz` plus `/config.js` after the container starts.
- `promote` runs on `main` after the Dev checks and copies `DEV-X.Y.Z` to `LTS-X.Y.Z` in GHCR and the GitLab Container Registry. Production consumes only LTS tags.
- `deploy-prod` runs on `main` after `promote`, on GitLab and GitHub. It starts the inactive client slot from `LTS-X.Y.Z`, checks `/healthz` and `/config.js`, and only then reloads `qatu-lb`. A failed check leaves the live slot in place. The previous slot stays up for `playbooks/deploy-prod-client-rollback.yml`.
- The published image reads public configuration from `/config.js` at runtime. Nginx serves that file with `Cache-Control: no-store`, so `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` can change without rebuilding the image.

## Commit Message Governance

- Commits must not contain `Co-authored-by:` trailers, regardless of the author identity.
- Enable the hook once per clone: `git config core.hooksPath .githooks`.
- The hook runs `scripts/check-commit-msg.sh`; both CI platforms run the same script in the `compile` job, so `git commit --no-verify` does not bypass enforcement.
- See [ADR-037: Commit Trailer Governance](https://github.com/JalaU-Capstones/grupo-2.wiki/blob/main/ADR-037-Commit-Trailer-Governance.md).

## Tech Stack

| Component          | Technology                                                    | ADR              |
| ------------------ | ------------------------------------------------------------- | ---------------- |
| Language           | HTML5, CSS3, Vanilla JavaScript (ES2022)                      | —                |
| Architecture       | MVVM across models, services, store, viewmodels, views, utils | —                |
| Authentication     | Supabase Auth with backend-issued HttpOnly cookie sessions    | ADR-003, ADR-012 |
| Locale and time    | UTC timestamps, profile/browser locale, IANA time zone        | ADR-030          |
| Build tool         | Vite                                                          | ADR-007          |
| CSS framework      | Bulma CSS                                                     | ADR-008          |
| Design tokens      | DTCG JSON, generated CSS via Style Dictionary                 | —                |
| Unit testing       | Jasmine browser runner                                        | ADR-006          |
| Browser automation | Puppeteer                                                     | —                |
| HTTP client        | Fetch API                                                     | —                |
| Linting            | ESLint                                                        | —                |
| Formatting         | Prettier                                                      | —                |

## Prerequisites

- Node.js v26.x
- pnpm v11.x

## Quick Start (local development)

1. Install Node.js v26.x and pnpm v11.x.
2. Run `make install` (or `pnpm install`).
3. Copy `.env.example` to `.env`. For local Supabase CLI development, set
   `VITE_SUPABASE_URL=http://localhost:54321` and its local anon key.
4. Set `DEPLOY_MODE=development`, then run `make dev` (or `pnpm dev`).

The local Vite server is available at `http://localhost:5173`.

## Authentication (Cookie-Based Session)

The frontend uses **HttpOnly cookies** for the session (ADR-012). There is **no JWT in localStorage or sessionStorage** — the token is invisible to JavaScript by design.

For the complete password-recovery UI, local Inbucket verification, callback
contract, and production Supabase delivery checklist, see
[`.docs/PASSWORD-RECOVERY.md`](.docs/PASSWORD-RECOVERY.md) and the API
repository's [recovery runbook](../api/.docs/PASSWORD-RECOVERY.md).

### How it works

1. `POST /v1/auth/login` and `POST /v1/auth/register` set three cookies:
   - `access_token` (HttpOnly, Secure in prod, SameSite=Strict, 1h TTL)
   - `refresh_token` (HttpOnly, Secure in prod, SameSite=Strict, 30d TTL)
   - `csrf_token` (readable, SameSite=Strict, 1h TTL) — for CSRF double-submit
2. Every request uses `credentials: 'include'` (`apiFetch` does this automatically).
3. Mutating requests (`POST`/`PATCH`/`PUT`/`DELETE`) attach `X-CSRF-Token` from the `csrf_token` cookie. Only the explicit auth allowlist is exempt (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/oauth/exchange`, `/auth/forgot-password`, `/auth/recovery/exchange`). `POST /auth/reset-password` **requires** the header.
4. On `401 REFRESH_REQUIRED`, `apiFetch` calls `POST /auth/refresh` once and retries the original request with fresh cookies. On failure, it clears the local state and emits `qatu:auth-expired`. `401`s from `/auth/recovery/exchange` and `/auth/reset-password` are surfaced as-is (never converted into `SESSION_EXPIRED`).
5. On boot, `AuthBootstrapService` calls `GET /v1/auth/me` to revalidate the session from the cookie. The header paints from the `sessionStorage` cache for optimistic UI.
6. `POST /v1/auth/logout` invalidates the session on the server and clears the cookies.

### Password recovery (ADR-022 / SP-35)

Recovery is fully backend-mediated. The SPA never stores recovery tokens in
`localStorage`, `sessionStorage`, `console.log`, or the address bar.

| Route (SPA)        | API endpoint                      | Purpose                                                                                                                                           |
| ------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/forgot-password` | `POST /v1/auth/forgot-password`   | Sends the recovery email. Always shows the same generic message, whether or not the address exists.                                               |
| `/reset-password`  | `POST /v1/auth/recovery/exchange` | Reads `token_hash` + `type=recovery` from the callback URL, scrubs the URL with `history.replaceState`, then verifies the credential server-side. |
| `/reset-password`  | `POST /v1/auth/reset-password`    | With the recovery session and `X-CSRF-Token`, sets the new password and clears all four cookies.                                                  |

Flow:

1. The login form's “¿Olvidaste tu contraseña?” link navigates to `/forgot-password`.
2. `ForgotPasswordViewModel` validates the email and calls the backend. The view always renders `Si el correo electrónico está registrado, recibirás un enlace para restablecer tu contraseña.` (also on `429`/network errors it shows an actionable message, never account state).
3. Supabase redirects to `${FRONTEND_URL}/reset-password?token_hash=…&type=recovery`. `ResetPasswordViewModel` extracts the credential, immediately replaces the URL with `/reset-password` and posts it once to the exchange endpoint.
4. A valid exchange sets `access_token`, `refresh_token`, `csrf_token` and `recovery_mode=1`. While `recovery_mode=1` is present, every authenticated endpoint except `POST /v1/auth/reset-password` returns `403 RECOVERY_SESSION_RESTRICTED`.
5. The form reuses the existing password policy (≥8 characters, uppercase, lowercase, number and special character), shows the strength meter and submits both passwords. On success it shows a confirmation and redirects to `/login`; the backend clears all four cookies, so the recovery session cannot be replayed.
6. Invalid, expired or already-used links show an “enlace inválido o expirado” state with a button back to `/forgot-password`.

`FRONTEND_URL` must be the canonical browser origin for each environment, and
`${FRONTEND_URL}/reset-password` must be in the Supabase **Redirect URLs**
allowlist. The backend never accepts a redirect target from request input.

### SameSite=Strict deployment requirement

The cookies use `SameSite=Strict`. This requires the frontend and API to share the **same site** (eTLD+1):

- Supported: `qatu.com` (FE) + `api.qatu.com` (BE)
- Supported: `qatu.app` (FE) + `qatu.app/api` (BE, reverse proxy)
- Supported: `localhost:5173` + `localhost:3000`
- Not supported: `qatu.vercel.app` + `qatu-api.onrender.com` (different sites; cookies are dropped)

If a cross-site deployment is required, change `sameSite` to `'none'` in the backend `cookieHelper.js` (HTTPS only). The CSRF defense via double-submit already covers that case.

### E2E verification

Run the full 6-scenario cookie-auth E2E against a live backend:

```bash
# Terminal 1: backend
cd ../api && pnpm dev

# Terminal 2: frontend
pnpm dev

# Terminal 3: E2E
pnpm test:e2e:auth
```

Scenarios covered: fresh visit, login → avatar, reload → persists, logout → cleared, cookie deletion → anonymous, sessionStorage clear + reload → rehydrate via `/me`.

Run the password-recovery security E2E (7 ADR-022 controls) against the same
backend. The script prints only PASS/FAIL/SKIP — never tokens, cookies, emails
or passwords:

```bash
# Controls that need no secrets:
pnpm test:e2e:recovery

# Full run: provide a fresh one-time recovery token plus the account email
E2E_RECOVERY_TOKEN_HASH=<fresh-token-hash> \
E2E_RECOVERY_EMAIL=<account-email> \
E2E_RECOVERY_NEW_PASSWORD='NewStrongPassword456!' \
E2E_EXPIRED_RECOVERY_TOKEN_HASH=<expired-token-hash> \
pnpm test:e2e:recovery
```

Environment:

| Variable                           | Required for        | Notes                                         |
| ---------------------------------- | ------------------- | --------------------------------------------- |
| `E2E_API_BASE_URL` (or `BASE_URL`) | all                 | Defaults to `http://localhost:3000`.          |
| `E2E_RECOVERY_TOKEN_HASH`          | controls 1, 3, 6, 7 | Fresh, single-use recovery credential.        |
| `E2E_RECOVERY_EMAIL`               | control 1           | Account that owns the token (printed masked). |
| `E2E_RECOVERY_NEW_PASSWORD`        | controls 1, 7       | Must satisfy the backend password policy.     |
| `E2E_EXPIRED_RECOVERY_TOKEN_HASH`  | control 2           | Expired/used credential.                      |

Controls: valid full flow, expired link (`401`), replayed link (`401`),
malformed callback (`400`/`401`), anti-enumeration (`200` identical),
CSRF/recovery-session restrictions (`403`), and cookie invalidation after the
password change.

See `.docs/ARCHITECTURE.md` §"Auth Flow (Cookie-Based)" and `.docs/TROUBLESHOOTING.md` §"Auth (Cookie-Based Session)" for details.

## Available Scripts

Run `make help` to see all available scripts.

## Project Structure

See [.docs/ARCHITECTURE.md](.docs/ARCHITECTURE.md) for details on the MVVM folder structure.

## Design System

The visual design system is documented in the Wiki and in `.docs/DESIGN-SYSTEM.md`. Design tokens are authored in Figma and exported as DTCG JSON.

### Regenerating Design Tokens

When tokens change in Figma:

1. Export the updated `tokens.json` from Figma.
2. Replace `src/views/styles/tokens/tokens.json`.
3. Run `pnpm tokens:build` to regenerate `tokens.css`.
4. Commit both `tokens.json` and `tokens.css`.

The Figma source: [Q-atu Design System](https://www.figma.com/design/CdDUOKZHnmoPbvgxMolUNE/Q-atu?node-id=9-1370&m=dev&t=Ybulw0EgYe4IZW5j-1)

## Deployment (development server / production)

Docker development uses `DEPLOY_MODE=development` and the local Supabase
development project. Start the API and client stacks:

```bash
cp .env.example .env
cd ../api && make docker-up-dev
cd ../client
make network
make up-dev
```

For production, set `DEPLOY_MODE=production` and use Supabase Cloud values in
the API and client configuration. The client image reads its public Vite
values from `/config.js` at container startup, not at build time, so
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL` can be
changed without rebuilding the image. The published SPA uses
`VITE_API_BASE_URL=/v1`; nginx routes that path to `qatu-api:3000` over
`qatu-net`. Nginx serves `/config.js` with `Cache-Control: no-store`.
Set `SUPABASE_STORAGE_HOST` to the hostname from the Supabase project URL
(hostname only, with no scheme, port, or path). The runtime image validates
this value and renders the storage proxy config at container startup, so the
upstream can be changed without rebuilding the image.

```bash
make network
make up-prod
```

See [`.docs/CONTAINERIZATION.md`](./.docs/CONTAINERIZATION.md) for Docker
prerequisites, networking, CI image publishing, and operational commands.

## Environment Variables Reference

| Variable                 | Purpose                                             | Development value          | Production value                |
| ------------------------ | --------------------------------------------------- | -------------------------- | ------------------------------- |
| `DEPLOY_MODE`            | Selects the documented deployment configuration     | `development`              | `production`                    |
| `VITE_API_BASE_URL`      | Browser-visible API base URL (runtime `/config.js`) | `http://localhost:3000/v1` | `/v1` (nginx proxy)             |
| `VITE_SUPABASE_URL`      | Supabase Auth URL (runtime `/config.js`)            | `http://localhost:54321`   | `https://<project>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Public Supabase anon key (runtime `/config.js`)     | Local project's anon key   | Cloud project's anon key        |
| `SUPABASE_STORAGE_HOST`  | Runtime Nginx storage-proxy hostname                | Not used                   | `<project-ref>.supabase.co`     |
| `CLIENT_DEV_PORT`        | Host port for the Docker Vite server                | `5173`                     | Not used                        |
| `CLIENT_PORT`            | Host port for the production edge proxy             | Optional                   | `80` or configured ingress port |

`VITE_*` settings are runtime values injected into `/config.js` when the
container starts. Change the container environment and restart it; no image
rebuild is required. `SUPABASE_STORAGE_HOST` is also runtime-only and can be
changed without rebuilding the image.

## Secrets & Security Notes

`VITE_SUPABASE_ANON_KEY` is public and is expected in the browser bundle.
Never put `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, database credentials, or
other backend secrets in client variables, build arguments, or the SPA image.
Production uses Supabase Cloud; Supabase CLI URLs are for local development
only.

## Troubleshooting

- **Nginx restarts on startup:** inspect `docker compose logs client`. The
  `/v1` upstream is `qatu-api` on `qatu-net`; confirm both containers join
  that network. The client no longer depends on `host.docker.internal`.
- **Supabase initialization fails in the browser:** set the runtime
  `VITE_SUPABASE_*` values and restart the container; no rebuild is required.
- **API calls fail after deployment:** confirm `/config.js` returns
  `VITE_API_BASE_URL=/v1` with `Cache-Control: no-store`, and the API health
  endpoint is healthy.
- **Image proxy container exits at startup:** set `SUPABASE_STORAGE_HOST` to
  the Supabase project hostname only (no `https://`, port, or path).

See [`.docs/TROUBLESHOOTING.md`](./.docs/TROUBLESHOOTING.md) for additional
client issues.

## Documentation

Detailed documentation is available in the `.docs/` directory:

- [Containerization](.docs/CONTAINERIZATION.md) — Docker multi-stage build, compose topology (dev/prod), nginx /v1 reverse proxy, deferred DNS, debugging, and CI/CD publishing.
- [Architecture](.docs/ARCHITECTURE.md) — MVVM pattern, components, folder structure, cross-cutting concerns, and testing strategy.
- [Profile Management](.docs/PROFILE-MANAGEMENT.md) — View and edit profile, upload avatar (US-04).
- [Auth & OAuth Setup](.docs/AUTH-OAUTH-SETUP.md) — Google/Supabase social login configuration: redirect URIs, Google Cloud Console origins, PKCE flow, and the zero-token audit.
- [Design System](.docs/DESIGN-SYSTEM.md) — Overview of design tokens, token build pipeline, Bulma overrides, fonts, and dark mode.
- [Troubleshooting](.docs/TROUBLESHOOTING.md) — Common issues with pnpm, Node.js, Vite, Bulma, Jasmine, Husky, ESLint, and Supabase.
- [Git Rules](.docs/GIT_RULES.md) — Branching strategy (GitFlow), commit message convention (Conventional Commits), merge request guidelines, and remote configuration.

## License

MIT

### CD variables and secrets

Set these in the CI provider. Do not commit real values.

| Name                                    | Status                    | Scope                                       | Purpose / format                                                                       |
| --------------------------------------- | ------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------- |
| `DEV_TARGET_HOST_IP`                    | Mandatory                 | GitHub variable / GitLab protected variable | Development target IP or hostname                                                      |
| `DEV_TARGET_SSH_USER`                   | Mandatory                 | GitHub variable / GitLab protected variable | Development SSH user                                                                   |
| `DEV_BASTION_HOST`                      | Mandatory                 | GitHub variable / GitLab protected variable | Development bastion hostname                                                           |
| `DEV_BASTION_USER`                      | Mandatory                 | GitHub variable / GitLab protected variable | Development bastion user                                                               |
| `DEV_PUBLIC_HOSTNAME`                   | Mandatory                 | GitHub variable / GitLab protected variable | Development public hostname                                                            |
| `DEV_VAULT_YML`                         | Mandatory                 | GitHub/GitLab secret or file variable       | Encrypted development Ansible Vault YAML                                               |
| `DEV_VAULT_PASSWORD`                    | Mandatory                 | GitHub/GitLab masked secret                 | Development Vault password                                                             |
| `DEV_TARGET_SSH_KEY`                    | Mandatory                 | GitHub/GitLab secret or file variable       | Development target PEM private key                                                     |
| `DEV_BASTION_SSH_KEY`                   | Mandatory                 | GitHub/GitLab secret or file variable       | Development bastion PEM private key                                                    |
| `GITLAB_IMAGE`                          | Mandatory (GitHub mirror) | GitHub variable                             | Target GitLab Container Registry path (`registry.gitlab.com/...`)                      |
| `GITLAB_REGISTRY`                       | Mandatory (GitHub mirror) | GitHub secret                               | GitLab Container Registry host (`registry.gitlab.com`)                                 |
| `GITLAB_REGISTRY_USER`                  | Mandatory (GitHub mirror) | GitHub secret                               | GitLab Container Registry deploy username                                              |
| `GITLAB_REGISTRY_PASSWORD`              | Mandatory (GitHub mirror) | GitHub masked secret                        | GitLab Container Registry deploy token or password                                     |
| `SONAR_HOST_URL`                        | Mandatory (CI)            | GitHub/GitLab secret or variable            | SonarQube server URL                                                                   |
| `SONAR_TOKEN`                           | Mandatory (CI)            | GitHub/GitLab masked secret                 | SonarQube authentication token                                                         |
| `DEV_CLIENT_IMAGE`                      | Optional                  | Development deploy                          | Explicit image, for example `ghcr.io/jalau-capstones/qatu-client:DEV-3.2.0`            |
| `DEV_CLIENT_IMAGE_VERSION`              | Optional                  | Development deploy                          | `DEV-X.Y.Z`; if set it must match `DEV_CLIENT_IMAGE`                                   |
| `CLIENT_INTERNAL_PORT`                  | Optional                  | Development deploy                          | Internal container port override for `qatu-client`                                     |
| `DEV_REGISTRY_REPOSITORY`               | Optional                  | Latest-tag lookup                           | Repository path; defaults to `ghcr.io/jalau-capstones/qatu-client`                     |
| `DEV_REGISTRY_HOST`                     | Optional                  | Latest-tag lookup                           | Registry host; defaults to `ghcr.io`                                                   |
| `DEV_REGISTRY_TOKEN`                    | Optional secret           | Latest-tag lookup                           | Registry credential for authenticated/rate-limited lookups                             |
| `DEV_FRONTEND_URL`                      | Optional                  | Development Ansible                         | Frontend URL override                                                                  |
| `DEV_API_URL`                           | Optional                  | Development Ansible                         | API URL override                                                                       |
| `DEV_CORS_ALLOWED_ORIGINS`              | Optional                  | Development Ansible                         | CORS allowlist override                                                                |
| `TRACKING_CLONE_TOKEN`                  | Optional                  | GitHub/GitLab secret / CI variable          | Optional private tracking repository checkout token                                    |
| `TRACKING_CLONE_USERNAME`               | Optional                  | GitHub/GitLab variable                      | Username paired with `TRACKING_CLONE_TOKEN`                                            |
| `TRACKING_REF`                          | Optional                  | Deploy scripts                              | Tracking branch; defaults to `main`                                                    |
| `TRACKING_REPO_URL`                     | Optional                  | Development deploy scripts                  | Defaults to `https://github.com/JalaU-Capstones/tracking.git`                          |
| `TRACKING_REPOSITORY`                   | Optional                  | Development deploy scripts                  | Tracking repository slug (`owner/repo`) override                                       |
| `PROD_TARGET_HOST_IP`                   | Mandatory for production  | GitHub variable / GitLab protected variable | Production target IP                                                                   |
| `PROD_TARGET_SSH_USER`                  | Mandatory for production  | GitHub variable / GitLab protected variable | Production SSH user                                                                    |
| `PROD_BASTION_HOST`                     | Mandatory for production  | GitHub variable / GitLab protected variable | Production bastion hostname                                                            |
| `PROD_BASTION_USER`                     | Mandatory for production  | GitHub variable / GitLab protected variable | Production bastion user                                                                |
| `PROD_PUBLIC_HOSTNAME`                  | Mandatory for production  | GitHub variable / GitLab protected variable | Production public hostname                                                             |
| `PROD_VAULT_YML`                        | Mandatory for production  | GitHub/GitLab secret or file variable       | Encrypted production Ansible Vault YAML                                                |
| `PROD_VAULT_PASSWORD`                   | Mandatory for production  | GitHub/GitLab masked secret                 | Production Vault password                                                              |
| `PROD_TARGET_SSH_KEY`                   | Mandatory for production  | GitHub secret, GitLab base64 env var        | Production target PEM. GitLab stores that PEM as one base64 line.                      |
| `PROD_BASTION_SSH_KEY`                  | Mandatory for production  | GitHub secret, GitLab base64 env var        | Production bastion PEM. GitLab stores that PEM as one base64 line.                     |
| `PROD_CLIENT_IMAGE`                     | Optional                  | Production deploy                           | Explicit `ghcr.io/jalau-capstones/qatu-client:LTS-X.Y.Z`. Defaults from `package.json` |
| `PROD_CLIENT_IMAGE_VERSION`             | Optional                  | Production deploy                           | `LTS-X.Y.Z`. Must match `package.json` when set                                        |
| `DEPLOY_FORCE`                          | Optional                  | Deploy script/playbook env                  | `true` forces a same-version cutover; default `false`                                  |
| `CLIENT_IMAGE` / `CLIENT_IMAGE_VERSION` | Optional alias            | Deploy script/playbook env                  | Aliases for `PROD_CLIENT_IMAGE*` production candidates                                 |
| `LTS_RESYNC`                            | Optional                  | GitHub/GitLab promote env                   | `true` permits repair of a matching release LTS tag; default `false`                   |

See [Production Blue/Green release and rollback](.docs/BLUE-GREEN-PRODUCTION.md)
for API/client slot behavior, dynamic LTS resolution, duplicate guards,
automated rollback, protected manual rollback, and troubleshooting.

### Workflow and script variable audit

These additional inputs are referenced directly by `.github/workflows/`,
`.gitlab-ci.yml`, or `scripts/`:

| Name                                                                                                                 | Type                            | Purpose / expected format                                                                |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| `PROD_TARGET_HOST_IP`, `PROD_TARGET_SSH_USER`, `PROD_BASTION_HOST`, `PROD_BASTION_USER`, `PROD_PUBLIC_HOSTNAME`      | Plain variables                 | Production SSH and public-host configuration.                                            |
| `PROD_FRONTEND_URL`, `PROD_API_URL`, `PROD_CORS_ALLOWED_ORIGINS`                                                     | Plain variables                 | Production runtime URL and CORS settings.                                                |
| `PROD_CLIENT_IMAGE`, `PROD_CLIENT_IMAGE_VERSION`                                                                     | Plain variables                 | Candidate image and matching `LTS-X.Y.Z` version.                                        |
| `PROD_VAULT_PASSWORD`, `PROD_VAULT_YML`, `PROD_TARGET_SSH_KEY`, `PROD_BASTION_SSH_KEY`                               | Secrets/file variables          | Production vault and SSH material; never print or commit.                                |
| `DEPLOY_FORCE`, `DEPLOYMENT_SHA`                                                                                     | Plain variables                 | Force defaults to `false`; optional provenance, while state records the resolved digest. |
| `MATRIX_BASE_URL`, `MATRIX_ROUTES`, `MATRIX_SKIP_AUTH_ROUTES`, `PUPPETEER_EXECUTABLE_PATH`                           | Plain test variables            | Visual-matrix base URL, route filters, auth skip flag (`1`), and browser path.           |
| `E2E_BASE_URL`, `E2E_API_BASE_URL`                                                                                   | Plain test variables            | Browser and API endpoints for `scripts/e2e-auth-cookies.mjs`.                            |
| `GHCR_TOKEN`, `GHCR_USERNAME`, `GITLAB_IMAGE`, `GITLAB_REGISTRY`, `GITLAB_REGISTRY_USER`, `GITLAB_REGISTRY_PASSWORD` | Plain/secret registry variables | Image lookup and GitLab mirror publication credentials.                                  |

All production GitHub variables are configured, including URL/CORS values and
the current client LTS image/version. Production vault and SSH values remain
provider secrets. GitLab jobs currently deploy only development.
