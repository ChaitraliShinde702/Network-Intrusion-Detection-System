"""NexusShield - ML scoring microservice.

Pulls recent LIVE packets from the backend, trains a per-owner IsolationForest
on a rolling window of normal traffic, and scores newly-arrived packets in a
background loop. Anomalous packets are posted back to the backend, which writes
the score to the packet row and creates a MEDIUM-severity ML alert.

Key behaviours:
  - One IsolationForest per owner username (per-tenant baselines).
  - Models are persisted to MODEL_DIR via joblib; warm restarts skip cold start.
  - Feature vector combines per-packet fields with per-source-IP flow stats
    over a sliding window (rate, unique destinations, mean length).
"""
import os
import sys
import time
import threading
from collections import defaultdict, deque

import joblib
import numpy as np
import requests
from sklearn.ensemble import IsolationForest

BACKEND_URL = os.environ.get("BACKEND_URL", "http://backend:8080").rstrip("/")
# No default: the token must match the backend's NIDS_ML_TOKEN. A blank token
# means every request is rejected (the backend fails closed), so warn loudly.
ML_TOKEN = os.environ.get("ML_TOKEN", "")
if not ML_TOKEN:
    print("[ml_service] WARNING: ML_TOKEN is not set — the backend will reject all "
          "requests. Set NIDS_ML_TOKEN in your environment / .env file.", flush=True)
TRAIN_INTERVAL_SECONDS = int(os.environ.get("TRAIN_INTERVAL_SECONDS", "900"))
SCORE_INTERVAL_SECONDS = int(os.environ.get("SCORE_INTERVAL_SECONDS", "60"))
ANOMALY_THRESHOLD = float(os.environ.get("ANOMALY_THRESHOLD", "-0.10"))
MIN_TRAINING_SAMPLES = int(os.environ.get("MIN_TRAINING_SAMPLES", "200"))
MODEL_DIR = os.environ.get("MODEL_DIR", "/var/lib/nids-ml")
FLOW_WINDOW_SECONDS = int(os.environ.get("FLOW_WINDOW_SECONDS", "30"))

HEADERS = {"X-ML-Token": ML_TOKEN, "Content-Type": "application/json"}

PROTOCOLS = ["TCP", "UDP", "ICMP", "OTHER"]
FEATURE_DIM = 15  # see packet_to_features


def _safe_int(v, default=0):
    try:
        return int(v) if v is not None else default
    except (TypeError, ValueError):
        return default


def _parse_ts(p):
    """Best-effort epoch seconds from packet['timestamp']. Falls back to now."""
    ts = p.get("timestamp")
    if isinstance(ts, (int, float)):
        return float(ts)
    if isinstance(ts, str):
        # Backend serialises LocalDateTime as ISO-8601 ("2026-05-17T10:30:00")
        try:
            import datetime as _dt
            return _dt.datetime.fromisoformat(ts.replace("Z", "")).timestamp()
        except ValueError:
            pass
    return time.time()


class FlowTracker:
    """Sliding-window aggregator keyed by source IP.

    For each source IP we keep (timestamp, dst_ip, dst_port, length) tuples
    within the last FLOW_WINDOW_SECONDS and derive lightweight rate features.
    Per-owner instances so one tenant's traffic doesn't pollute another's.
    """

    def __init__(self, window_seconds=FLOW_WINDOW_SECONDS):
        self.window = window_seconds
        self._events = defaultdict(deque)
        self._lock = threading.Lock()

    def observe(self, src_ip, ts, dst_ip, dst_port, length):
        with self._lock:
            dq = self._events[src_ip]
            dq.append((ts, dst_ip, dst_port, length))
            cutoff = ts - self.window
            while dq and dq[0][0] < cutoff:
                dq.popleft()

    def features(self, src_ip, ts):
        """Return [pps, unique_dst_ips, unique_dst_ports, mean_length] for src_ip."""
        with self._lock:
            dq = self._events.get(src_ip)
            if not dq:
                return [0.0, 0.0, 0.0, 0.0]
            cutoff = ts - self.window
            # Trim lazily on read too, in case observe() lagged.
            while dq and dq[0][0] < cutoff:
                dq.popleft()
            if not dq:
                return [0.0, 0.0, 0.0, 0.0]
            dst_ips = set()
            dst_ports = set()
            total_len = 0
            for _, d_ip, d_port, ln in dq:
                dst_ips.add(d_ip)
                dst_ports.add(d_port)
                total_len += ln
            n = len(dq)
            pps = n / max(self.window, 1)
            return [pps, float(len(dst_ips)), float(len(dst_ports)), total_len / n]


