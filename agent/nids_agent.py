import argparse
import time
import requests
import threading
import random
import queue

class NidsAgent:
    def __init__(self, server_url, api_key, synthetic=False):
        self.server_url = server_url.rstrip('/')
        self.api_key = api_key
        self.synthetic = synthetic
        self.packet_queue = queue.Queue()
        self.is_running = True
        
        # Batching settings
        self.max_batch_size = 50
        self.flush_interval = 1.0 # seconds
        self.last_flush_time = time.time()
        
        # Start the sender thread
        self.sender_thread = threading.Thread(target=self._sender_loop)
        self.sender_thread.daemon = True
        self.sender_thread.start()

        print(f"[*] NIDS Agent initialized. Target Server: {self.server_url}", flush=True)
        if self.synthetic:
            print("[*] SYNTHETIC MODE ENABLED. Real packet capture is bypassed.", flush=True)
        else:
            print("[*] Starting packet capture...", flush=True)

    def _packet_callback(self, packet):
        # We need to import scapy here to use its layers if we actually got a packet
        from scapy.all import IP, TCP, UDP, ICMP
        
        if not IP in packet:
            return

        # Extract features
        src_ip = packet[IP].src
        dst_ip = packet[IP].dst
        length = len(packet)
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
            # Try to sniff real network traffic
            sniff(prn=self._packet_callback, store=0)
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
    parser.add_argument("--url", required=True, help="NIDS Backend URL (e.g., http://localhost:8080)")
    parser.add_argument("--key", required=True, help="Your API Key from the dashboard")
    parser.add_argument("--synthetic", action="store_true", help="Use synthetic traffic generation")
    
    args = parser.parse_args()
    
    agent = NidsAgent(server_url=args.url, api_key=args.key, synthetic=args.synthetic)
    agent.start()
