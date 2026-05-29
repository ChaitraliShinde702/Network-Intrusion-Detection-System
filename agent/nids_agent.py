import argparse
import hashlib
import json
import os
import platform
import secrets
import shutil
import socket
import string
import sys
import time
import requests
import threading
import random
import queue

CONFIG_FILENAME = "nids-config.json"

def get_exe_directory():
    """Get the directory where the executable (or script) is located."""
    if getattr(sys, 'frozen', False):
        # Running as compiled .exe (PyInstaller)
        return os.path.dirname(sys.executable)
    else:
        # Running as script
        return os.path.dirname(os.path.abspath(__file__))

def candidate_config_paths():
    """Ordered list of locations to look for nids-config.json."""
    paths = []
    env = os.environ.get("NIDS_CONFIG")
    if env:
        paths.append(env)
    paths.append(os.path.join(get_exe_directory(), CONFIG_FILENAME))
    if sys.platform == "win32":
        program_data = os.environ.get("PROGRAMDATA", r"C:\ProgramData")
        paths.append(os.path.join(program_data, "NIDS Agent", CONFIG_FILENAME))
    else:
        paths.append(f"/etc/nids/{CONFIG_FILENAME}")
        paths.append(f"/usr/local/etc/nids/{CONFIG_FILENAME}")
    return paths


def load_config():
    """Try to load config from any of the candidate locations."""
    for config_path in candidate_config_paths():
        if not os.path.exists(config_path):
            continue
        try:
            with open(config_path, 'r') as f:
                config = json.load(f)
            print(f"[*] Loaded configuration from {config_path}", flush=True)
            return config
        except (json.JSONDecodeError, IOError) as e:
            print(f"[-] Failed to read config file at {config_path}: {e}", flush=True)
    return None


def default_config_write_path():
    """Best location to write a newly-paired config."""
    if sys.platform == "win32":
        program_data = os.environ.get("PROGRAMDATA", r"C:\ProgramData")
        return os.path.join(program_data, "NIDS Agent", CONFIG_FILENAME)
    if sys.platform == "darwin":
        return f"/usr/local/etc/nids/{CONFIG_FILENAME}"
    return f"/etc/nids/{CONFIG_FILENAME}"


# Letters that are unambiguous when read aloud / off a screen (no 0/O, 1/I/L).
_PAIR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def pair_with_server(server_url, poll_interval=3.0, ttl_seconds=600):
    """Run interactive device pairing.

    Prints a short code the user types into the dashboard. Polls the server
    until the user claims the code or the TTL expires; returns the resulting
    {serverUrl, apiKey} dict (or None on timeout / cancel).
    """
    server_url = server_url.rstrip('/')
    code = ''.join(secrets.choice(_PAIR_ALPHABET) for _ in range(8))
    device_secret = secrets.token_hex(32)
    hostname = socket.gethostname()
    os_name = f"{platform.system()} {platform.release()}"

    init_url = f"{server_url}/api/agent/pair/init"
    poll_url = f"{server_url}/api/agent/pair/poll"
    try:
        r = requests.post(init_url, json={
            "code": code,
            "deviceSecret": device_secret,
            "hostname": hostname,
            "os": os_name,
        }, timeout=10)
        if r.status_code != 200:
            print(f"[-] Pair init failed: HTTP {r.status_code} — {r.text}", flush=True)
            return None
    except requests.exceptions.RequestException as e:
        print(f"[-] Could not reach server at {server_url}: {e}", flush=True)
        return None

    print("=" * 56, flush=True)
    print("  NIDS Agent — Pair this device", flush=True)
    print("=" * 56, flush=True)
    print(f"  1. Open  {server_url}  and log in.", flush=True)
    print(f"  2. Go to Deploy Agent → Pair Device.", flush=True)
    print(f"  3. Enter this code (case-insensitive):", flush=True)
    print("", flush=True)
    print(f"      *****  {code}  *****", flush=True)
    print("", flush=True)
    print(f"  Waiting up to {ttl_seconds // 60} minutes for pairing...", flush=True)
    print("=" * 56, flush=True)

    deadline = time.time() + ttl_seconds
    while time.time() < deadline:
        try:
            r = requests.get(poll_url, params={"code": code, "secret": device_secret}, timeout=5)
            if r.status_code == 200:
                data = r.json()
                if data.get("status") == "claimed":
                    return {
                        "serverUrl": server_url,
                        "apiKey": data["apiKey"],
                        "username": data.get("username"),
                    }
            elif r.status_code == 404:
                print("[-] Pairing record expired on the server.", flush=True)
                return None
        except requests.exceptions.RequestException:
            pass  # transient — keep polling
        time.sleep(poll_interval)

    print("[-] Pairing timed out.", flush=True)
    return None


