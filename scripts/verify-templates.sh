#!/usr/bin/env bash
# Runs the real Gno toolchain over every template: format check, lint
# (type-check) and tests. Uses GNO_BIN/GNOROOT if set.
set -euo pipefail
GNO="${GNO_BIN:-gno}"
cd "$(dirname "$0")/../templates"
status=0
for dir in */; do
  d="${dir%/}"
  printf '%-14s ' "$d"
  if ! (cd "$d" && "$GNO" fmt -diff . >/dev/null); then echo "FMT FAIL"; status=1; continue; fi
  if ! (cd "$d" && "$GNO" lint .); then echo "LINT FAIL"; status=1; continue; fi
  if ! out=$(cd "$d" && "$GNO" test . 2>&1); then echo "TEST FAIL"; echo "$out"; status=1; continue; fi
  echo "ok"
done
exit $status
