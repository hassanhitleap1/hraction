"""Local, free Arabic TTS server (Chatterbox Multilingual, MIT licence).

Run:  .venv\\Scripts\\python server.py
POST /tts  {"text": "..."}  ->  audio/wav
GET  /health

To give the voice a Jordanian accent, put a clean 8-15 second recording of a
Jordanian speaker at voices/reference.wav (or set TTS_VOICE to another file).
Without it the model's built-in default speaker is used.
"""
import io
import os
import re
import threading
from pathlib import Path

import torch
import torchaudio
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from chatterbox.mtl_tts import ChatterboxMultilingualTTS

ROOT = Path(__file__).parent
HOST = os.getenv("TTS_HOST", "127.0.0.1")
PORT = int(os.getenv("TTS_PORT", "8020"))
VOICE = Path(os.getenv("TTS_VOICE", ROOT / "voices" / "reference.wav"))
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MAX_CHUNK = 220  # characters per generation; long replies are split by sentence

print(f"Loading Chatterbox Multilingual on {DEVICE}...")
model = ChatterboxMultilingualTTS.from_pretrained(device=DEVICE)
if VOICE.is_file():
    model.prepare_conditionals(str(VOICE), exaggeration=0.5)
    print(f"Using reference voice: {VOICE}")
else:
    print("No reference voice found; using the built-in default speaker.")
lock = threading.Lock()  # one generation at a time on the GPU

app = FastAPI(title="Local Arabic TTS")


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str = "ar"
    exaggeration: float = Field(0.5, ge=0.0, le=2.0)
    cfg_weight: float = Field(0.5, ge=0.0, le=1.0)
    temperature: float = Field(0.8, ge=0.05, le=2.0)


def split_text(text: str) -> list[str]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?؟،,؛\n])\s+", text.strip()) if s.strip()]
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        if current and len(current) + len(sentence) + 1 > MAX_CHUNK:
            chunks.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        chunks.append(current)
    return chunks


@app.get("/health")
def health():
    return {"ok": True, "device": DEVICE, "reference_voice": VOICE.is_file()}


@app.post("/tts")
def tts(req: TtsRequest):
    chunks = split_text(req.text)
    if not chunks:
        raise HTTPException(400, "Empty text")
    pause = torch.zeros(1, int(model.sr * 0.18))
    parts = []
    with lock, torch.inference_mode():
        for chunk in chunks:
            wav = model.generate(
                chunk,
                language_id=req.language,
                exaggeration=req.exaggeration,
                cfg_weight=req.cfg_weight,
                temperature=req.temperature,
            )
            parts += [wav.cpu(), pause]
    audio = torch.cat(parts[:-1], dim=1)
    buf = io.BytesIO()
    torchaudio.save(buf, audio.clamp(-1, 1), model.sr, format="wav", encoding="PCM_S", bits_per_sample=16)
    return Response(buf.getvalue(), media_type="audio/wav")


if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT)
