# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `0.2.3` (latest) | :white_check_mark: |
| `< 0.2.3` | :x: |

We recommend always running the latest release from npm:

```bash
npm install @dnuzi/baileys@latest
```

## Reporting a Vulnerability

If you discover a security vulnerability in `@dnuzi/baileys`, **please do not open a public issue**.

Instead, report it privately via one of the following channels:

- **GitHub Security Advisories:** [Report a vulnerability](https://github.com/dnuzi/baileys/security/advisories/new)
- **Email:** `danuz.dev@gmail.com`

Please include:
- A clear description of the vulnerability and its potential impact.
- Minimal reproduction steps or proof of concept.
- Affected version(s) and Node.js version.

We aim to acknowledge reports within **48 hours** and provide a fix or mitigation plan as quickly as possible.

## Best Practices for Users

- Never commit your WhatsApp auth session files (`./session`, `creds.json`, SQLite DB, or MongoDB URI) to Git.
- Rotate any API tokens, GitHub tokens, or npm tokens immediately if accidentally exposed.
- Keep Node.js updated to a supported LTS release (`>= 18`).
