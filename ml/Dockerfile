# ════════════════════════════════════════════════════════════
#  NIDS.AI — ML scoring service (Isolation Forest)
# ════════════════════════════════════════════════════════════
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ml_service.py evaluate.py ./

ENV BACKEND_URL=http://backend:8080
ENV ML_TOKEN=CHANGE_ME
ENV TRAIN_INTERVAL_SECONDS=900
ENV SCORE_INTERVAL_SECONDS=60
ENV ANOMALY_THRESHOLD=-0.10
ENV MIN_TRAINING_SAMPLES=200
ENV MODEL_DIR=/var/lib/nids-ml
ENV FLOW_WINDOW_SECONDS=30

VOLUME ["/var/lib/nids-ml"]

ENTRYPOINT ["python", "-u", "ml_service.py"]