def current_os_query_param():
    """Map sys.platform to the value the backend's ?os= param accepts."""
    if sys.platform == "win32":
        return "windows"
    if sys.platform == "darwin":
        return "macos"
    return "linux"


def own_binary_path():
    """Absolute path to the running executable (PyInstaller frozen) or script."""
    if getattr(sys, "frozen", False):
        return os.path.abspath(sys.executable)
    return os.path.abspath(__file__)


def sha256_file(path):
    h = hashlib.sha256()
    try:
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return None


def check_for_update(server_url):
    """Return the server's version manifest dict, or None on error."""
    try:
        r = requests.get(
            f"{server_url.rstrip('/')}/api/agent/version",
            params={"os": current_os_query_param()},
            timeout=8,
        )
        if r.status_code == 200:
            return r.json()
    except requests.exceptions.RequestException:
        return None
    return None


def apply_update(server_url, manifest):
    """Download the new binary next to the current one and stage it for swap.

    Returns the path to the staged file on success, None on failure.
    Actual swap-and-restart is OS-specific:
      - Linux/macOS: rename, then os.execv into the new binary (in-place).
      - Windows: leave the .new file in place; the user / service manager
        restarts the agent and a tiny bootstrap renames it on next launch.
    """
    self_path = own_binary_path()
    download_url = manifest.get("downloadUrl")
    if not download_url:
        return None
    target = self_path + ".new"
    try:
        with requests.get(server_url.rstrip("/") + download_url, stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(target, "wb") as f:
                shutil.copyfileobj(r.raw, f)
    except (requests.exceptions.RequestException, OSError) as e:
        print(f"[-] Update download failed: {e}", flush=True)
        return None

    # Verify the download matches the advertised hash.
    expected = manifest.get("sha256")
    actual = sha256_file(target)
    if expected and actual and expected != actual:
        print(f"[-] Update hash mismatch (expected {expected[:12]}…, got {actual[:12]}…)", flush=True)
        try:
            os.remove(target)
        except OSError:
            pass
        return None

    try:
        os.chmod(target, 0o755)
    except (OSError, AttributeError):
        pass
    return target


def swap_and_restart(staged_path):
    """Replace the running binary with staged_path and re-exec.

    On Windows the running .exe is locked; we leave .new beside the original and
    rely on the service manager / wrapper to do the swap.
    """
    if not getattr(sys, "frozen", False):
        # Don't try to swap a script in dev — just announce.
        print(f"[*] New binary downloaded to {staged_path} (dev mode, no swap).", flush=True)
        return False
    self_path = own_binary_path()
    if sys.platform == "win32":
        print(f"[*] New binary staged at {staged_path}. Stop the NIDS Agent task; "
              f"the wrapper will replace the .exe on next start.", flush=True)
        return False
    try:
        os.replace(staged_path, self_path)
        print(f"[*] Restarting into updated binary at {self_path}", flush=True)
        os.execv(self_path, [self_path] + sys.argv[1:])
    except OSError as e:
        print(f"[-] Swap failed: {e}", flush=True)
        return False


def write_config(path, config):
    """Write the config file to disk, creating parent directories. Returns True on success."""
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            json.dump(config, f, indent=2)
        try:
            os.chmod(path, 0o600)
        except (OSError, AttributeError):
            pass  # Windows / read-only filesystem — best-effort
        return True
    except (OSError, PermissionError) as e:
        print(f"[-] Could not write config to {path}: {e}", flush=True)
        return False

# Standard Ethernet MTU (1500 payload + 14 header + 4 VLAN). Modern NICs use
# TSO/GRO and hand libpcap "virtual" packets of 60–80KB that are actually
# transmitted as multiple wire frames — clamp to wire size so the backend
# detection rules see truthful per-packet lengths.
WIRE_MAX_LENGTH = 1518


class NidsAgent:
    def __init__(self, server_url, api_key, synthetic=False, iface=None):
        self.server_url = server_url.rstrip('/')
        self.api_key = api_key
        self.synthetic = synthetic
        self.iface = iface
        self.packet_queue = queue.Queue()
        self.is_running = True
        self.blocked_ips = set()
        self.blocked_ips_lock = threading.Lock()
        
        # Batching settings
        self.max_batch_size = 50
        self.flush_interval = 1.0 # seconds
        self.last_flush_time = time.time()

        # Heartbeat settings
        self.heartbeat_interval = 5  # seconds

        # Update check settings (6 hours; first check 60s after launch).
        self.update_check_interval = 6 * 60 * 60
        self.update_check_initial_delay = 60

        # Start the sender thread
        self.sender_thread = threading.Thread(target=self._sender_loop)
        self.sender_thread.daemon = True
        self.sender_thread.start()

        # Start the heartbeat thread
        self.heartbeat_thread = threading.Thread(target=self._heartbeat_loop)
        self.heartbeat_thread.daemon = True
        self.heartbeat_thread.start()

        # Start the update-checker thread (only when running as a frozen binary —
        # in dev mode self-update is meaningless).
        if getattr(sys, "frozen", False):
            self.update_thread = threading.Thread(target=self._update_loop)
            self.update_thread.daemon = True
            self.update_thread.start()

        print(f"[*] NIDS Agent initialized. Target Server: {self.server_url}", flush=True)
        if self.synthetic:
            print("[*] SYNTHETIC MODE ENABLED. Real packet capture is bypassed.", flush=True)
        else:
            iface_label = self.iface if self.iface else "auto-detect"
            print(f"[*] Starting packet capture on interface: {iface_label}", flush=True)

    def _update_blocked_ips(self, blocked_ips_list):
        new_blocked = set(blocked_ips_list)
        with self.blocked_ips_lock:
            if new_blocked != self.blocked_ips:
                added = new_blocked - self.blocked_ips
                removed = self.blocked_ips - new_blocked
                if added:
                    print(f"[*] Local Firewall Rule Sync: BLOCKED IPs added: {list(added)}", flush=True)
                if removed:
                    print(f"[*] Local Firewall Rule Sync: BLOCKED IPs removed: {list(removed)}", flush=True)
                self.blocked_ips = new_blocked

    def _update_loop(self):
        """Periodically check the server's binary hash; download + restart on mismatch."""
        time.sleep(self.update_check_initial_delay)
        while self.is_running:
            manifest = check_for_update(self.server_url)
            if manifest:
                local = sha256_file(own_binary_path())
                remote = manifest.get("sha256")
                if local and remote and local != remote:
                    print(f"[↑] New agent version available "
                          f"({remote[:12]}… vs local {local[:12]}…). Downloading…",
                          flush=True)
                    staged = apply_update(self.server_url, manifest)
                    if staged:
                        swap_and_restart(staged)  # exits via execv on Linux/Mac
            time.sleep(self.update_check_interval)

    def _heartbeat_loop(self):
        """Periodically ping the server so the dashboard knows the agent is alive."""
        headers = {"X-API-Key": self.api_key, "Content-Type": "application/json"}
        while self.is_running:
            try:
                url = f"{self.server_url}/api/agent/heartbeat"
                response = requests.post(url, headers=headers, timeout=5)
                if response.status_code == 200:
                    print("[♥] Heartbeat sent.", flush=True)
                    data = response.json()
                    if "blockedIps" in data:
                        self._update_blocked_ips(data["blockedIps"])
                elif response.status_code == 401:
                    print("[-] Heartbeat failed: Invalid API key.", flush=True)
            except requests.exceptions.RequestException:
                print("[-] Heartbeat failed: Server unreachable.", flush=True)
            time.sleep(self.heartbeat_interval)

    def _packet_callback(self, packet):
        # We need to import scapy here to use its layers if we actually got a packet
        from scapy.all import IP, TCP, UDP, ICMP, Raw

        if not IP in packet:
            return

        ip_layer = packet[IP]

        # Check local IPS firewall block
        with self.blocked_ips_lock:
            is_blocked = ip_layer.src in self.blocked_ips or ip_layer.dst in self.blocked_ips
            blocked_ip = ip_layer.src if ip_layer.src in self.blocked_ips else ip_layer.dst
        
        if is_blocked:
            print(f"[🛡️ FIREWALL] Local packet dropped from/to blocked IP: {blocked_ip} (active local IPS block)", flush=True)
            return

        # Clamp length to wire-MTU — see WIRE_MAX_LENGTH note.
        length = min(len(packet), WIRE_MAX_LENGTH)
        ttl = int(ip_layer.ttl) if hasattr(ip_layer, "ttl") else None

        protocol = "OTHER"
        src_port = 0
        dst_port = 0
        tcp_flags = None
        payload_length = None

        if TCP in packet:
            protocol = "TCP"
            tcp = packet[TCP]
            src_port = tcp.sport
            dst_port = tcp.dport
            tcp_flags = self._format_tcp_flags(int(tcp.flags))
            payload_length = len(tcp.payload) if tcp.payload else 0
        elif UDP in packet:
            protocol = "UDP"
            udp = packet[UDP]
            src_port = udp.sport
            dst_port = udp.dport
            payload_length = len(udp.payload) if udp.payload else 0
        elif ICMP in packet:
            protocol = "ICMP"
            payload_length = len(packet[ICMP].payload) if packet[ICMP].payload else 0

        pkt_data = {
            "sourceIp": ip_layer.src,
            "destinationIp": ip_layer.dst,
            "sourcePort": src_port,
            "destinationPort": dst_port,
            "protocol": protocol,
            "length": length,
            "ttl": ttl,
            "tcpFlags": tcp_flags,
            "payloadLength": payload_length,
        }

        self.packet_queue.put(pkt_data)

    # TCP flag byte layout per RFC 9293. We emit a hyphen-joined mnemonic so the
    # backend can store and filter on it without re-parsing bits.
    _TCP_FLAG_MAP = (
        (0x01, "FIN"),
        (0x02, "SYN"),
        (0x04, "RST"),
        (0x08, "PSH"),
        (0x10, "ACK"),
        (0x20, "URG"),
        (0x40, "ECE"),
        (0x80, "CWR"),
    )

    @classmethod
    def _format_tcp_flags(cls, flag_byte):
        names = [name for mask, name in cls._TCP_FLAG_MAP if flag_byte & mask]
        return "-".join(names) if names else None

    def _sender_loop(self):
        batch = []
        headers = {"X-API-Key": self.api_key, "Content-Type": "application/json"}

        # When the backend is unreachable we keep the unsent batch and retry it
        # instead of dropping it. Bound the buffer so a prolonged outage can't
        # exhaust memory — oldest packets are dropped first (and we log it, never
        # silently). Also space out retries so we don't hammer a down server.
        max_buffer = max(self.max_batch_size * 20, 1000)
        send_failed = False
        retry_after = 0.0

        while self.is_running:
            try:
                # Try to get a packet from the queue, wait up to 0.1s
                pkt = self.packet_queue.get(timeout=0.1)
                batch.append(pkt)
            except queue.Empty:
                pass

            current_time = time.time()
            time_since_flush = current_time - self.last_flush_time

            # Flush if batch is full OR time interval reached and batch is not empty
            should_flush = (len(batch) >= self.max_batch_size
                            or (time_since_flush >= self.flush_interval and len(batch) > 0))

            # After a failure, wait until the backoff window passes before retrying.
            if should_flush and send_failed and current_time < retry_after:
                should_flush = False

            if should_flush:
                self.last_flush_time = current_time
                if self._send_batch(batch, headers):
                    batch = []
                    send_failed = False
                else:
                    # Keep the batch for the next attempt rather than dropping it.
                    send_failed = True
                    retry_after = current_time + self.flush_interval
                    if len(batch) > max_buffer:
                        dropped = len(batch) - max_buffer
                        batch = batch[-max_buffer:]
                        print(f"[-] Send buffer full ({max_buffer}) — dropped "
                              f"{dropped} oldest packet(s) after repeated failures.", flush=True)

    def _send_batch(self, batch, headers):
        """Send a batch of packets. Returns True if the batch is done with (sent
        successfully, or auth failed and we're shutting down), False if it should
        be retried (network error or transient server error)."""
        try:
            url = f"{self.server_url}/api/agent/packets"
            response = requests.post(url, json=batch, headers=headers, timeout=5)
            if response.status_code == 200:
                print(f"[+] Successfully sent batch of {len(batch)} packets.", flush=True)
                data = response.json()
                if "blockedIps" in data:
                    self._update_blocked_ips(data["blockedIps"])
                return True
            elif response.status_code == 401:
                print("[-] Error: Unauthorized. Please check your API key.", flush=True)
                self.is_running = False
                return True  # fatal — stop; no point retrying
            else:
                print(f"[-] Server returned status code: {response.status_code}. "
                      f"Will retry {len(batch)} packet(s).", flush=True)
                return False
        except requests.exceptions.RequestException as e:
            print(f"[-] Failed to send to server: {e}. "
                  f"Will retry {len(batch)} packet(s).", flush=True)
            return False

    def start(self):
        if self.synthetic:
            self._synthetic_traffic_loop()
            return
            
        try:
            from scapy.all import sniff
            # snaplen=WIRE_MAX_LENGTH truncates captured frames at the wire MTU
            # so coalesced TSO/GRO segments don't get reported as 60–80KB
            # "exfiltration" events to the backend.
            sniff_kwargs = {
                "prn": self._packet_callback,
                "store": 0,
                "snaplen": WIRE_MAX_LENGTH,
            }
            if self.iface:
                sniff_kwargs["iface"] = self.iface
            sniff(**sniff_kwargs)
        except RuntimeError as e:
            if "winpcap is not installed" in str(e).lower() or "libpcap" in str(e).lower():
                print("[-] Npcap/WinPcap not found. Falling back to SYNTHETIC packet generation for testing.", flush=True)
                self._synthetic_traffic_loop()
            else:
                raise e
        except KeyboardInterrupt:
            self._shutdown()

    def _synthetic_traffic_loop(self):
        protocols = ["TCP", "UDP", "ICMP", "HTTP"]
        try:
            while self.is_running:
                # Generate random IPs
                src_ip = f"192.168.1.{random.randint(2, 100)}"
                dst_ip = f"10.0.0.{random.randint(1, 254)}"
                
                # Normal vs Anomaly (same logic as Java SimulationService)
                if random.randint(0, 100) < 80:
                    protocol = random.choice(protocols)
                    src_port = random.randint(1024, 60000)
                    dst_port = random.randint(1, 1000)
                    length = random.randint(40, 1500)
                else:
                    anomaly_type = random.randint(0, 3)
                    if anomaly_type == 0:
                        protocol, dst_port, length = "TCP", 22, 800
                    elif anomaly_type == 1:
                        protocol, dst_port, length = "TCP", 443, 70000
                    elif anomaly_type == 2:
                        protocol, dst_port, length = "ICMP", 0, 1500
                    else:
                        protocol, dst_port, length = "TCP", 4444, 500  # Metasploit Reverse Shell
                    src_port = random.randint(1024, 60000)

                pkt_data = {
                    "sourceIp": src_ip,
                    "destinationIp": dst_ip,
                    "sourcePort": src_port,
                    "destinationPort": dst_port,
                    "protocol": protocol,
                    "length": length
                }
                
                # Check local IPS firewall block
                with self.blocked_ips_lock:
                    is_blocked = src_ip in self.blocked_ips or dst_ip in self.blocked_ips
                    blocked_ip = src_ip if src_ip in self.blocked_ips else dst_ip
                
                if is_blocked:
                    print(f"[🛡️ FIREWALL] Local packet dropped from/to blocked IP: {blocked_ip} (active local IPS block)", flush=True)
                else:
                    self.packet_queue.put(pkt_data)
                
                # Sleep to simulate network speed (e.g. 1 packet every 2 seconds)
                time.sleep(2)
                
        except KeyboardInterrupt:
            self._shutdown()
            
    def _shutdown(self):
        print("\n[*] Stopping NIDS Agent...", flush=True)
        self.is_running = False
        self.sender_thread.join()
        print("[*] Agent stopped.", flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NexusShield Python Network Agent")
    parser.add_argument("--url", required=False, help="NIDS Backend URL (e.g., http://localhost:8080)")
    parser.add_argument("--key", required=False, help="Your API Key from the dashboard")
    parser.add_argument("--synthetic", action="store_true", help="Use synthetic traffic generation")
    parser.add_argument("--iface", required=False, help="Network interface to sniff on (e.g. en0, eth0, Ethernet). Default: scapy auto-detect.")
    parser.add_argument("--list-interfaces", action="store_true", help="List available capture interfaces and exit.")
    parser.add_argument("--register", action="store_true",
                        help="Pair this device with a NIDS account via the dashboard. Requires --url.")
    parser.add_argument("--check-update", action="store_true",
                        help="Check the server for a newer agent build, download if found, then exit. Requires --url.")

    args = parser.parse_args()

    if args.list_interfaces:
        try:
            from scapy.all import get_if_list
            print("Available interfaces:")
            for name in get_if_list():
                print(f"  {name}")
        except Exception as e:
            print(f"[-] Could not list interfaces: {e}")
        sys.exit(0)

    server_url = args.url
    api_key = args.key
    synthetic = args.synthetic
    iface = args.iface

    if args.check_update:
        if not server_url:
            print("[-] --check-update requires --url <dashboard URL>", file=sys.stderr)
            sys.exit(2)
        manifest = check_for_update(server_url)
        if not manifest:
            print("[-] Could not reach version endpoint.")
            sys.exit(1)
        local = sha256_file(own_binary_path())
        remote = manifest.get("sha256")
        if local == remote:
            print(f"[*] Agent is up to date ({local[:12]}…).")
            sys.exit(0)
        print(f"[↑] Update available: local {local[:12] if local else '??'}… -> remote {remote[:12]}…")
        staged = apply_update(server_url, manifest)
        if not staged:
            sys.exit(3)
        if getattr(sys, "frozen", False):
            swap_and_restart(staged)
        else:
            print(f"[*] Downloaded to {staged} (dev mode; not swapping).")
        sys.exit(0)

    if args.register:
        if not server_url:
            print("[-] --register requires --url <dashboard URL>", file=sys.stderr)
            sys.exit(2)
        result = pair_with_server(server_url)
        if not result:
            sys.exit(1)
        cfg = {"serverUrl": result["serverUrl"], "apiKey": result["apiKey"]}
        if iface:
            cfg["iface"] = iface
        target = default_config_write_path()
        if write_config(target, cfg):
            print(f"[+] Paired as user '{result.get('username')}'. Config saved to {target}", flush=True)
        else:
            # Fallback to executable directory
            target = os.path.join(get_exe_directory(), CONFIG_FILENAME)
            if write_config(target, cfg):
                print(f"[+] Paired as user '{result.get('username')}'. Config saved to {target}", flush=True)
            else:
                print("[-] Pairing succeeded but config could not be saved.", flush=True)
                sys.exit(3)
        sys.exit(0)

    # If CLI args not provided, try loading from config file
    if not server_url or not api_key or not iface:
        config = load_config()
        if config:
            server_url = server_url or config.get("serverUrl", "")
            api_key = api_key or config.get("apiKey", "")
            iface = iface or config.get("iface")
            if "synthetic" in config:
                synthetic = synthetic or config.get("synthetic", False)
        
    # Final validation
    if not server_url or not api_key:
        print("=" * 55)
        print("  NexusShield Agent — Configuration Required")
        print("=" * 55)
        print()
        print("  No configuration found. Please either:")
        print()
        print("  1. Place a 'nids-config.json' file next to this")
        print("     executable (download it from your NIDS dashboard)")
        print()
        print("  2. Or run with CLI arguments:")
        print("     nids-agent.exe --url http://server:8080 --key YOUR_KEY")
        print()
        print("=" * 55)
        input("\n  Press Enter to exit...")
        sys.exit(1)
    
    agent = NidsAgent(server_url=server_url, api_key=api_key, synthetic=synthetic, iface=iface)
    agent.start()