def packet_to_features(p, flow):
    """Map a packet dict + flow tracker into a numeric feature vector.

    Features (15-dim):
      [length, payload_length, ttl, src_port, dst_port,
       proto_TCP, proto_UDP, proto_ICMP, proto_OTHER,
       flag_SYN, flag_ACK, flag_FIN_or_RST,
       flow_pps, flow_unique_dst_ips, flow_mean_length]
    """
    length = _safe_int(p.get("length"))
    payload_length = _safe_int(p.get("payloadLength"))
    ttl = _safe_int(p.get("ttl"))
    src_port = _safe_int(p.get("sourcePort"))
    dst_port = _safe_int(p.get("destinationPort"))

    proto = (p.get("protocol") or "OTHER").upper()
    if proto not in PROTOCOLS:
        proto = "OTHER"
    proto_vec = [1.0 if proto == name else 0.0 for name in PROTOCOLS]

    flags = (p.get("tcpFlags") or "").upper().split("-")
    flag_syn = 1.0 if "SYN" in flags else 0.0
    flag_ack = 1.0 if "ACK" in flags else 0.0
    flag_terminal = 1.0 if ("FIN" in flags or "RST" in flags) else 0.0

    src_ip = p.get("sourceIp") or ""
    dst_ip = p.get("destinationIp") or ""
    ts = _parse_ts(p)
    flow.observe(src_ip, ts, dst_ip, dst_port, length)
    pps, uniq_dst_ips, _uniq_dst_ports, mean_len = flow.features(src_ip, ts)

    return [
        float(length), float(payload_length), float(ttl),
        float(src_port), float(dst_port),
        *proto_vec,
        flag_syn, flag_ack, flag_terminal,
        pps, uniq_dst_ips, mean_len,
    ]


class ModelRegistry:
    """Per-owner models + flow trackers, persisted via joblib."""

    def __init__(self, model_dir):
        self.dir = model_dir
        os.makedirs(self.dir, exist_ok=True)
        self._lock = threading.Lock()
        self._models = {}        # owner -> sklearn estimator
        self._fitted_at = {}     # owner -> epoch seconds
        self._sample_counts = {} # owner -> last training size
        self._flows = {}         # owner -> FlowTracker
        self._load_from_disk()

    def _path(self, owner):
        safe = "".join(c if c.isalnum() or c in "-_" else "_" for c in owner)
        return os.path.join(self.dir, f"model_{safe}.joblib")

    def _load_from_disk(self):
        for fname in os.listdir(self.dir):
            if not fname.startswith("model_") or not fname.endswith(".joblib"):
                continue
            path = os.path.join(self.dir, fname)
            try:
                bundle = joblib.load(path)
                owner = bundle["owner"]
                self._models[owner] = bundle["model"]
                self._fitted_at[owner] = bundle.get("fitted_at", time.time())
                self._sample_counts[owner] = bundle.get("samples", 0)
                print(f"[ml] restored model for owner={owner!r} from {path}", flush=True)
            except Exception as e:
                print(f"[ml] failed to restore {path}: {e}", flush=True)

    def flow_for(self, owner):
        with self._lock:
            ft = self._flows.get(owner)
            if ft is None:
                ft = FlowTracker()
                self._flows[owner] = ft
            return ft

    def update(self, owner, model, samples):
        with self._lock:
            self._models[owner] = model
            self._fitted_at[owner] = time.time()
            self._sample_counts[owner] = samples
        try:
            joblib.dump(
                {"owner": owner, "model": model, "samples": samples, "fitted_at": time.time()},
                self._path(owner),
            )
        except Exception as e:
            print(f"[ml] persist failed for {owner}: {e}", flush=True)

    def get(self, owner):
        with self._lock:
            return self._models.get(owner)

    def snapshot(self):
        with self._lock:
            return {
                "owners": list(self._models.keys()),
                "samples_per_owner": dict(self._sample_counts),
                "fitted_at": dict(self._fitted_at),
            }


def get_with_retry(url, max_attempts=5, backoff=2.0):
    for i in range(max_attempts):
        try:
            r = requests.get(url, headers=HEADERS, timeout=10)
            if r.status_code == 200:
                return r.json()
            print(f"[ml] {url} -> HTTP {r.status_code}", flush=True)
        except requests.exceptions.RequestException as e:
            print(f"[ml] {url} attempt {i+1}/{max_attempts}: {e}", flush=True)
        time.sleep(backoff * (i + 1))
    return None


def post_status(payload):
    try:
        requests.post(f"{BACKEND_URL}/api/ml/status", json=payload, headers=HEADERS, timeout=5)
    except requests.exceptions.RequestException as e:
        print(f"[ml] status POST failed: {e}", flush=True)


def _group_by_owner(samples):
    buckets = defaultdict(list)
    for p in samples:
        owner = p.get("ownerUsername")
        if owner:
            buckets[owner].append(p)
    return buckets


