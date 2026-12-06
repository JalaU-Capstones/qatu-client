# Script Reference

The scripts in this directory support browser tests, coverage collection, local TLS development, and preflight checks. They use the dependencies already declared by the client; no additional packages are needed.

## `coverage.mjs`

Instruments the frontend source with the configured Istanbul Vite plugin, runs the Jasmine browser specs in Chromium, receives the browser's coverage payload over a temporary loopback HTTP collector, and asks NYC to write the report.

### Usage

```bash
pnpm run test:coverage
# Equivalent direct invocation:
node scripts/coverage.mjs
```

There are no command-line flags or user-configurable environment variables. The script sets `VITE_COVERAGE=true` for its Vite configuration internally.

### Prerequisites and output

- Install the project dependencies and have the browser environment required by `jasmine-browser-runner` available.
- `coverage/lcov.info` contains the LCOV report. A text coverage summary is printed to the terminal.
- `.nyc_output/` stores NYC's intermediate coverage data while the report is generated.

The script removes and recreates `.nyc_output/`, `.coverage-tmp/`, and `coverage/` at startup. Existing contents in those generated directories are not preserved.

### Exit status

- `0` — browser specs completed and the report was generated.
- Nonzero — Vite instrumentation, browser tests, coverage collection, or report generation failed. Errors are surfaced to stderr.

## `promote-lts.sh`

Promotes the existing `DEV-<version>` manifest to `LTS-<version>` in the GitLab Container Registry and GHCR. It does not rebuild the image. When available, the GitLab `DEV-<version>` tag is the canonical source; GHCR is used only if that tag is unavailable. The registries may have different `DEV` digests when their build pipelines publish different platform sets; promotion does not assume those top-level digests are interchangeable.

The script treats a target as already promoted when its top-level digest exactly matches the source, or when it is a one-entry manifest list whose only child digest exactly matches the source. This handles the single-manifest wrapper emitted by older `buildx imagetools create` behavior without accepting a different image or a list containing additional platform manifests. New single-manifest promotions use `--prefer-index=false` to preserve the source digest.

Any other existing LTS digest is refused; there is no force override. `LTS_OUTAGE_NOTE` records an outage note but does not bypass digest checks.

### Required environment

`GITLAB_IMAGE`, `GITLAB_REGISTRY_USER`, `GITLAB_REGISTRY_PASSWORD`, `GHCR_USERNAME`, and `GHCR_TOKEN` are required. `VERSION`, `GITLAB_REGISTRY`, `GHCR_IMAGE`, and `LTS_OUTAGE_NOTE` are optional.

## `e2e-auth-cookies.mjs`

Runs six browser scenarios against an already-running frontend and API to verify the HttpOnly-cookie authentication lifecycle. It creates a uniquely named test account through the API; logout clears the browser session, but the account record remains in the backend.

### Usage

```bash
pnpm run test:e2e:auth
# Equivalent direct invocation:
node scripts/e2e-auth-cookies.mjs
```

### Environment variables

| Variable           | Purpose               | Default                 |
| ------------------ | --------------------- | ----------------------- |
| `E2E_BASE_URL`     | Frontend origin       | `http://localhost:5173` |
| `E2E_API_BASE_URL` | API origin (no `/v1`) | `http://localhost:3000` |

The script probes the frontend root and `${E2E_API_BASE_URL}/health` before opening the browser. Each probe has a five-second timeout; a 4xx response still confirms the service is reachable.

### Scenarios

1. Fresh anonymous visit: no session cookies/state and the login control is visible.
2. Login: avatar appears and session storage contains the v2 session shape without a token.
3. Reload: cached header state paints and `/v1/auth/me` rehydrates the session.
4. Logout: browser-visible CSRF cookie and session storage clear, and navigation reaches `/login`.
5. Session expiry: access and refresh cookies are removed, then reload returns the UI to anonymous state.
6. Rehydration: session storage is cleared while cookies remain; reload restores the avatar from `/v1/auth/me`.

### Exit codes

- `0` — all six scenarios pass and no browser page errors were recorded.
- `1` — an assertion, browser check, registration, or other scenario fails.
- `2` — the frontend or API preflight probe fails.

## `generate-dev-certs.sh`

Creates a self-signed development certificate and key in `nginx/certs/` for the local nginx configuration. It does not start nginx or any other service.

### Usage

```bash
./scripts/generate-dev-certs.sh
# Optionally supply the address to place in the certificate:
LAN_IP=<your-development-address> ./scripts/generate-dev-certs.sh
```

With no `LAN_IP`, the script attempts to detect a non-loopback local address and prompts if detection fails. It requires Bash, OpenSSL, and the system address-discovery utilities used by the script.

### Output and safety

- `nginx/certs/server.crt` — self-signed certificate, valid for 365 days.
- `nginx/certs/server.key` — development private key.

If both files already exist, the script leaves them untouched and exits successfully. The current script sets both files to mode `0644`; therefore the private key is readable by other local users. Use only in an isolated development environment, never for production or as a reusable credential. The generated pair must not be committed.

### Exit status

- `0` — files were generated, or the existing pair was left intact.
- Nonzero — address discovery/input, OpenSSL, or file operations failed. Missing address explicitly exits with status `1`.

## `preflight-e2e.sh`

Checks that expected services are already reachable before the Makefile E2E and visual-matrix targets run. It only probes endpoints; it does not start services.

### Usage

```bash
./scripts/preflight-e2e.sh [mode]
```

The optional positional `mode` defaults to `dev`.

