import argparse
import json
import os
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

def load_config():
    """Try to load config from nids-config.json next to the executable."""
    config_path = os.path.join(get_exe_directory(), CONFIG_FILENAME)
    if os.path.exists(config_path):
        try:
            with open(config_path, 'r') as f:
                config = json.load(f)
            print(f"[*] Loaded configuration from {config_path}", flush=True)
            return config
        except (json.JSONDecodeError, IOError) as e:
            print(f"[-] Failed to read config file: {e}", flush=True)
    return None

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
        
        # Batching settings
        self.max_batch_size = 50
        self.flush_interval = 1.0 # seconds
        self.last_flush_time = time.time()

        # Heartbeat settings
        self.heartbeat_interval = 30  # seconds
        
        # Start the sender thread
        self.sender_thread = threading.Thread(target=self._sender_loop)
        self.sender_thread.daemon = True
        self.sender_thread.start()

        # Start the heartbeat thread
        self.heartbeat_thread = threading.Thread(target=self._heartbeat_loop)
        self.heartbeat_thread.daemon = True
        self.heartbeat_thread.start()

        print(f"[*] NIDS Agent initialized. Target Server: {self.server_url}", flush=True)
        if self.synthetic:
            print("[*] SYNTHETIC MODE ENABLED. Real packet capture is bypassed.", flush=True)
        else:
            iface_label = self.iface if self.iface else "auto-detect"
            print(f"[*] Starting packet capture on interface: {iface_label}", flush=True)

    def _heartbeat_loop(self):
        """Periodically ping the server so the dashboard knows the agent is alive."""
        headers = {"X-API-Key": self.api_key, "Content-Type": "application/json"}
        while self.is_running:
            try:
                url = f"{self.server_url}/api/agent/heartbeat"
                response = requests.post(url, headers=headers, timeout=5)
                if response.status_code == 200:
                    print("[♥] Heartbeat sent.", flush=True)
                elif response.status_code == 401:
                    print("[-] Heartbeat failed: Invalid API key.", flush=True)
            except requests.exceptions.RequestException:
                print("[-] Heartbeat failed: Server unreachable.", flush=True)
            time.sleep(self.heartbeat_interval)

    def _packet_callback(self, packet):
        # We need to import scapy here to use its layers if we actually got a packet
        from scapy.all import IP, TCP, UDP, ICMP
        
        if not IP in packet:
            return

        # Extract features. Clamp length to wire-MTU — see WIRE_MAX_LENGTH note.
        src_ip = packet[IP].src
        dst_ip = packet[IP].dst
        length = min(len(packet), WIRE_MAX_LENGTH)
        protocol = "OTHER"
        src_port = 0
        dst_port = 0

        if TCP in packet:
            protocol = "TCP"
            src_port = packet[TCP].sport
            dst_port = packet[TCP].dport
        elif UDP in packet:
            protocol = "UDP"
            src_port = packet[UDP].sport
            dst_port = packet[UDP].dport
        elif ICMP in packet:
            protocol = "ICMP"

        pkt_data = {
            "sourceIp": src_ip,
            "destinationIp": dst_ip,
            "sourcePort": src_port,
            "destinationPort": dst_port,
            "protocol": protocol,
            "length": length
        }
        
        self.packet_queue.put(pkt_data)

    def _sender_loop(self):
        batch = []
        headers = {"X-API-Key": self.api_key, "Content-Type": "application/json"}
        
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
            if len(batch) >= self.max_batch_size or (time_since_flush >= self.flush_interval and len(batch) > 0):
                self._send_batch(batch, headers)
                batch = []
                self.last_flush_time = current_time

    def _send_batch(self, batch, headers):
        try:
            url = f"{self.server_url}/api/agent/packets"
            response = requests.post(url, json=batch, headers=headers, timeout=5)
            if response.status_code == 200:
                print(f"[+] Successfully sent batch of {len(batch)} packets.", flush=True)
            elif response.status_code == 401:
                print("[-] Error: Unauthorized. Please check your API key.", flush=True)
                self.is_running = False
            else:
                print(f"[-] Server returned status code: {response.status_code}", flush=True)
        except requests.exceptions.RequestException as e:
            print(f"[-] Failed to send to server: {e}", flush=True)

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
                    anomaly_type = random.randint(0, 2)
                    if anomaly_type == 0:
                        protocol, dst_port, length = "TCP", 22, 800
                    elif anomaly_type == 1:
                        protocol, dst_port, length = "TCP", 443, 70000
                    else:
                        protocol, dst_port, length = "ICMP", 0, 1500
                    src_port = random.randint(1024, 60000)

                pkt_data = {
                    "sourceIp": src_ip,
                    "destinationIp": dst_ip,
                    "sourcePort": src_port,
                    "destinationPort": dst_port,
                    "protocol": protocol,
                    "length": length
                }
                
                self.packet_queue.put(pkt_data)
                # Sleep to simulate network speed (e.g. 1 packet every 10 seconds)
                time.sleep(10)
                
        except KeyboardInterrupt:
            self._shutdown()
            
    def _shutdown(self):
        print("\n[*] Stopping NIDS Agent...", flush=True)
        self.is_running = False
        self.sender_thread.join()
        print("[*] Agent stopped.", flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NIDS.AI Python Network Agent")
    parser.add_argument("--url", required=False, help="NIDS Backend URL (e.g., http://localhost:8080)")
    parser.add_argument("--key", required=False, help="Your API Key from the dashboard")
    parser.add_argument("--synthetic", action="store_true", help="Use synthetic traffic generation")
    parser.add_argument("--iface", required=False, help="Network interface to sniff on (e.g. en0, eth0, Ethernet). Default: scapy auto-detect.")
    parser.add_argument("--list-interfaces", action="store_true", help="List available capture interfaces and exit.")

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
        print("  NIDS.AI Agent — Configuration Required")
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
