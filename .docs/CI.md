# Continuous Integration and Delivery

The client maintains mirrored CI/CD in GitLab CI and GitHub Actions.

## Policy

- Only exact tags matching `vX.Y.Z`, `DEV-X.Y.Z`, or `LTS-X.Y.Z` may create or publish container images.
- Branches and non-matching tags never build or publish images.
- No manual publish workflow or `workflow_dispatch` publishing input exists.
- The tag version must match `package.json.version`.
- No CD job starts until every required CI job passes.
- GitHub CD runs only after a successful GitHub `CI` workflow for `main`.
- GitLab CD uses `needs` dependencies to make the CI-to-CD sequence explicit.

## Job parity

| GitLab CI                                    | GitHub Actions  |
| -------------------------------------------- | --------------- |
| `compile`                                    | `compile`       |
| `build`                                      | `build`         |
| `test`                                       | `test`          |
| `coverage`                                   | `coverage`      |
| `visual-matrix`                              | `visual-matrix` |
| `sonarqube-check` / `sonarqube-quality-gate` | `sonarqube`     |
| `build-image` / `push-image`                 | `publish-image` |
| `promote`                                    | `promote`       |
