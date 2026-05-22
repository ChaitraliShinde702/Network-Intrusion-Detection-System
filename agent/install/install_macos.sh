#!/usr/bin/env bash
# Install the NIDS agent as a launchd daemon on macOS.
#
# Usage:
#   sudo ./install_macos.sh <path-to-binary> <server-url> <api-key> [iface]
#
# Example:
#   sudo ./install_macos.sh ~/Downloads/nids-agent-macos http://192.168.1.10 abc123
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
if [[ ! -x "$BINARY" ]]; then
  chmod +x "$BINARY" || { echo "[-] Cannot read $BINARY"; exit 3; }
fi

INSTALL_BIN=/usr/local/bin/nids-agent
INSTALL_ETC=/usr/local/etc/nids
PLIST=/Library/LaunchDaemons/com.nids.agent.plist
LOG_DIR=/var/log/nids

mkdir -p "$(dirname "$INSTALL_BIN")" "$INSTALL_ETC" "$LOG_DIR"

# 1) Place the binary
cp "$BINARY" "$INSTALL_BIN"
chmod 755 "$INSTALL_BIN"

# 2) Write the config the agent will read at startup
cat > "$INSTALL_ETC/nids-config.json" <<EOF
{
  "serverUrl": "$URL",
  "apiKey": "$KEY"$( [[ -n "$IFACE" ]] && printf ',\n  "iface": "%s"' "$IFACE" )
}
EOF
chmod 600 "$INSTALL_ETC/nids-config.json"

# 3) Write the launchd plist
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>           <string>com.nids.agent</string>
    <key>ProgramArguments</key>
    <array>
        <string>$INSTALL_BIN</string>
    </array>
    <key>EnvironmentVariables</key>
    <dict>
        <key>NIDS_CONFIG</key>  <string>$INSTALL_ETC/nids-config.json</string>
    </dict>
    <key>RunAtLoad</key>       <true/>
    <key>KeepAlive</key>       <true/>
    <key>StandardOutPath</key> <string>$LOG_DIR/agent.log</string>
    <key>StandardErrorPath</key><string>$LOG_DIR/agent.err</string>
</dict>
</plist>
EOF
chmod 644 "$PLIST"

# 4) Boot the daemon
launchctl bootout system "$PLIST" 2>/dev/null || true
launchctl bootstrap system "$PLIST"
launchctl enable system/com.nids.agent

echo "[+] NIDS agent installed and started."
echo "    Logs:    $LOG_DIR/agent.log"
echo "    Stop:    sudo launchctl bootout system $PLIST"
echo "    Status:  sudo launchctl print system/com.nids.agent"
