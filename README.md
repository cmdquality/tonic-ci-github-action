# Tonic Suite CI — GitHub Action

[![CI](https://github.com/cmdquality/tonic-ci-github-action/actions/workflows/ci.yml/badge.svg)](https://github.com/cmdquality/tonic-ci-github-action/actions/workflows/ci.yml)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Tonic%20Suite%20CI-blue?logo=github)](https://github.com/marketplace/actions/tonic-suite-ci-github)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Trigger a [Tonic Suite](https://tonicsuite.io) automated test run directly from your GitHub Actions workflow. The action waits for the run to complete, annotates failed tests in the workflow summary, uploads a JUnit XML artifact, and either gates the release or reports results depending on your configuration.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Inputs](#inputs)
- [Outputs](#outputs)
- [Verdict Behaviour](#verdict-behaviour)
- [Usage Examples](#usage-examples)
  - [Full workflow with outputs](#full-workflow-with-outputs)
  - [Post-deployment pipeline](#post-deployment-pipeline-deploy-frequency-metric)
  - [Report-only mode](#report-only-mode-non-blocking)
  - [Manual trigger](#manual-trigger-workflow_dispatch)
- [Key Concepts](#key-concepts)
- [Configuration & Testing](#configuration--testing)
- [Contributing](#contributing)
- [License](#license)

---

## Prerequisites

> **Role requirement:** Only a **Division Admin** can create credentials in Tonic Suite and access usage metrics. If you do not have that role, ask your Division Admin to complete steps 1–2.

1. In Tonic Suite, open your division and go to **Build Access → Credentials**
2. Click **New credential**, follow the wizard, and copy the **client ID** and **client secret**
3. Add them to your GitHub repository as GitHub **Secrets**:
   - `TONIC_CLIENT_ID`
   - `TONIC_CLIENT_SECRET`
4. Navigate to the test suite or script you want to run in Tonic Suite, open its panel, and click **Copy** to copy its **run address ID** (`ra_…`)
5. Add it to your GitHub repository as a GitHub Actions **Variable** (not sensitive):
   - `TONIC_RUN_ADDRESS_ID`

> **Feedback time metrics:** The usage dashboard (accessible to Division Admins only) tracks time from commit to test results. To enable this, add `actions/checkout@v4` as a step _before_ this action — it reads the commit timestamp from your git history. Without a checkout, the feedback-time metric shows as N/A.

---

## Quick Start

```yaml
name: Tonic Suite Tests

on:
  push:
    branches: [main]
  pull_request:

jobs:
  tonic-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Tonic Suite tests
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          run-address-id: ${{ vars.TONIC_RUN_ADDRESS_ID }}
```

---

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `client-id` | Yes | — | Pipeline credential client ID. Store as a GitHub Secret (`TONIC_CLIENT_ID`). |
| `client-secret` | Yes | — | Pipeline credential client secret. Store as a GitHub Secret (`TONIC_CLIENT_SECRET`). |
| `run-address-id` | Yes | — | The run address ID (`ra_…`) that identifies which script or test suite to run. Save as a GitHub Actions variable (`TONIC_RUN_ADDRESS_ID`). |
| `mode` | No | `gate` | `gate` — FAIL verdict fails the job and blocks the release. `report-only` — job always succeeds; verdict is reported in outputs only. |
| `on-error` | No | `fail` | `fail` — ERROR verdict fails the job. `continue` — job succeeds and the error is logged as a warning. |
| `timeout-minutes` | No | `30` | Maximum minutes to wait before marking the run as `ERROR`. |
| `trigger` | No | — | Override the detected trigger type. Set to `post-deployment` to count this run in the deploy-frequency metric. When omitted, the trigger is auto-detected: `deployment` and `deployment_status` GitHub events are automatically classified as `post-deployment`. |
| `include-branch` | No | `false` | Set to `true` to include the branch name in run telemetry. Disabled by default — branch names may contain sensitive information such as ticket IDs or internal feature names. |

---

## Outputs

| Output | Description |
|---|---|
| `run-id` | The Tonic run ID — use this to find the run in the Tonic Suite UI. |
| `verdict` | `PASS`, `FAIL`, or `ERROR`. |
| `pass-rate` | Percentage of tests that passed, e.g. `"87.50"`. |
| `report-url` | Pre-signed download URL for the JUnit XML report. **Expires 15 minutes** after the run completes — download immediately in the same job. Use `tonic-url` if you need a permanent link. |
| `tonic-url` | Permanent link to the full run report in the Tonic Suite UI (login required). |

---

## Verdict Behaviour

| Verdict | `mode` | `on-error` | Job result |
|---|---|---|---|
| `PASS` | any | any | ✅ Succeeds |
| `FAIL` | `gate` | any | ❌ Fails — failed tests annotated in workflow summary |
| `FAIL` | `report-only` | any | ✅ Succeeds — failed tests logged as warnings |
| `ERROR` | any | `fail` | ❌ Fails |
| `ERROR` | any | `continue` | ✅ Succeeds — error logged as warning |
| `CANCELLED` | any | any | ❌ Fails |

---

## Usage Examples

### Full workflow with outputs

```yaml
name: Test

on:
  push:
    branches: [main]
  pull_request:

jobs:
  tonic-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Tonic Suite tests
        id: tonic
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          run-address-id: ${{ vars.TONIC_RUN_ADDRESS_ID }}
          mode: gate
          on-error: fail
          timeout-minutes: 45

      - name: Show results
        if: always()
        run: |
          echo "Verdict   — ${{ steps.tonic.outputs.verdict }}"
          echo "Pass rate — ${{ steps.tonic.outputs.pass-rate }}%"

      - name: Download JUnit report
        if: always()
        # report-url is a pre-signed URL valid for 15 minutes after the run completes.
        # Download it in the same job, immediately after this action, to avoid expiry.
        run: curl -o tonic-report.xml "${{ steps.tonic.outputs.report-url }}"
```

> **Note:** `report-url` expires **15 minutes** after the run completes. Always download the report in the same job, in a step immediately following this action. If you need the report in a later job or workflow, use `tonic-url` instead — that is a permanent link to the run in the Tonic Suite UI (login required).

### Post-deployment pipeline (deploy-frequency metric)

Run after a deployment job and have this run count toward your deploy-frequency metric automatically:

```yaml
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to production
        run: ./deploy.sh

  tonic-tests:
    needs: deploy
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Tonic Suite tests
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          run-address-id: ${{ vars.TONIC_RUN_ADDRESS_ID }}
          trigger: post-deployment
```

> Workflows triggered by `deployment` or `deployment_status` GitHub events have `trigger` auto-detected — you only need to set it manually when using a different event type.

### Report-only mode (non-blocking)

Useful when first integrating Tonic Suite or running alongside a release review process:

```yaml
      - name: Run Tonic Suite tests
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          run-address-id: ${{ vars.TONIC_RUN_ADDRESS_ID }}
          mode: report-only
```

### Manual trigger (`workflow_dispatch`)

Lets you run tests on demand from the GitHub Actions UI or the GitHub API — useful for ad-hoc checks, release sign-offs, or smoke tests triggered by a team member without a code push:

```yaml
name: Manual Tonic test run

on:
  workflow_dispatch:

jobs:
  tonic-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Tonic Suite tests
        id: tonic
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          run-address-id: ${{ vars.TONIC_RUN_ADDRESS_ID }}

      - name: Show results
        if: always()
        run: |
          echo "Verdict   — ${{ steps.tonic.outputs.verdict }}"
          echo "Pass rate — ${{ steps.tonic.outputs.pass-rate }}%"
          echo "Report    — ${{ steps.tonic.outputs.tonic-url }}"
```

> To trigger from the UI: go to **Actions → Manual Tonic test run → Run workflow**. To trigger via the API, use the [`workflow_dispatch` event endpoint](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).

You can also combine `workflow_dispatch` with other triggers — for example, to run on push *and* allow manual runs:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
```

---

## Key Concepts

**Run address (`run-address-id`)**
A run address is a saved target in Tonic Suite that points to a specific script or test suite in a specific environment. To find it, navigate to the test suite or script you want to run in Tonic Suite, open its panel, and click **Copy** to copy the run address ID (`ra_…`). The credential authenticates the request; the run address tells Tonic Suite what to execute.

**Quality gate (`mode: gate`)**
When `mode` is `gate`, a `FAIL` verdict fails the job and blocks the pipeline — preventing a broken release from going out. This is the default and recommended setting for production pipelines. Use `mode: report-only` to surface test results without blocking the job.

**Timeout (`timeout-minutes`)**
The action polls Tonic Suite until the run reaches a terminal state (`PASS`, `FAIL`, `ERROR`, or `CANCELLED`). If the run is still in progress after `timeout-minutes` minutes, the action stops polling, treats the run as `ERROR`, and applies your `on-error` setting. Default is 30 minutes.

**Deploy-frequency metric (`trigger`)**
Tonic Suite tracks how often tests run after a deployment. Set `trigger: post-deployment` on runs that follow a deployment job, or use a `deployment` / `deployment_status` GitHub event to have it auto-detected.

**Branch telemetry (`include-branch`)**
Branch names are not sent by default because they can contain sensitive information (ticket IDs, internal feature or team names). Set `include-branch: true` to opt in if your organisation's branch naming conventions allow it.

**Reading outputs (`${{ steps.<id>.outputs.<name> }}`)**
Outputs are available to any later step in the same job using standard GitHub Actions expression syntax. Give the action step an `id` (e.g. `id: tonic`) and reference its outputs as `steps.tonic.outputs.verdict`, `steps.tonic.outputs.pass-rate`, etc.

---

## Configuration & Testing

### Run the test suite locally

```bash
npm ci
npm run typecheck   # TypeScript type check
npm run lint        # ESLint
npm test            # Jest unit tests
npm run build       # Compile TypeScript → dist/index.js via ncc
```

All four must pass before opening a pull request. CI runs the same checks on every PR to `main`.

### Secrets and variables

| Name | Type | Description |
|---|---|---|
| `TONIC_CLIENT_ID` | Secret | Pipeline credential client ID |
| `TONIC_CLIENT_SECRET` | Secret | Pipeline credential client secret |
| `TONIC_RUN_ADDRESS_ID` | Variable | Run address ID (`ra_…`) — not sensitive, can be a variable |

---

## Security

- Never put credentials directly in your workflow YAML — always use [GitHub Secrets](https://docs.github.com/en/actions/security-guides/using-secrets-in-github-actions)
- Each pipeline credential in Tonic Suite can be scoped to specific projects and scripts, limiting what it can trigger
- Revoke a credential at any time from **Build Access → Credentials** in Tonic Suite — revoked credentials are rejected immediately
- Branch names are excluded from telemetry by default to avoid exposing internal naming conventions

---

## Contributing

This repository is maintained by the Tonic Suite team at [Command Quality](https://commandquality.co.za).

To report a bug or request a feature, open an issue on GitHub. To contribute a fix:

1. Fork the repository and create a branch from `main`
2. Make your changes and ensure all checks pass (`npm run typecheck && npm run lint && npm test && npm run build`)
3. Open a pull request against `main` with a clear description of the change

---

## License

[MIT](LICENSE)
