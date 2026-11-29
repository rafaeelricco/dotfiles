# VPS CI setup

GitHub Actions schedules these jobs; the dedicated `ci-dotfiles-isolated` runner executes them on `r1cco.com`. GitHub artifact storage and external deployment or package services remain separate.

The runner uses the unprivileged `runner` account inside the dedicated `ci-dotfiles-isolated` Incus guest. Its home, workspace and tool cache live under `/home/runner` in that guest. Register it with `--no-default-labels --labels r1cco-ci`. Only ordinary repository CI uses this label.

The host filters the guest's private bridge. Dotfiles CI can reach public HTTPS and cannot read the Nod environment file, write the production Docker socket or reach the host's private database. The validation workflow checks these properties from the job.

A root-owned job hook serializes CI across these runners and Nod, holding the slot until Runner.Worker exits after cleanup. Admission requires 6 GiB free disk. The per-repository memory limits and serialization are not a hard aggregate cap; monitor idle services, caches, and production headroom. Inspect and remove abandoned containers only through the relevant CI account's rootless socket.

For public repositories, require workflow approval for all external contributors and do not approve fork runs on this VPS. Workflow conditions reject fork PR code; trusted comment automation may inspect PR metadata before refusing an external head. Repository administrators must preserve these controls when changing workflows.

## Repository prerequisites and coverage

- macOS and Windows installer verification is disabled under the VPS-only policy. Linux verification remains; a green workflow does not establish macOS or Windows compatibility.
- The existing dotfiles-deploy runner and production deployment route are preserved.

## Verification and activation

Run applicable non-publishing checks on the migration branch, confirm `ci-dotfiles-isolated` in GitHub job details, and inspect completed results before merging this PR. Native macOS/Windows coverage and unsupported npm trusted publishing remain disabled where documented above. Release and production deployment jobs require deliberate activation; do not execute them merely to test runner registration.
