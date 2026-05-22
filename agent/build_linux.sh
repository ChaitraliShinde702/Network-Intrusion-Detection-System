#!/usr/bin/env bash
# Build the NIDS agent binary for Ubuntu / Debian Linux.
# Run this on the target Ubuntu host (or any glibc-compatible Linux).
# Produces: dist/nids-agent-linux-<arch>
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[-] python3 not found. Install via: sudo apt-get install python3 python3-venv python3-pip" >&2
  exit 1
fi

# Scapy needs libpcap headers for raw-packet capture on Linux.
if ! ldconfig -p 2>/dev/null | grep -q libpcap; then
  echo "[!] libpcap not detected. If sniffing fails, install with: sudo apt-get install libpcap-dev" >&2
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
mv dist/nids-agent "dist/nids-agent-linux-${ARCH}"
# Canonical name served by the backend download endpoint.
ln -sf "nids-agent-linux-${ARCH}" "dist/nids-agent-linux"

echo
echo "[+] Built: agent/dist/nids-agent-linux-${ARCH}"
echo "    Symlinked as: agent/dist/nids-agent-linux"
echo "    Run (sniffing needs root for raw sockets):"
echo "      sudo ./dist/nids-agent-linux-${ARCH} --url http://<server>:8080 --key <API_KEY>"
