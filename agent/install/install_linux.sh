#!/usr/bin/env bash
# Install the NIDS agent as a systemd unit on Linux.
#
# Usage:
#   sudo ./install_linux.sh <path-to-binary> <server-url> <api-key> [iface]
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "[-] This installer requires sudo (raw-socket capture needs root)." >&2
  exit 1
fi

BINARY="${1:-}"
URL="${2:-}"
KEY="${3:-}"
IFACE="${4:-}"

if [[ -z "$BINARY" || -z "$URL" || -z "$KEY" ]]; then
  echo "Usage: sudo $0 <path-to-binary> <server-url> <api-key> [iface]" >&2
  exit 2
fi
if [[ ! -f "$BINARY" ]]; then
  echo "[-] Binary not found: $BINARY" >&2; exit 3
fi

INSTALL_BIN=/usr/local/bin/nids-agent
INSTALL_ETC=/etc/nids
UNIT=/etc/systemd/system/nids-agent.service

mkdir -p "$INSTALL_ETC"

cp "$BINARY" "$INSTALL_BIN"
chmod 755 "$INSTALL_BIN"

cat > "$INSTALL_ETC/nids-config.json" <<EOF
{
  "serverUrl": "$URL",
  "apiKey": "$KEY"$( [[ -n "$IFACE" ]] && printf ',\n  "iface": "%s"' "$IFACE" )
}
EOF
chmod 600 "$INSTALL_ETC/nids-config.json"

cat > "$UNIT" <<EOF
[Unit]
Description=NexusShield Agent — network packet capture and reporting
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
Environment=NIDS_CONFIG=$INSTALL_ETC/nids-config.json
ExecStart=$INSTALL_BIN
Restart=always
RestartSec=5
# Raw sockets require capabilities or root; running as root is simplest.
User=root
StandardOutput=append:/var/log/nids-agent.log
StandardError=append:/var/log/nids-agent.err

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable nids-agent.service
systemctl restart nids-agent.service

echo "[+] NIDS agent installed and started."
echo "    Status:    systemctl status nids-agent"
echo "    Logs:      journalctl -u nids-agent -f   (or /var/log/nids-agent.log)"
echo "    Stop:      sudo systemctl stop nids-agent"
echo "    Uninstall: sudo systemctl disable --now nids-agent && sudo rm $UNIT"
