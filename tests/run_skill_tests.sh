#!/usr/bin/env bash
# Run every suite under skill/*/tests in a disposable virtual environment.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
venv="$(mktemp -d)"
trap 'rm -rf "${venv}"' EXIT
"${PYTHON:-python3}" -m venv "${venv}"
"${venv}/bin/python" -m pip install --quiet --disable-pip-version-check -r "${root}/tests/skill-requirements.txt"

ran=0
failed=()
for suite in "${root}"/skill/*/tests; do
  compgen -G "${suite}/test_*.py" >/dev/null || continue
  skill="$(dirname "${suite}")"
  echo "== $(basename "${skill}")"
  ran=$((ran + 1))
  (cd "${skill}" && "${venv}/bin/python" -m pytest -q -p no:cacheprovider tests) || failed+=("$(basename "${skill}")")
done

if ((ran == 0)); then
  echo "No skill test suites found." >&2
  exit 1
fi
if ((${#failed[@]})); then
  echo "Failed skill suites: ${failed[*]}" >&2
  exit 1
fi
