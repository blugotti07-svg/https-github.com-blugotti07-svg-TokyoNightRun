# Security policy

## Reporting a vulnerability

Please do not publish exploit details, credentials, private keys, personal data, or an unpatched vulnerability in a public issue.

Use GitHub's private vulnerability reporting feature for this repository if it is enabled. Otherwise contact the repository owner privately through a verified GitHub contact channel. Include the affected commit, impact, reproducible steps, and any safe proof-of-concept. Do not include live secrets or user data.

## Project security practices

- Keep GitHub Actions permissions minimal and avoid exposing secrets to untrusted pull-request code.
- Review dependency update pull requests and investigate high/critical audit findings before release.
- Never commit API keys, signing keys, passwords, keystores, provisioning profiles, or production credentials.
- Rotate any credential that may have been exposed; deleting it from the latest commit is not sufficient.
- Review unexpected workflow, branch, release, and dependency changes before merging.
- Preserve known-good commits and verified backups before risky migrations or large asset changes.