def trainer_loop(registry):
    last_train_time = 0
    while True:
        try:
            # Poll config
            config = get_with_retry(f"{BACKEND_URL}/api/ml/config")
            force_retrain = False
            min_training_samples = MIN_TRAINING_SAMPLES
            anomaly_threshold = ANOMALY_THRESHOLD
            if config:
                force_retrain = config.get("forceRetrain", False)
                min_training_samples = config.get("minTrainingSamples", MIN_TRAINING_SAMPLES)
                anomaly_threshold = config.get("anomalyThreshold", ANOMALY_THRESHOLD)

            now = time.time()
            if force_retrain or (now - last_train_time >= TRAIN_INTERVAL_SECONDS):
                print(f"[ml] starting training cycle. force_retrain={force_retrain}", flush=True)
                samples = get_with_retry(f"{BACKEND_URL}/api/ml/packets/training") or []
                buckets = _group_by_owner(samples)
                total_owners_trained = 0
                for owner, owner_samples in buckets.items():
                    if len(owner_samples) < min_training_samples:
                        print(f"[ml] owner={owner} only {len(owner_samples)} samples, need >={min_training_samples}",
                              flush=True)
                        continue
                    flow = registry.flow_for(owner)
                    X = np.array(
                        [packet_to_features(p, flow) for p in owner_samples],
                        dtype=float,
                    )
                    model = IsolationForest(
                        n_estimators=100,
                        contamination="auto",
                        random_state=42,
                    )
                    model.fit(X)
                    registry.update(owner, model, len(owner_samples))
                    total_owners_trained += 1
                    print(f"[ml] trained owner={owner} on {len(owner_samples)} samples (dim={X.shape[1]})",
                          flush=True)
                snap = registry.snapshot()
                post_status({
                    "ready": bool(snap["owners"]),
                    "owners": snap["owners"],
                    "samples": sum(snap["samples_per_owner"].values()),
                    "samplesPerOwner": snap["samples_per_owner"],
                    "threshold": anomaly_threshold,
                    "featureDim": FEATURE_DIM,
                    "lastTrainedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
                    "ownersTrainedThisCycle": total_owners_trained,
                })
                last_train_time = now
        except Exception as e:
            print(f"[ml] trainer error: {e}", flush=True)
        time.sleep(5)


def scorer_loop(registry):
    while True:
        try:
            # Poll config to get dynamic anomaly threshold
            config = get_with_retry(f"{BACKEND_URL}/api/ml/config")
            anomaly_threshold = ANOMALY_THRESHOLD
            if config and "anomalyThreshold" in config:
                anomaly_threshold = float(config["anomalyThreshold"])

            batch = get_with_retry(f"{BACKEND_URL}/api/ml/packets/unscored") or []
            if not batch:
                time.sleep(SCORE_INTERVAL_SECONDS)
                continue

            buckets = _group_by_owner(batch)
            updates = []
            for owner, packets in buckets.items():
                model = registry.get(owner)
                flow = registry.flow_for(owner)
                if model is None:
                    # No model yet for this owner - still consume the flow window so
                    # rates are accurate once a model arrives, but don't emit scores.
                    for p in packets:
                        packet_to_features(p, flow)
                    continue
                X = np.array([packet_to_features(p, flow) for p in packets], dtype=float)
                scores = model.decision_function(X)
                for p, s in zip(packets, scores):
                    updates.append({
                        "id": p["id"],
                        "score": float(s),
                        "isAnomaly": bool(s < anomaly_threshold),
                    })

            if not updates:
                time.sleep(SCORE_INTERVAL_SECONDS)
                continue

            r = requests.post(
                f"{BACKEND_URL}/api/ml/packets/score",
                json=updates, headers=HEADERS, timeout=30,
            )
            if r.status_code == 200:
                data = r.json()
                anomalies = sum(1 for u in updates if u["isAnomaly"])
                print(f"[ml] scored {data.get('updated', 0)}, alerts={data.get('alerts', 0)}, "
                      f"anomalies_in_batch={anomalies} (threshold={anomaly_threshold})", flush=True)
            else:
                print(f"[ml] score POST -> HTTP {r.status_code}: {r.text[:200]}", flush=True)
        except Exception as e:
            print(f"[ml] scorer error: {e}", flush=True)
        time.sleep(SCORE_INTERVAL_SECONDS)


def main():
    print("=" * 56, flush=True)
    print(f"  NexusShield - ML scoring service", flush=True)
    print(f"  backend:        {BACKEND_URL}", flush=True)
    print(f"  model dir:      {MODEL_DIR}", flush=True)
    print(f"  train interval: {TRAIN_INTERVAL_SECONDS}s", flush=True)
    print(f"  score interval: {SCORE_INTERVAL_SECONDS}s", flush=True)
    print(f"  threshold:      {ANOMALY_THRESHOLD}", flush=True)
    print(f"  flow window:    {FLOW_WINDOW_SECONDS}s", flush=True)
    print("=" * 56, flush=True)

    registry = ModelRegistry(MODEL_DIR)
    if registry.snapshot()["owners"]:
        post_status({
            "ready": True,
            "owners": registry.snapshot()["owners"],
            "samples": sum(registry.snapshot()["samples_per_owner"].values()),
            "threshold": ANOMALY_THRESHOLD,
            "lastTrainedAt": "restored-from-disk",
        })
    threading.Thread(target=trainer_loop, args=(registry,), daemon=True).start()
    try:
        scorer_loop(registry)
    except KeyboardInterrupt:
        sys.exit(0)


if __name__ == "__main__":
    main()
