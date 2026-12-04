"""
La dictée de MemoCat (le clavier WuOS) : un son en entrée, le texte en sortie, transcrit sur ce
serveur par Whisper d'OpenAI (modèle « small », sur le processeur), jamais par un service extérieur.
Seule l'app le joint, par un réseau privé sans Internet (voir docker-compose) : c'est elle qui vérifie
qui demande, la taille et la cadence.

Deux processus :
- celui-ci, léger, reçoit les demandes, une à la fois (les suivantes attendent leur tour) ;
- un processus de travail, lancé à la première dictée : lui seul lit le son et tient le modèle.
  S'il tombe (un son piégé, par exemple), la demande reçoit une erreur et le suivant repart à neuf ;
  s'il calcule plus de WORK_SECONDS, il est arrêté ; après DICTEE_IDLE_SECONDS sans dictée aussi,
  et sa mémoire revient au serveur.
Le son reste en mémoire et disparaît avec la demande ; seuls la durée du son et le temps de calcul
sont écrits, jamais le son ni le texte.

POST /transcrire?langue=fr   en-tête Content-Type : audio/ogg (Opus) ou audio/mp4 (AAC) ; corps : le son
  200 {"texte": "…"}  ·  400 langue inconnue  ·  413 trop long ou trop lourd  ·  415 son illisible
  500/503 panne ou calcul trop long (l'app répond « occupé »)
GET /sante                   200 {"ok": true, "charge": bool}
"""

import io
import json
import logging
import multiprocessing
import os
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

MODEL_FILE = os.environ.get("DICTEE_MODEL", "/model/small.pt")
THREADS = int(os.environ.get("DICTEE_THREADS", "2"))
IDLE_SECONDS = int(os.environ.get("DICTEE_IDLE_SECONDS", "900"))
START_SECONDS = 60  # importing PyTorch and loading the model: ~3 s
WORK_SECONDS = 90  # one minute of sound takes ~25 s; the app gives up at 120 s
MAX_BYTES = 2 * 1024 * 1024
MAX_SECONDS = 60
RATE = 16000  # what Whisper listens to
LANGUE = re.compile(r"^[a-z]{2}$")
# Only what WuOS sends: the box is named by the app, the codec inside must match, nothing else is read.
FORMATS = {"audio/ogg": ("ogg", "opus"), "audio/mp4": ("mp4", "aac")}

logging.basicConfig(level=logging.INFO, format="%(asctime)s dictee %(message)s")
log = logging.getLogger("dictee")


class TooLong(Exception):
    pass


def decode(sound, box_format, codec):
    """The sound as Whisper wants it (16 kHz, mono), read from memory; stops past MAX_SECONDS."""
    import av
    import numpy as np

    limit = (MAX_SECONDS + 1) * RATE
    parts, count = [], 0
    with av.open(io.BytesIO(sound), format=box_format) as box:
        if not box.streams.audio:
            raise ValueError("pas de son")
        stream = box.streams.audio[0]
        if stream.codec_context.name != codec:
            raise ValueError("codec " + stream.codec_context.name)
        resampler = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        for frame in box.decode(stream):
            for part in resampler.resample(frame):
                parts.append(part.to_ndarray().reshape(-1))
                count += parts[-1].size
            if count > limit:
                raise TooLong()
        parts += [part.to_ndarray().reshape(-1) for part in resampler.resample(None)]
    if not parts:
        raise ValueError("son vide")
    return np.concatenate(parts).astype(np.float32) / 32768.0


