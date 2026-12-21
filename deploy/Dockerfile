FROM python:3.12-slim-bookworm
ENV DECLIC_JURY_CPU_BASIC=1
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 HOME=/tmp NUMBA_CACHE_DIR=/tmp/numba MPLCONFIGDIR=/tmp/mpl
RUN apt-get update && apt-get install --no-install-recommends -y libgl1 libglib2.0-0 libsndfile1 libportaudio2 ffmpeg tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 1000 jury
WORKDIR /app
COPY deploy/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt && pip check && pip install --no-cache-dir --no-deps --target runtime/atelier/engraving/packages transformers==4.48.3 tokenizers==0.21.4 huggingface-hub==0.28.1 pretty_midi==0.2.11.post0 more-itertools==10.7.0 jsonpickle==4.1.1 webcolors==24.11.1 importlib-resources==6.5.2 && pip install --no-cache-dir --target runtime/atelier/optical/packages tesserocr==2.13.0 verovio==6.4.1
COPY . /app
USER 1000:1000
RUN sha256sum --quiet -c jury.sha256 && python -I -B scripts/check_release.py && python -I -B deploy/space_check.py
EXPOSE 7860
HEALTHCHECK --start-period=90s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:7860/healthz',timeout=5)"
CMD ["python","-m","uvicorn","deploy.gateway:create","--factory","--host","0.0.0.0","--port","7860","--no-access-log","--no-proxy-headers","--limit-concurrency","24"]
