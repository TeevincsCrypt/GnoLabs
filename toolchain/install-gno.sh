#!/usr/bin/env bash
# Installs the Gno toolchain GnoStudio's execution adapter uses, pinned to the
# version the Onyx testnet (onyx-1) runs, and seeds the gno module cache with
# the packages deployed in Onyx's genesis so builds work offline.
#
#   toolchain/install-gno.sh [PREFIX]          default PREFIX: /opt/gno-onyx
#
# Environment overrides:
#   GNO_VERSION     gnolang/gno tag to build (default: v1.8.1-rc.1, Onyx's
#                   current version per misc/deployments/onyx.gno.land/UPGRADES.md)
#   GENESIS_TAG     tag holding the genesis package sources (default: chain/onyx)
#   GNO_REPO        git URL (default: https://github.com/gnolang/gno)
#
# Requires: git, Go (GOTOOLCHAIN=auto fetches the Go version gno needs).
set -euo pipefail

PREFIX="${1:-/opt/gno-onyx}"
GNO_VERSION="${GNO_VERSION:-v1.8.1-rc.1}"
GENESIS_TAG="${GENESIS_TAG:-chain/onyx}"
GNO_REPO="${GNO_REPO:-https://github.com/gnolang/gno}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export GOTOOLCHAIN=auto

mkdir -p "$PREFIX/bin"

if [ ! -d "$PREFIX/gnoroot/.git" ]; then
  echo "==> cloning gnolang/gno $GNO_VERSION"
  git clone --depth 1 --branch "$GNO_VERSION" "$GNO_REPO" "$PREFIX/gnoroot"
fi

echo "==> building gno, gnokey, gnodev"
# Stamp the tag into `gno version` so GnoStudio can show which toolchain runs.
LDFLAGS="-X github.com/gnolang/gno/tm2/pkg/version.Version=$GNO_VERSION"
( cd "$PREFIX/gnoroot/gnovm" && GOBIN="$PREFIX/bin" go install -ldflags "$LDFLAGS" ./cmd/gno )
( cd "$PREFIX/gnoroot/gno.land" && GOBIN="$PREFIX/bin" go install -ldflags "$LDFLAGS" ./cmd/gnokey )
( cd "$PREFIX/gnoroot/contribs/gnodev" && GOBIN="$PREFIX/bin" go install -ldflags "$LDFLAGS" . ) || \
  echo "warning: gnodev failed to build (optional)"

if [ ! -d "$PREFIX/genesis/.git" ]; then
  echo "==> cloning $GENESIS_TAG (genesis package sources)"
  git clone --depth 1 --branch "$GENESIS_TAG" "$GNO_REPO" "$PREFIX/genesis"
fi

echo "==> seeding the gno module cache"
mkdir -p "$PREFIX/gnoroot/misc/gnostudio-seed"
cp "$HERE/seed-modcache/main.go" "$PREFIX/gnoroot/misc/gnostudio-seed/main.go"
( cd "$PREFIX/gnoroot" && go run ./misc/gnostudio-seed \
    -examples "$PREFIX/genesis/examples" \
    -list "$HERE/onyx-genesis-packages.txt" )

cat <<MSG

Done. Configure GnoStudio with:

  GNOSTUDIO_EXEC_MODE=local
  GNO_BIN=$PREFIX/bin/gno
  GNOROOT=$PREFIX/gnoroot
  GNOKEY_BIN=$PREFIX/bin/gnokey

MSG
