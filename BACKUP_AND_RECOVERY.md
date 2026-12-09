# Repository backup and recovery plan

## Recovery layers

1. **Git history:** commits are the primary change history. Keep work in small, descriptive commits.
2. **Pre-change restore point:** `backup/pre-hardening-20261208` preserves the repository state before these resilience changes.
3. **Automated backup artifact:** `.github/workflows/repository-backup.yml` runs weekly and on demand. It creates a full Git bundle (all fetched branches and tags), verifies the bundle, creates a source snapshot, and uploads checksummed artifacts for 90 days.
4. **Independent mirror:** for protection against loss or compromise of this GitHub account, configure a second private repository under a separately secured account or organization and mirror all branches and tags to it. This is intentionally not automated here because no second destination or credentials have been provided. Store mirror credentials as narrowly scoped Actions secrets; never place tokens in source code.

## Restore from a Git bundle

Download the backup artifact from the Actions run, verify checksums, then:

```bash
sha256sum -c SHA256SUMS
git clone tokyo-night-run.bundle TokyoNightRun-recovered
cd TokyoNightRun-recovered
git branch -a
git log --oneline --decorate -20
```

The bundle restores Git objects and refs included at backup time. The source snapshot is a convenient file-level fallback, not a replacement for Git history.

## Incident response

- **Unexpected commit or branch change:** stop merging, preserve the suspicious commit SHA and workflow logs, compare against the last known-good backup, and restore from a reviewed commit. Do not force-push over evidence.
- **Compromised account/token:** revoke sessions and tokens, enable or verify passkeys/2FA, rotate affected secrets and signing credentials, inspect collaborators, deploy keys, webhooks, Actions workflows, releases, and branch rules.
- **Malicious dependency update:** stop releases, inspect lockfile and package provenance, revert the update, rotate any credentials exposed to the build, and rerun clean audits.
- **Bad release/deployment:** identify the last known-good commit and redeploy it after reviewing the diff and build artifacts.

## Repository settings to enable manually

The current automation connection can commit repository files and inspect public settings, but it cannot configure these security controls. In GitHub repository Settings, enable:

- Branch protection or a repository ruleset for `main`: require pull requests, require the build/security checks, block force pushes and branch deletion, and restrict bypass where practical.
- Secret scanning and push protection; enable private vulnerability reporting.
- Dependabot alerts and security updates.
- Require 2FA for every account with write access; remove unknown collaborators, deploy keys, and GitHub Apps.
- Protect release tags and keep production signing secrets out of repository files.

## Backup limitations

A backup artifact stored in this same GitHub account is useful against accidental deletion and bad commits, but it is not an independent disaster-recovery copy. Account takeover or repository-wide deletion could affect both the live repository and its Actions artifacts. A separately administered mirror or offline encrypted backup is still required for that threat.
