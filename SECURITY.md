# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| v1.x.x (latest) | ✅ |
| < v1.0.0 | ❌ |

Security fixes are backported to the current major version only. We recommend always using the `@v1` float tag so you receive patches automatically.

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report them privately using [GitHub Security Advisories](https://github.com/cmdquality/tonic-ci-github-action/security/advisories/new). This ensures the vulnerability is disclosed responsibly and a fix can be prepared before it becomes public.

Include:
- A description of the vulnerability and its potential impact
- Steps to reproduce or a proof of concept
- The version of the action affected

**Response time:** We aim to acknowledge reports within 2 business days and provide a resolution timeline within 5 business days.

## Scope

This policy covers the `tonic-ci-github-action` repository. Vulnerabilities in the Tonic Suite platform itself should be reported to [security@commandquality.co.za](mailto:security@commandquality.co.za).

## Security Practices

- Pipeline credentials (`client-id`, `client-secret`) are never printed in logs or exposed in action outputs
- The action calls the Tonic CI Execution API directly — no third-party services receive your credentials
- Dependencies are scanned weekly via `npm audit` and updated automatically via Dependabot