| Mode          | Probes                                                 |
| ------------- | ------------------------------------------------------ |
| `dev`         | `http://localhost:5173/` and API `:3000/health`        |
| `prod`        | `http://localhost:8080/healthz` and API `:3000/health` |
| `dev-matrix`  | `http://localhost:5173/`                               |
| `prod-matrix` | `http://localhost:8080/healthz`                        |

Each probe uses `curl` with a three-second timeout. There are no flags or environment variables.

### Exit codes

- `0` — every probe required by the selected mode succeeded.
- `1` — an unknown mode was supplied or at least one endpoint was unreachable.

## `visual-matrix.mjs`

Uses Puppeteer to exercise route rendering and selected interactions across light/dark themes and desktop/tablet/mobile viewports. It records screenshots and a JSON result report. It expects the frontend to be running already; the matrix script itself does not start a frontend, API, or preview server. API calls used by the matrix are intercepted and answered with local fixtures, so an API service is not required.

### Usage

```bash
pnpm run test:matrix
# Run selected route names only:
MATRIX_ROUTES=seller-orders,orders pnpm run test:matrix
# Skip authenticated routes:
MATRIX_SKIP_AUTH_ROUTES=1 pnpm run test:matrix
# Explicitly select a browser; otherwise the script detects one automatically:
PUPPETEER_EXECUTABLE_PATH=/path/to/chrome pnpm run test:matrix
```

The script uses Puppeteer's downloaded Chrome when it is available. If it is not, it searches common Chrome/Chromium locations and the current `PATH`. To install Puppeteer's managed browser, run `pnpm exec puppeteer browsers install chrome`. `PUPPETEER_EXECUTABLE_PATH` takes precedence and must point to an executable.

### Environment variables

| Variable                    | Purpose                                                                        | Default                 |
| --------------------------- | ------------------------------------------------------------------------------ | ----------------------- |
| `MATRIX_BASE_URL`           | Frontend origin to test                                                        | `http://localhost:5173` |
| `MATRIX_SKIP_AUTH_ROUTES`   | Set to `1` to omit every authenticated route                                   | unset (run all routes)  |
| `MATRIX_ROUTES`             | Comma-separated route names to select                                          | unset (run all routes)  |
| `PUPPETEER_EXECUTABLE_PATH` | Explicit Chrome/Chromium executable path; takes precedence over auto-detection | unset (auto-detect)     |

### Routes and coverage

The default set has 26 routes. Each selected route runs with two themes (`light`, `dark`) and three viewport profiles (`desktop`, `tablet`, `mobile`), for six combinations per route and 156 combinations in the full matrix.

| Route name            | Path                                          | Session |
| --------------------- | --------------------------------------------- | ------- |
| `home`                | `/`                                           | Public  |
| `about`               | `/about`                                      | Public  |
| `login`               | `/login`                                      | Public  |
| `register`            | `/register`                                   | Public  |
| `catalog`             | `/products`                                   | Public  |
| `stores`              | `/stores`                                     | Public  |
| `categories`          | `/categories`                                 | Public  |
| `admin-categories`    | `/admin/categories`                           | Admin   |
| `product-detail`      | `/products/stainless-steel-kitchen-knife-set` | Public  |
| `cart`                | `/cart`                                       | Buyer   |
| `checkout`            | `/checkout`                                   | Buyer   |
| `order-confirmation`  | `/order-confirmation/ORD-00100042`            | Buyer   |
| `search`              | `/products?q=the`                             | Public  |
| `orders`              | `/orders`                                     | Buyer   |
| `order-detail`        | `/orders/ORD-00100001`                        | Buyer   |
| `profile`             | `/profile`                                    | Buyer   |
| `conversations`       | `/conversations`                              | Buyer   |
| `apply-seller`        | `/apply-seller`                               | Buyer   |
| `seller-orders`       | `/seller/orders`                              | Seller  |
| `seller-products`     | `/seller/products`                            | Seller  |
| `seller-product-new`  | `/seller/products/new`                        | Seller  |
| `seller-product-edit` | `/seller/products/p-draft-with-img/edit`      | Seller  |
| `admin-reports`       | `/admin/reports`                              | Admin   |
| `seller-applications` | `/admin/seller-applications`                  | Admin   |
| `admin-logs`          | `/admin/logs`                                 | Admin   |
| `reports`             | `/reports`                                    | Admin   |

Authenticated routes get a browser session and fixture responses for the APIs the matrix exercises. Routes are filtered by their names, not URL paths. `MATRIX_SKIP_AUTH_ROUTES=1` omits all routes marked authenticated; it does not bypass API requests made by public routes.

The `admin-logs` route also verifies its filter controls, audit summary, fixture-backed records, expandable change details, background coverage, and responsive filter/table behavior. Unit specs cover query filters, invalid date ranges, pagination, empty/error states, and admin-only access; shared route authorization and global no-overflow/theme checks remain covered once by the existing guards and visual matrix rather than duplicated for every admin page.

### Validation and output

For each route/theme/viewport combination, the script checks horizontal overflow, required route elements, product-image alt-text leakage, the selected theme, JavaScript page errors, and browser console errors. The cart route additionally exercises quantity changes, item removal, checkout navigation, and clearing the cart. The new seller-product route tests its draft phase and image-removal confirmation layout.

- Screenshots: `/tmp/qatu-matrix/{route}-{theme}-{viewport}.png`.
- Additional screenshots: draft and delete-confirmation states for `seller-product-new`.
- Machine-readable report: `/tmp/qatu-matrix/report.json`.

Screenshots use full-page capture. The report directory is created if absent; existing files are not cleaned by the script.

### Exit codes

- `0` — every selected combination passed.
- `1` — one or more combinations failed; failure details are printed and included in `report.json`.
