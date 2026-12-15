# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| v1.x.x (latest) | ✅ |
| < v1.0.0 | ❌ |

Security fixes are applied to the current major version only. We recommend always using the `@v1` float tag so you receive patches automatically.

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report them privately using [GitHub Security Advisories](https://github.com/cmdquality/tonic-ci-github-action/security/advisories/new). This keeps the vulnerability confidential while a fix is prepared and released.

Include in your report:
- A description of the vulnerability and its potential impact
- Steps to reproduce or a proof of concept
- The version of the action affected

**Response time:** We aim to acknowledge reports within 2 business days and provide a resolution timeline within 5 business days.

## Scope

This policy covers the `tonic-ci-github-action` repository only — the action code, its dependencies, and the workflow files in this repo.

Vulnerabilities in the Tonic Suite platform itself should be reported to [tonicsupport@commandquality.co.za](mailto:tonicsupport@commandquality.co.za).

## Security Practices

- Pipeline credentials (`client-id`, `client-secret`) are passed directly to the Tonic CI Execution API and are never printed in logs or exposed in action outputs
- The action calls the Tonic CI Execution API only — no third-party services receive your credentials
- Dependencies are audited weekly via a scheduled `npm audit --audit-level=high` workflow; any high or critical vulnerability also blocks every pull request via the same check in CI
- Actions in this repository's own workflows are pinned to commit SHAs to prevent supply-chain attacks from tag mutation
