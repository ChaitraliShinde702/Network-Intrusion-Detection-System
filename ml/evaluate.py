"""Offline evaluation harness for the NIDS IsolationForest scorer.

Pulls labelled SYNTHETIC packets from the backend (rule-engine has already
tagged each packet's isAnomaly flag), splits them into train (normals only)
and test (mixed), sweeps anomaly-score thresholds, and prints
precision/recall/F1 at each threshold so the operator can pick one.

Usage (inside the ml container):
    docker compose exec ml python evaluate.py
or against a remote backend:
    BACKEND_URL=http://localhost:8080 ML_TOKEN=... python evaluate.py
"""
import os
import sys

import numpy as np
import requests
from sklearn.ensemble import IsolationForest
from sklearn.model_selection import train_test_split

from ml_service import FlowTracker, packet_to_features

BACKEND_URL = os.environ.get("BACKEND_URL", "http://backend:8080").rstrip("/")
ML_TOKEN = os.environ.get("ML_TOKEN", "CHANGE_ME")
HEADERS = {"X-ML-Token": ML_TOKEN}

THRESHOLDS = [-0.25, -0.20, -0.15, -0.10, -0.05, 0.0, 0.05]


def fetch_labelled():
    r = requests.get(f"{BACKEND_URL}/api/ml/packets/labelled", headers=HEADERS, timeout=30)
    r.raise_for_status()
    return r.json()


def featurise(packets):
    flow = FlowTracker()
    X = np.array([packet_to_features(p, flow) for p in packets], dtype=float)
    y = np.array([1 if p.get("anomaly") else 0 for p in packets], dtype=int)
    return X, y


def main():
    print(f"Fetching labelled packets from {BACKEND_URL}/api/ml/packets/labelled ...")
    packets = fetch_labelled()
    if not packets:
        print("No labelled packets available. Enable the simulator and try again.")
        sys.exit(1)

    X, y = featurise(packets)
    print(f"Loaded {len(X)} packets - positives (anomaly)={int(y.sum())}, negatives={int((y == 0).sum())}")

    if y.sum() == 0 or (y == 0).sum() < 50:
        print("Need both classes (>=50 normals, >=1 anomaly) to evaluate. Aborting.")
        sys.exit(1)

    # Train only on normals (unsupervised baseline), evaluate on the held-out mix.
    normal_idx = np.where(y == 0)[0]
    anomaly_idx = np.where(y == 1)[0]
    train_idx, test_normal_idx = train_test_split(normal_idx, test_size=0.3, random_state=42)
    test_idx = np.concatenate([test_normal_idx, anomaly_idx])

    model = IsolationForest(n_estimators=100, contamination="auto", random_state=42)
    model.fit(X[train_idx])
    scores = model.decision_function(X[test_idx])
    y_test = y[test_idx]

    print()
    print(f"  {'threshold':>10}  {'precision':>10}  {'recall':>8}  {'f1':>6}  {'flagged':>8}")
    print("  " + "-" * 52)
    best = None
    for t in THRESHOLDS:
        pred = (scores < t).astype(int)
        tp = int(((pred == 1) & (y_test == 1)).sum())
        fp = int(((pred == 1) & (y_test == 0)).sum())
        fn = int(((pred == 0) & (y_test == 1)).sum())
        precision = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
        flagged = int(pred.sum())
        print(f"  {t:>10.3f}  {precision:>10.3f}  {recall:>8.3f}  {f1:>6.3f}  {flagged:>8d}")
        if best is None or f1 > best[1]:
            best = (t, f1)
    print()
    print(f"Best F1 threshold on this dataset: {best[0]:.3f} (F1={best[1]:.3f})")


if __name__ == "__main__":
    main()
