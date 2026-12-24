# Deployment

[Back to the README](../README.md) · [User setup](setup.md)

## Release flow

Every push to `main` starts [the release workflow](../.github/workflows/release.yml),
without path filters. Manual dispatch is restricted to `main`. The release ID is
the exact triggering commit SHA. The workflow builds one artifact, verifies that
same artifact on the Linux CI worker, then deploys it to the VPS.

Production runs use `dotfiles-production` concurrency with `queue: max` and
`cancel-in-progress: false`. GitHub can queue up to 100 pending runs. Deployment
metadata prevents a stale rerun from replacing a newer live release.

The bundle contains tracked runtime skills, companion metadata, lifecycle scripts,
shared instructions, and the profile/theme files needed by full Windows setup.
It excludes Git metadata, credentials, caches, and user installation state.
The Bash and PowerShell bootstrap templates and short launchers are pinned to
their matching release, so an installation does not mix files from different commits.

## VPS publishing

The repository's ordinary CI runner packages and verifies the release. The separate `pub-dotfiles-isolated` runner publishes it. Its host mount grants write access to `/var/www/r1cco.com/dotfiles`. Its workspace, tool cache, and network namespace belong to the guest.

Before mounting the public directory, the administrator installs the main-workflow guard and verifies it accepts `release.yml` on `main` for push and manual dispatch. The guard rejects other workflows and refs before job steps. Admitted jobs also acquire the shared VPS CI slot. Install the Nginx snippet under `/etc/nginx/snippets/dotfiles.conf`, run `nginx -t`, and reload Nginx.

Inspect the listener inside its guest with `incus exec pub-dotfiles-isolated -- systemctl status nod-ci-listener`. The runner and its mount are managed with the [VPS CI deployment scripts](https://github.com/rafaeelricco/nod/tree/main/scripts/ci/vps).

## Public files and routes

Each immutable directory under `/var/www/r1cco.com/dotfiles/releases/<sha>/`
contains:

- `VERSION` and `SHA256SUMS`.
- `dotfiles-<sha>.tar.gz` and `dotfiles-<sha>.zip`, each containing `dotfiles/`.
- `install.sh`, `install.ps1`, update aliases, and uninstall launchers.
- `skills/<name>` and `skills/<name>.ps1` for packaged skill directories.

`current` is an atomic symlink to the active release. Nginx serves:

| URL                         | Content                                  |
| --------------------------- | ---------------------------------------- |
| `/dotfiles/`                | Current entrypoints and release metadata |
| `/dotfiles/releases/<sha>/` | Immutable release files                  |
| `/skills/<name>`            | Release-pinned Bash skill launcher       |
| `/skills/<name>.ps1`        | Release-pinned PowerShell skill launcher |

Unknown skill URLs return 404 instead of the portfolio's HTML fallback. Current
entrypoints must not be cached as immutable; commit-addressed files can be.
The existing `/install.sh` and `/install.ps1` job-kit redirects remain independent.
No Nginx reload is needed when publishing a later release.

## Build and publication

Build a release locally for inspection using an exact commit ID:

```bash
python3 scripts/package_release.py --version "$(git rev-parse HEAD)" --output /tmp/dotfiles-release
```

During development the explicit runtime allowlist includes new nonignored runtime
files so they can be tested before a commit. CI builds from the exact clean
checkout. The builder rejects unsupported runtime file types and creates
deterministic archives and generated launchers.

The deployment helper validates the artifact and release identity, publishes a
complete immutable directory, and switches `current` only when ordering permits.
It checks the public metadata and launchers after activation, rolling back the
pointer if smoke checks fail. An existing release cannot be replaced with
different bytes. Historical releases stay available for pinned launchers.

The workflow invokes the helper on the VPS:

```bash
python3 scripts/deploy_release.py --release /path/to/downloaded-artifact --root /var/www/r1cco.com/dotfiles --run-number 123
```

The run number comes from GitHub Actions, not an arbitrary administrator counter.
Do not use this example to bypass ordering or verification.

## Verification

Run the affected suite from the checkout:

```bash
python3 -m unittest discover -s tests
```

If a skill changes, also run the skill suites. The script installs their packages
in a temporary virtual environment, so it needs network access and Python 3.10 or later:

```bash
bash tests/run_skill_tests.sh
```

The native workflow also sets `DOTFILES_TEST_RELEASE_DIR` to the built public
artifact so lifecycle tests exercise those exact archive bytes. Local PowerShell
checks can use `DOTFILES_TEST_PWSH` to select an isolated runtime. HTTP fixtures use
`DOTFILES_BASE_URL`; its production default is `https://r1cco.com/dotfiles`.
Tests use disposable homes and agent stubs, never the operator's installation.

### Installer checks

Choose the check that exercises the affected behavior. Each command runs from
the checkout in a disposable home.

| Behavior                            | Command                                                                                                               | Expected result                                                                                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install `create-pr` twice           | `python3 -m unittest discover -s tests -p test_installers.py -k create_pr_dependencies_and_repeat`                    | The selected skill and its companions resolve to the source. A second install adds no duplicate state records.                                       |
| Preview a selected install          | `python3 -m unittest discover -s tests -p test_installers.py -k dry_run_does_not_install`                             | Preview exits successfully. It creates no skill links, install state, or global instructions. If preview text changed, check that output separately. |
| Upgrade a cache with retired skills | `python3 -m unittest discover -s tests -p test_installers.py -k current_remote_installer_removes_retired_skill_links` | The release version becomes active. The retired links disappear and `verify` still resolves.                                                         |

For each check, confirm that the intended Bash or PowerShell case ran. Add
`-v` to see the case names and any skips. For the upgrade check, set
`DOTFILES_TEST_RELEASE_DIR` to the built artifact for the target under review.

After deployment, verify the public `VERSION`, the `verify` launcher, an unknown
skill's 404 response, and installation into a disposable user home. Recheck the
portfolio and existing job-kit installer redirects. Review all native CI results;
a passing macOS PowerShell check alone does not establish Windows Terminal behavior.

## Recovery

- Build or native-test failures leave production unchanged. Fix the failure and
  push another commit or rerun the failed current workflow.
- Publication validates staged files before activation. A failed public smoke
  check restores the previous `current` pointer and fails the workflow.
- A stale rerun may leave its immutable release available but cannot downgrade
  the current release. For an intentional code rollback, revert on `main` so a
  new verified release and run number are created.
- If Nginx configuration validation fails during one-time provisioning, restore
  the saved configuration before reloading. Later releases do not edit that config.
- If a job remains queued, inspect the repository's `pub-dotfiles-isolated` runner and
  its service. Do not redirect the job to another repository's runner.
- User bundle failures and legacy installation migration are covered in the
  [setup guide](setup.md#state-and-migration).
