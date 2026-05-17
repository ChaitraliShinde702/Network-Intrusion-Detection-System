"""NIDS.AI — ML scoring microservice.

Pulls recent LIVE packets from the backend, trains an Isolation Forest on a
rolling window of "normal" traffic, and scores newly-arrived packets in a
background loop. Anomalous packets (score below ANOMALY_THRESHOLD) are
returned to the backend, which writes the score back to the packet row and
creates a MEDIUM-severity ML alert.
"""
import os
import sys
import time
import threading

import numpy as np
import requests
from sklearn.ensemble import IsolationForest

BACKEND_URL = os.environ.get("BACKEND_URL", "http://backend:8080").rstrip("/")
ML_TOKEN = os.environ.get("ML_TOKEN", "CHANGE_ME")
TRAIN_INTERVAL_SECONDS = int(os.environ.get("TRAIN_INTERVAL_SECONDS", "900"))
SCORE_INTERVAL_SECONDS = int(os.environ.get("SCORE_INTERVAL_SECONDS", "60"))
ANOMALY_THRESHOLD = float(os.environ.get("ANOMALY_THRESHOLD", "-0.10"))
MIN_TRAINING_SAMPLES = int(os.environ.get("MIN_TRAINING_SAMPLES", "200"))

HEADERS = {"X-ML-Token": ML_TOKEN, "Content-Type": "application/json"}

# Categorical one-hot lanes — order is part of the feature contract; do not
# reorder without retraining everything in sight.
PROTOCOLS = ["TCP", "UDP", "ICMP", "OTHER"]
TCP_FLAG_NAMES = ["SYN", "ACK", "FIN", "RST", "PSH", "URG"]


def _safe_int(v, default=0):
    try:
        return int(v) if v is not None else default
    except (TypeError, ValueError):
        return default


def packet_to_features(p):
    """Map a packet dict from the backend into a numeric feature vector.

    Features (12-dim):
      [length, payload_length, ttl, src_port, dst_port,
       proto_TCP, proto_UDP, proto_ICMP, proto_OTHER,
       flag_SYN, flag_ACK, flag_FIN_or_RST]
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

    return [
        float(length), float(payload_length), float(ttl),
        float(src_port), float(dst_port),
        *proto_vec,
        flag_syn, flag_ack, flag_terminal,
    ]


class ModelHolder:
    """Tiny thread-safe wrapper around the current sklearn model."""

    def __init__(self):
        self._lock = threading.Lock()
        self._model = None
        self._fitted_at = None
        self._sample_count = 0

    def update(self, model, sample_count):
        with self._lock:
            self._model = model
            self._fitted_at = time.time()
            self._sample_count = sample_count

    def get(self):
        with self._lock:
            return self._model, self._fitted_at, self._sample_count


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


def post_status(extra=None):
    payload = {"ready": True}
    if extra:
        payload.update(extra)
    try:
        requests.post(f"{BACKEND_URL}/api/ml/status", json=payload, headers=HEADERS, timeout=5)
    except requests.exceptions.RequestException as e:
        print(f"[ml] status POST failed: {e}", flush=True)


def trainer_loop(holder):
    """Periodically re-fit the model on recent known-normal traffic."""
    while True:
        try:
            samples = get_with_retry(f"{BACKEND_URL}/api/ml/packets/training") or []
            if len(samples) < MIN_TRAINING_SAMPLES:
                print(f"[ml] only {len(samples)} samples available, need ≥{MIN_TRAINING_SAMPLES}. Waiting…",
                      flush=True)
            else:
                X = np.array([packet_to_features(p) for p in samples], dtype=float)
                # contamination='auto' lets IF estimate the noise level itself.
                model = IsolationForest(
                    n_estimators=100,
                    contamination="auto",
                    random_state=42,
                )
                model.fit(X)
                holder.update(model, len(samples))
                post_status({"samples": len(samples), "threshold": ANOMALY_THRESHOLD})
                print(f"[ml] trained on {len(samples)} samples (feature dim={X.shape[1]})", flush=True)
        except Exception as e:
            print(f"[ml] trainer error: {e}", flush=True)
        time.sleep(TRAIN_INTERVAL_SECONDS)


def scorer_loop(holder):
    """Score unscored packets and post results back."""
    while True:
        try:
            model, _, _ = holder.get()
            if model is None:
                time.sleep(SCORE_INTERVAL_SECONDS)
                continue

            batch = get_with_retry(f"{BACKEND_URL}/api/ml/packets/unscored") or []
            if not batch:
                time.sleep(SCORE_INTERVAL_SECONDS)
                continue

            X = np.array([packet_to_features(p) for p in batch], dtype=float)
            # decision_function: higher = more normal, lower = more anomalous.
            scores = model.decision_function(X)
            updates = []
            for p, s in zip(batch, scores):
                updates.append({
                    "id": p["id"],
                    "score": float(s),
                    "isAnomaly": bool(s < ANOMALY_THRESHOLD),
                })
            r = requests.post(
                f"{BACKEND_URL}/api/ml/packets/score",
                json=updates, headers=HEADERS, timeout=30,
            )
            if r.status_code == 200:
                data = r.json()
                anomalies = sum(1 for u in updates if u["isAnomaly"])
                print(f"[ml] scored {data.get('updated', 0)}, alerts={data.get('alerts', 0)}, "
                      f"anomalies_in_batch={anomalies}", flush=True)
            else:
                print(f"[ml] score POST -> HTTP {r.status_code}: {r.text[:200]}", flush=True)
        except Exception as e:
            print(f"[ml] scorer error: {e}", flush=True)
        time.sleep(SCORE_INTERVAL_SECONDS)


def main():
    print("=" * 56, flush=True)
    print(f"  NIDS.AI — ML scoring service", flush=True)
    print(f"  backend:        {BACKEND_URL}", flush=True)
    print(f"  train interval: {TRAIN_INTERVAL_SECONDS}s", flush=True)
    print(f"  score interval: {SCORE_INTERVAL_SECONDS}s", flush=True)
    print(f"  threshold:      {ANOMALY_THRESHOLD}", flush=True)
    print(f"  min training:   {MIN_TRAINING_SAMPLES} samples", flush=True)
    print("=" * 56, flush=True)

    holder = ModelHolder()
    threading.Thread(target=trainer_loop, args=(holder,), daemon=True).start()
    # Scorer runs in the main thread so the container exits cleanly on signal.
    try:
        scorer_loop(holder)
    except KeyboardInterrupt:
        sys.exit(0)


if __name__ == "__main__":
    main()
