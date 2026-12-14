# Production Blue/Green Release and Rollback

The client and API share one `qatu-lb` and stateful Blue/Green deployment
model. The client uses `qatu-client-blue` as canonical and `qatu-client-green`
as the staging candidate.

| Component             | Role                                  | Network/port                        |
| --------------------- | ------------------------------------- | ----------------------------------- |
| `qatu-client-blue`    | Canonical SPA slot                    | container port `8080`, `qatu-net`   |
| `qatu-client-green`   | Validated inactive/staging SPA slot   | container port `8080`, `qatu-net`   |
| `qatu-api-blue/green` | Canonical/API staging pair            | Blue `5000:3000`, Green `5001:3000` |
| `qatu-lb`             | Routes frontend and same-origin `/v1` | host `80`, `qatu-edge`, `qatu-net`  |

## Initial and upgrade deployments

An initial or cleared deployment establishes Blue as the baseline, starts
`qatu-client-blue`, verifies `/healthz` and `/config.js`, writes active state,
and points `qatu-lb` to Blue. This prevents a fresh `deploy.yml` run from
leaving a DNS/LB route pointed at a nonexistent container.

For an upgrade, the inactive slot is started and validated before the LB
reload. `/config.js` must return `200`, `Cache-Control: no-store`, the public
`window.APP_CONFIG` keys, and no backend secret patterns. Only after these
checks pass does the candidate become the active client slot.

## Candidate image selection

`PROD_CLIENT_IMAGE` / `PROD_CLIENT_IMAGE_VERSION` (aliases `CLIENT_IMAGE` /
`CLIENT_IMAGE_VERSION`) identify the candidate. If both are unset, the deploy
script queries GHCR and resolves the highest published
`LTS-X.Y.Z` client tag. Explicit values must be `LTS-X.Y.Z`, agree with the
image tag, and never use `latest`, `DEV-*`, or `v*`.

Before staging, if the candidate version equals active Blue and
`DEPLOY_FORCE` is not `true`, deployment fails rather than wasting an
redundant cutover.

## Validation and rollback

The inactive slot must pass `/healthz` and `/config.js`. The LB is then
reloaded to it and the previous slot/release metadata is retained for rollback.
The API smoke suite and frontend checks verify the final live state.

If validation or smoke fails, the deployment rolls back the API/client release
to retained previous metadata and fails the job. Protected manual rollback is
available through CLI, GitLab `rollback-prod`, and GitHub `Production Rollback`.

## Protected manual rollback

Run the API rollback playbook when rolling back API:

```bash
export ROLLBACK_AUTHORIZED=true
export ROLLBACK_OPERATOR="incident-owner"
export ROLLBACK_REASON="INC-123: frontend/client regression"
export TARGET_LTS_VERSION=""
bash -c '. ./scripts/load-env.sh && ansible-playbook \
  -i inventories/prod/hosts.yml playbooks/deploy-prod-api-rollback.yml \
  --vault-password-file ~/.vault-pass-qatu'
```

The client rollback playbook is:

```bash
bash -c '. ./scripts/load-env.sh && ansible-playbook \
  -i inventories/prod/hosts.yml playbooks/deploy-prod-client-rollback.yml \
  --vault-password-file ~/.vault-pass-qatu'
```

GitLab uses the protected `rollback-prod` job on `main`. GitHub uses
`Production Rollback` with confirmation, operator, reason, and optional target.
Database migrations are not reversed automatically.

## Troubleshooting

- `502 Bad Gateway`: verify `qatu-lb` is running, Blue state files exist, and
  `qatu-client-blue` or the intended active slot is on `qatu-net` and healthy.
- `/config.js` failure: inspect container startup output and runtime
  `VITE_*` values; `/config.js` must remain public-only and uncached.
- Smoke/timeout: run smoke from the production host, confirm public DNS and
  gateway forwarding, inspect Nginx upstreams, and use bounded retries.
- Duplicate guard: confirm active release metadata or set `DEPLOY_FORCE=true`
  only for an intentional redeploy.
