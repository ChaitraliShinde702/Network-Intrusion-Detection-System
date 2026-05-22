#!/usr/bin/env bash
# Build the NIDS agent binary for macOS.
# Run this on a macOS host. Produces: dist/nids-agent-macos
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[-] python3 not found. Install via: brew install python" >&2
  exit 1
fi

python3 -m venv .venv-build
# shellcheck disable=SC1091
source .venv-build/bin/activate

pip install --upgrade pip
pip install -r requirements.txt
pip install pyinstaller

rm -rf build dist

pyinstaller nids_agent.spec

ARCH="$(uname -m)"
mv dist/nids-agent "dist/nids-agent-macos-${ARCH}"
# Canonical name served by the backend download endpoint.
ln -sf "nids-agent-macos-${ARCH}" "dist/nids-agent-macos"

echo
echo "[+] Built: agent/dist/nids-agent-macos-${ARCH}"
echo "    Symlinked as: agent/dist/nids-agent-macos"
echo "    Run:   ./dist/nids-agent-macos-${ARCH} --url http://localhost:8080 --key <API_KEY>"
