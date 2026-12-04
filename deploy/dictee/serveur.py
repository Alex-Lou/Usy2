"""
La dictée de MemoCat (le clavier WuOS) : un son en entrée, le texte en sortie, transcrit sur ce
serveur par faster-whisper (modèle « small », int8, sur le processeur), jamais par un service
extérieur. Seule l'app le joint (aucun port ouvert, voir docker-compose) : c'est elle qui vérifie
qui demande, la taille et la cadence. Ici :
- un son à la fois (serveur à un seul fil : les suivants attendent leur tour) ;
- le modèle chargé à la première dictée, libéré après DICTEE_IDLE_SECONDS sans dictée (sa mémoire
  revient au serveur quand personne ne dicte) ;
- le son reste en mémoire et disparaît avec la requête ; seuls la durée du son et le temps de calcul
  sont écrits, jamais le son ni le texte.

POST /transcrire?langue=fr   corps : le son (Ogg/Opus ou MP4/AAC)
  200 {"texte": "…"}  ·  413 trop long ou trop lourd  ·  415 son illisible
GET /sante                   200 {"ok": true, "charge": bool}
"""

import io
import json
import logging
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import av
from faster_whisper import WhisperModel

MODEL_DIR = os.environ.get("DICTEE_MODEL", "/model")
THREADS = int(os.environ.get("DICTEE_THREADS", "1"))
IDLE_SECONDS = int(os.environ.get("DICTEE_IDLE_SECONDS", "900"))
MAX_BYTES = 2 * 1024 * 1024
MAX_SECONDS = 60
LANGUE = re.compile(r"^[a-z]{2}$")

logging.basicConfig(level=logging.INFO, format="%(asctime)s dictee %(message)s")
log = logging.getLogger("dictee")

_model = None
_last_use = 0.0
_lock = threading.Lock()


def model():
    """The model, loaded on first use (about a second); called with the lock held."""
    global _model, _last_use
    if _model is None:
        started = time.perf_counter()
        _model = WhisperModel(MODEL_DIR, device="cpu", compute_type="int8", cpu_threads=THREADS, num_workers=1)
        log.info("modèle chargé en %.1f s", time.perf_counter() - started)
    _last_use = time.monotonic()
    return _model


def unload_when_idle():
    """Nobody has dictated for a while: the model goes, its memory back to the server."""
    global _model
    while True:
        time.sleep(60)
        with _lock:
            if _model is not None and time.monotonic() - _last_use > IDLE_SECONDS:
                _model = None
                log.info("modèle libéré (pas de dictée depuis %d min)", IDLE_SECONDS // 60)


class Handler(BaseHTTPRequestHandler):
    server_version = "dictee"

    def answer(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if urlparse(self.path).path == "/sante":
            self.answer(200, {"ok": True, "charge": _model is not None})
        else:
            self.answer(404, {"erreur": "introuvable"})

    def do_POST(self):
        url = urlparse(self.path)
        if url.path != "/transcrire":
            self.answer(404, {"erreur": "introuvable"})
            return
        langue = parse_qs(url.query).get("langue", ["fr"])[0]
        if not LANGUE.match(langue):
            self.answer(400, {"erreur": "langue"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BYTES:
            self.answer(413, {"erreur": "trop lourd"})
            return
        sound = self.rfile.read(length)
        started = time.perf_counter()
        try:
            with _lock:
                # One pass (no retries at higher temperatures): a doubtful sound stays ~3 s, not 30.
                segments, info = model().transcribe(io.BytesIO(sound), language=langue, vad_filter=True, beam_size=1,
                                                    temperature=0.0, without_timestamps=True)
                if info.duration > MAX_SECONDS + 1:
                    self.answer(413, {"erreur": "trop long"})
                    return
                texte = " ".join(s.text.strip() for s in segments).strip()
        except (av.error.FFmpegError, ValueError, IndexError):
            self.answer(415, {"erreur": "son illisible"})
            return
        except Exception as e:  # anything else: a clean answer (the app says « occupé »), its kind written down
            log.error("échec de la transcription (%s)", type(e).__name__)
            self.answer(500, {"erreur": "interne"})
            return
        log.info("%.1f s de son, %.2f s de calcul", info.duration, time.perf_counter() - started)
        self.answer(200, {"texte": texte})

    def log_message(self, *_):
        pass  # no access log: the app writes down who asked


if __name__ == "__main__":
    threading.Thread(target=unload_when_idle, daemon=True).start()
    log.info("prêt (%d fil%s de calcul)", THREADS, "s" if THREADS > 1 else "")
    HTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
