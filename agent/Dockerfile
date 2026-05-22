# ════════════════════════════════════════════════════════════
# NIDS Agent — Python Network Agent
# ════════════════════════════════════════════════════════════
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY nids_agent.py .

# Default: synthetic mode, pointing at the backend container
ENTRYPOINT ["python", "nids_agent.py"]
CMD ["--url", "http://backend:8080", "--key", "CHANGE_ME", "--synthetic"]