def work(conn, model_file, threads):
    """The working process: loads the model once, then reads and transcribes one sound per message."""
    started = time.perf_counter()
    import av
    import torch
    import whisper

    torch.set_num_threads(threads)
    # whisper.load_model reads the file with weights_only=True: only numbers, no code, can come out of it.
    model = whisper.load_model(model_file, device="cpu")
    conn.send(("prêt", time.perf_counter() - started))
    while True:
        try:
            sound, box_format, codec, langue = conn.recv()
        except EOFError:
            return
        if langue not in whisper.tokenizer.LANGUAGES:
            conn.send(("langue",))
            continue
        try:
            audio = decode(sound, box_format, codec)
        except TooLong:
            conn.send(("trop long",))
            continue
        except (av.error.FFmpegError, ValueError, IndexError):
            conn.send(("illisible",))
            continue
        try:
            started = time.perf_counter()
            # One pass at temperature 0 (no retries): a doubtful sound stays a few seconds, not thirty.
            result = whisper.transcribe(model, audio, language=langue, temperature=0.0, fp16=False,
                                        condition_on_previous_text=False, without_timestamps=True, verbose=None)
            conn.send(("ok", result["text"].strip(), audio.size / RATE, time.perf_counter() - started))
        except Exception as e:  # its kind is written down, the process carries on
            conn.send(("erreur", type(e).__name__))


class Worker:
    """The working process, started when needed and stopped when idle, stuck or fallen."""

    def __init__(self):
        self.process = None
        self.conn = None
        self.last_use = 0.0
        self.lock = threading.Lock()

    def alive(self):
        return self.process is not None and self.process.is_alive()

    def stop(self, why):
        if self.process is not None:
            self.process.kill()  # harmless if it already fell: its own exit code stays
            self.process.join()
            log.info("processus de travail arrêté (%s, code %s)", why, self.process.exitcode)
        self.process = self.conn = None

    def start(self):
        context = multiprocessing.get_context("spawn")  # a fresh interpreter: nothing shared but the pipe
        self.conn, child = context.Pipe()
        self.process = context.Process(target=work, args=(child, MODEL_FILE, THREADS), daemon=True)
        self.process.start()
        child.close()
        if not self.conn.poll(START_SECONDS):
            self.stop("démarrage trop long")
            raise RuntimeError("démarrage")
        log.info("modèle chargé en %.1f s", self.conn.recv()[1])

    def transcribe(self, sound, box_format, codec, langue):
        """The worker's answer, or None if it fell or took too long (it is then stopped)."""
        with self.lock:
            self.last_use = time.monotonic()
            try:
                if not self.alive():
                    self.stop("tombé entre deux dictées")
                    self.start()
                self.conn.send((sound, box_format, codec, langue))
                if not self.conn.poll(WORK_SECONDS):
                    self.stop("calcul trop long")
                    return None
                return self.conn.recv()
            except (EOFError, OSError, RuntimeError):
                self.stop("tombé")
                return None
            finally:
                self.last_use = time.monotonic()

    def stop_when_idle(self):
        while True:
            time.sleep(60)
            with self.lock:
                if self.process is not None and time.monotonic() - self.last_use > IDLE_SECONDS:
                    self.stop(f"pas de dictée depuis {IDLE_SECONDS // 60} min")


worker = Worker()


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
            self.answer(200, {"ok": True, "charge": worker.alive()})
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
        kind = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if kind not in FORMATS:
            self.answer(415, {"erreur": "format"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BYTES:
            self.answer(413, {"erreur": "trop lourd"})
            return
        sound = self.rfile.read(length)
        done = worker.transcribe(sound, *FORMATS[kind], langue)
        if done is None:
            self.answer(503, {"erreur": "indisponible"})
        elif done[0] == "ok":
            log.info("%.1f s de son, %.2f s de calcul", done[2], done[3])
            self.answer(200, {"texte": done[1]})
        elif done[0] == "langue":
            self.answer(400, {"erreur": "langue"})
        elif done[0] == "trop long":
            self.answer(413, {"erreur": "trop long"})
        elif done[0] == "illisible":
            self.answer(415, {"erreur": "son illisible"})
        else:
            log.error("échec de la transcription (%s)", done[1])
            self.answer(500, {"erreur": "interne"})

    def log_message(self, *_):
        pass  # no access log: the app writes down who asked


if __name__ == "__main__":
    threading.Thread(target=worker.stop_when_idle, daemon=True).start()
    log.info("prêt (%d fil%s de calcul, modèle chargé à la première dictée)", THREADS, "s" if THREADS > 1 else "")
    HTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
