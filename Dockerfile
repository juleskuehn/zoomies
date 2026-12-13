FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=8080
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY engine.py server.py ./
COPY static ./static
# Local files can be owner-only; keep the app root-owned and readable by the runtime user.
RUN chmod -R a+rX,go-w engine.py server.py static
USER 65534:65534
EXPOSE 8080
CMD ["python", "server.py"]
