# Tonic Suite CI — GitHub Action

[![CI](https://github.com/cmdquality/tonic-ci-github-action/actions/workflows/ci.yml/badge.svg)](https://github.com/cmdquality/tonic-ci-github-action/actions/workflows/ci.yml)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Tonic%20Suite%20CI-blue?logo=github)](https://github.com/marketplace/actions/tonic-suite-ci-github)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Trigger a [Tonic Suite](https://tonicsuite.io) automated test run directly from your GitHub Actions workflow. The action waits for the run to complete, annotates failed tests in the workflow summary, and either gates the release or reports results depending on your configuration.

---

## Quick Start

```yaml
- name: Run Tonic Suite tests
  uses: cmdquality/tonic-ci-github-action@v1
  with:
    client-id: ${{ secrets.TONIC_CLIENT_ID }}
    client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
    profile: 'your-profile-id'
```

---

## Prerequisites

> **Role requirement:** Only a **Division Admin** can create pipeline credentials in Tonic Suite. If you do not have that role, ask your Division Admin to complete steps 1–3 on your behalf.

1. In Tonic Suite, open your division and go to **CI/CD → Credentials**
2. Click **New credential**, follow the wizard, and copy the client ID and secret
3. Add them to your GitHub repository as secrets named `TONIC_CLIENT_ID` and `TONIC_CLIENT_SECRET`
4. Go to **CI/CD → Profiles**, create a profile, and copy the profile ID

> **Feedback time metrics:** The Tonic Suite usage dashboard tracks how long from your commit to test results (feedback time). To enable this, add `actions/checkout` as a step before this action — without a checkout, feedback time is unavailable and shown as N/A on the dashboard. The quick-start example below includes the checkout step.

---

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `client-id` | Yes | — | Pipeline credential client ID. Store as a GitHub Secret (`TONIC_CLIENT_ID`). |
| `client-secret` | Yes | — | Pipeline credential client secret. Store as a GitHub Secret (`TONIC_CLIENT_SECRET`). |
| `profile` | Yes | — | Pipeline profile ID — the saved configuration in Tonic Suite that defines which test suites, scripts, and environment to run. Not the same as the credential. |
| `mode` | No | `gate` | `gate` — FAIL verdict fails the job and blocks the release. `report-only` — job always succeeds; verdict is reported in outputs only. |
| `on-error` | No | `fail` | `fail` — ERROR verdict fails the job. `continue` — job succeeds and the error is logged as a warning. |
| `timeout-minutes` | No | `30` | Maximum minutes to wait before marking the run as `ERROR`. |

---

## Outputs

| Output | Description |
|---|---|
| `run-id` | The Tonic run ID — use this to find the run in the Tonic UI. |
| `verdict` | `PASS`, `FAIL`, or `ERROR`. |
| `pass-rate` | Percentage of tests that passed, e.g. `"87.50"`. |
| `report-url` | Time-limited download URL for the JUnit XML report (valid for 15 minutes after the run completes). |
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

---

## Key Concepts

**Pipeline profile (`profile`)**
A pipeline profile is a saved configuration in Tonic Suite that defines *what* to run: which test suites, automation scripts, and target environment. You create and manage profiles under **CI/CD → Profiles** in the Tonic Suite web app, then reference a profile by its ID here. This is separate from the credential — the credential authenticates the request, the profile tells Tonic Suite what to execute.

**Quality gate (`mode: gate`)**
When `mode` is set to `gate`, a `FAIL` verdict causes the job to fail and blocks the pipeline — preventing a broken release from going out. This is the default and recommended setting for production pipelines. Set `mode: report-only` if you want test results surfaced without blocking the job (useful when first integrating Tonic Suite or running in a non-blocking review workflow).

**Timeout (`timeout-minutes`)**
The action polls Tonic Suite until the run reaches a terminal state (`PASS`, `FAIL`, `ERROR`, or `CANCELLED`). If the run is still in progress after `timeout-minutes` minutes, the action stops waiting, treats it as an `ERROR`, and applies your `on-error` setting. The default is 30 minutes.

**Reading outputs in subsequent steps (`${{ steps.<id>.outputs.<name> }}`)**
Outputs set by this action (like `report-url` and `verdict`) are available to any later step in the same job using standard GitHub Actions expression syntax: `${{ steps.<your-step-id>.outputs.<output-name> }}`. In the example below, the step is given `id: tonic`, so its outputs are read as `steps.tonic.outputs.verdict`, `steps.tonic.outputs.pass-rate`, etc.

---

## Example — Full Workflow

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
          profile: 'prof-id-001'
          mode: 'gate'
          on-error: 'fail'
          timeout-minutes: '45'

      - name: Show results
        if: always()
        run: |
          echo "Verdict   — ${{ steps.tonic.outputs.verdict }}"
          echo "Pass rate — ${{ steps.tonic.outputs.pass-rate }}%"

      - name: Download JUnit report
        if: always()
        run: curl -o tonic-report.xml "${{ steps.tonic.outputs.report-url }}"
```

---

## Security

- Never put credentials directly in your workflow YAML — always use [GitHub Secrets](https://docs.github.com/en/actions/security-guides/using-secrets-in-github-actions)
- Each pipeline credential in Tonic Suite can be scoped to specific projects and scripts, limiting what it can trigger
- Revoke a credential at any time from **CI/CD → Credentials** in Tonic Suite — revoked credentials are rejected immediately

---

## License

[MIT](LICENSE)
