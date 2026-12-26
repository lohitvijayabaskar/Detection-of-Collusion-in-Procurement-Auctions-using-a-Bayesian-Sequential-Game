# The Auction Desk as one web service: the demo (/?demo=1&quick=1) and the original desk (/) are the same app.
# Works on Hugging Face Spaces (Docker) and on Render, Railway or Fly.io: it listens on $PORT, default 7860.

FROM node:20-slim AS frontend
WORKDIR /app/aamas_upgrade/frontend_three
COPY aamas_upgrade/frontend_three/package.json aamas_upgrade/frontend_three/package-lock.json ./
RUN npm ci
COPY aamas_upgrade/frontend_three/ ./
RUN npm run build

FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN useradd -m -u 1000 app
WORKDIR /home/app/repo
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY --chown=app:app . .
COPY --from=frontend --chown=app:app /app/aamas_upgrade/frontend_three/dist aamas_upgrade/frontend_three/dist
USER app
# The cached features (a few minutes of CPU) are copied in when present; otherwise they are built here. The four
# detectors are then fitted once at build time, so the first visitor does not wait.
RUN if [ -z "$(ls -A cache 2>/dev/null)" ]; then python scripts/benchmark/build_features.py --seeds 0 --splits tuning,calib; fi \
 && python -c "from demo.backend import service; service.get_store()"
EXPOSE 7860
CMD ["sh", "-c", "python -m uvicorn aamas_upgrade.backend.app:app --host 0.0.0.0 --port ${PORT:-7860}"]
