# Tonic Suite CI — GitHub Action

Run your [Tonic Suite](https://tonicsuite.io) automated tests directly from a GitHub Actions workflow. The action triggers a test run, waits for it to complete, annotates failed tests in the workflow summary, and fails the job if tests do not pass.

## Usage

```yaml
- name: Run Tonic tests
  uses: cmdquality/tonic-ci-github-action@v1
  with:
    client-id: ${{ secrets.TONIC_CLIENT_ID }}
    client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
    profile-id: 'your-profile-id'
```

## Prerequisites

Before adding this action to a workflow you need a **pipeline credential** and a **pipeline profile** set up in Tonic Suite:

1. In Tonic Suite, open your division and go to **CI/CD → Credentials**
2. Click **New credential**, follow the wizard, and copy the client ID and secret
3. Add them to your GitHub repository as secrets named `TONIC_CLIENT_ID` and `TONIC_CLIENT_SECRET`
4. Go to **CI/CD → Profiles**, create a profile, and copy the profile ID

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `client-id` | Yes | — | Tonic pipeline credential client ID (`TONIC_CLIENT_ID`) |
| `client-secret` | Yes | — | Tonic pipeline credential client secret (`TONIC_CLIENT_SECRET`) |
| `profile-id` | Yes | — | Pipeline profile ID — defines which test suites to run |
| `api-url` | No | `https://api.tonicsuite.io/v1.0` | Override for SIT or UAT environments |
| `timeout-minutes` | No | `30` | Maximum minutes to wait before marking the run as `ERROR` |

## Outputs

| Output | Description |
|---|---|
| `run-id` | The Tonic run ID — use this to find the run in the Tonic UI |
| `verdict` | `PASS`, `FAIL`, or `ERROR` |
| `report-url` | Presigned URL to the JUnit XML report (valid for 15 minutes) |

## Full example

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
      - name: Run Tonic Suite tests
        id: tonic
        uses: cmdquality/tonic-ci-github-action@v1
        with:
          client-id: ${{ secrets.TONIC_CLIENT_ID }}
          client-secret: ${{ secrets.TONIC_CLIENT_SECRET }}
          profile-id: 'prof-id-001'
          timeout-minutes: '45'

      - name: Show verdict
        if: always()
        run: echo "Verdict — ${{ steps.tonic.outputs.verdict }}"

      - name: Upload JUnit report
        if: always()
        run: curl -o tonic-report.xml "${{ steps.tonic.outputs.report-url }}"
```

## Verdict behaviour

| Verdict | Meaning | Job result |
|---|---|---|
| `PASS` | All test cases passed | Job succeeds |
| `FAIL` | One or more test cases failed | Job fails; failed tests annotated in the summary |
| `ERROR` | Platform, environment, or configuration error | Job fails; `errorSource` logged |

## Security

- Never put `TONIC_CLIENT_ID` or `TONIC_CLIENT_SECRET` directly in your workflow YAML — always use GitHub Secrets
- Each pipeline credential in Tonic Suite can be scoped to specific projects and scripts, limiting what it can trigger
- Revoke a credential at any time from **CI/CD → Credentials** in Tonic Suite — revoked credentials are rejected immediately on the next run attempt

## License

[MIT](LICENSE)
