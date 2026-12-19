FROM python:3.12-slim
WORKDIR /app
COPY server/ .
RUN apt-get update && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir -r requirements.txt
CMD ["gunicorn", "-k",  "uvicorn_worker.UvicornWorker", "--bind", "0.0.0.0:8080", "app.app:app"]
