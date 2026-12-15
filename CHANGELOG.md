# Changelog

## v4.0.0 - 2026-12-15

### Added

- Added polished `/forgot-password` and `/reset-password` experiences with
  shared authentication-shell styling, responsive layouts, theme tokens,
  focus states, and secondary navigation back to login.

### Documentation

- Documented the password recovery UI contract, local Supabase/Mailpit setup,
  production email configuration, and the ADR-022/SP-35 release guidance.

### Verification

- Expanded component, callback-parameter, visual-matrix, authentication, and
  password-recovery end-to-end coverage, including local email capture.

## v3.2.2 - 2026-12-14

### CI/CD

- Added dynamic latest `LTS-X.Y.Z` client-image resolution, the same-version
  Blue/Green guard, `DEPLOY_FORCE` opt-in, and cold-start Blue routing.
- Documented API/client Blue/Green cutover, smoke verification, and protected rollback.
- Added explicit `LTS_RESYNC=true` promotion repair for stale matching release tags.

## v3.2.1 - 2026-12-13

### Added

- Production blue/green deployment for the client. After LTS promotion, GitLab CI and GitHub Actions start the inactive slot, check `/healthz` and `/config.js`, and switch `qatu-lb` only when those checks pass.

## v3.2.0 - 2026-12-13

### Added

- Automated Development deployment workflow (`deploy-dev`) using Ansible Recreate strategy across GitLab CI and GitHub Actions.
- Post-deploy runtime `/config.js` verification (`Cache-Control: no-store` and public-only keys), CI/CD variable documentation, and live workflow badges in `README.md`.
- Enforce commit-msg trailer governance hook and CI validation (`ADR-037`).

All notable changes to Qatu Client will be documented in this file.

## [3.1.1] - 2026-12-10

### CI/CD

- Enforced tag-only container image publishing for exact `vX.Y.Z`, `DEV-X.Y.Z`, and `LTS-X.Y.Z` tags.
- Removed branch image builds and manual publish workflows.
- Added strict sequential CI-to-CD gating so promotion runs only after complete CI success.
- Maintained Dual-CI parity between GitLab CI and GitHub Actions for jobs, triggers, and dependencies.

## v3.1.0 - 2026-12-06

### Improvements

- Made the Supabase Storage image proxy host configurable and validated at
  runtime, so the upstream can change without rebuilding the client image.

### Verification

- 2,815 unit specs passed.
- `pnpm lint`, `pnpm format:check`, and `pnpm build` passed.
- Nginx runtime-template rendering and production Compose validation passed.

## v3.0.0 - 2026-11-30

### New Features

- Added product and seller ratings, including eligibility checks for buyers with delivered orders, duplicate prevention, rating submission, and public ratings lists.
- Added a seller storefront at `/stores/@username` with seller information, top-rated products, and seller ratings.
- Added locale and timezone headers to API requests.

### Improvements

- Standardized seller-store product cards on the shared `ProductCard` component.
- Made store cards fully clickable and removed the "Visit store" overlay.
- Standardized rating-star sizing and styling across product cards.

### Fixes

- Resolved CORS errors that blocked ratings requests.
- Fixed cart requests that include timezone context.
- Extended the header background to remove the white gap across pages.

### Verification

- 2,810 unit specs passed.
- Visual matrix: 24/24 combinations passed for product detail, seller store, stores, and cart across light/dark themes and mobile/tablet/desktop viewports.
- `pnpm run build` completed successfully.

### Container Images

All v3.0.0 client images were published for `linux/amd64` only. The GHCR workflow's multi-architecture push failed with `permission_denied: write_package`; the tags below were published manually.

- `ghcr.io/jalau-capstones/qatu-client:v3.0.0`
- `ghcr.io/jalau-capstones/qatu-client:latest`
- `registry.gitlab.com/jala-university1/cohort-5/es.cssd-245.ga.t2.26.m2/sd/group-b/grupo-2/client:v3.0.0`
- `registry.gitlab.com/jala-university1/cohort-5/es.cssd-245.ga.t2.26.m2/sd/group-b/grupo-2/client:latest`
