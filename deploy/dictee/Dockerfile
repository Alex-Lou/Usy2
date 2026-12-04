# La dictée (serveur.py) : faster-whisper et son modèle « small », sur le processeur.
FROM python:3.12-slim

# The libraries, then the model (~480 Mo), each in its own layer: kept from one build to the next.
# Versions held together: PyAV 19 dropped an argument faster-whisper 1.1.1 passes (no sound would read).
RUN pip install --no-cache-dir faster-whisper==1.1.1 av==18.1.1 ctranslate2==4.9.2 requests==2.32.3
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-small', local_dir='/model')" \
    && rm -rf /root/.cache

RUN useradd --system --no-create-home dictee
COPY serveur.py /app/serveur.py
USER dictee
EXPOSE 8000
CMD ["python", "-u", "/app/serveur.py"]
