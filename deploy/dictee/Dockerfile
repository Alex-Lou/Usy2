# La dictée (serveur.py) : Whisper d'OpenAI et son modèle « small », sur le processeur.
# Rien de Hugging Face. Tout ce qui entre est vérifié par son empreinte SHA-256 :
# une bibliothèque ou un modèle remplacé ailleurs plus tard ne passerait pas.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1 HOME=/tmp

# 1. The libraries: exact versions and hashes (requirements.txt), already-built wheels only (no install
#    script runs), nothing else pulled in (--no-deps). PyTorch without GPU support comes from its own index.
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --require-hashes --no-deps --only-binary :all: -r /tmp/requirements.txt \
        --index-url https://pypi.org/simple --extra-index-url https://download.pytorch.org/whl/cpu

# 2. Whisper itself (OpenAI's code, hash as published on PyPI), built with the setuptools installed above.
COPY whisper.txt /tmp/whisper.txt
RUN pip install --no-cache-dir --require-hashes --no-deps --no-build-isolation -r /tmp/whisper.txt \
    && rm /tmp/requirements.txt /tmp/whisper.txt

# 3. The model, from OpenAI only, kept only if its hash is the one written in OpenAI's own code
#    (whisper/__init__.py). It is read later with weights_only: numbers, never code.
ARG MODEL_SHA256=9ecf779972d90ba49c06d968637d720dd632c55bbf19d441fb42bf17a411e794
RUN mkdir /model && python -c "import hashlib, sys, urllib.request; \
url = 'https://openaipublic.azureedge.net/main/whisper/models/' + sys.argv[1] + '/small.pt'; \
data = urllib.request.urlopen(url, timeout=120).read(); \
sys.exit('empreinte du modèle fausse') if hashlib.sha256(data).hexdigest() != sys.argv[1] else None; \
open('/model/small.pt', 'wb').write(data)" "$MODEL_SHA256" \
    && chmod -R a-w /model

RUN useradd --system --no-create-home dictee
COPY serveur.py /app/serveur.py
USER dictee
EXPOSE 8000
CMD ["python", "-u", "/app/serveur.py"]
