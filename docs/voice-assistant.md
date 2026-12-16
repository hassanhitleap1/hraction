# Voice assistant configuration

The voice assistant recognizes speech in the browser and sends recognized text (not microphone audio) to the server-side AI endpoint. Arabic replies use Piper's `ar_JO-kareem-medium` voice in the browser through `@mintplex-labs/piper-tts-web`; model inference runs on the user's device. The model is downloaded and cached on first use (about 63 MB). The ONNX Runtime and Piper phonemizer WASM assets are copied from npm dependencies into the app's own `/tts/` public path during `postinstall`, so synthesis does not need a CDN. English replies use the device's built-in speech synthesis. Arabic speech failures are shown in the chat instead of silently switching to an English device voice.

Set one provider key for the Nuxt server. For OpenRouter:

```env
OPENROUTER_API_KEY=your-server-side-api-key
OPENROUTER_MODEL=openai/gpt-4o-mini
```

OpenRouter uses `openai/gpt-4o-mini` by default. Alternatively set `OPENAI_API_KEY` (with optional `OPENAI_MODEL`) to call OpenAI directly. The server selects the provider based on which key is set. Never expose a key as a `NUXT_PUBLIC_*` variable or commit it in source code. Browser speech-recognition support and its processing method vary by browser and device. The user must tap Start before microphone access begins.

## Database tools and access

The assistant uses the application's existing `DATABASE_URL` through Prisma; no second database credential or unrestricted SQL tool is given to the model. It can search HR requests, find visible team members and departments, read annual/sick leave balances, and read the computed salary for a month. Every tool resolves the current session user on the server and applies the same visibility rules as the HR app: employees see themselves, directors see their department and assigned branch, and HR/IT/CEO can see all. These are constrained application tools using the model provider's tool-calling API, not a separately hosted MCP server or an SQL shell. Balance reads do not write balances or ledger entries.

The assistant can prepare salary-advance, hourly-leave, annual/sick-vacation, deduction, and announcement drafts. It never performs these writes from model output: the user reviews the details and confirms in the chat, then the client calls the same protected API used by the regular forms. Employees can request for themselves; directors can submit deductions only for employees in their authorized scope; HR, IT, and CEO can record deductions for authorized employees and create announcements. The server checks the role and target again, and the normal request approval workflow still applies.

## Local Arabic speech output

The npm wrapper is MIT licensed. The Piper voice card identifies the language as Jordan Arabic but points to its training dataset for the dataset license; review that dataset's terms for the intended deployment. Browser support and performance should be checked on target phones. If the model or runtime cannot load, the app shows the failure in the chat and does not silently switch Arabic replies to a device voice.

## Local Arabic voice (Chatterbox, free)

The assistant first asks `POST /api/assistant/tts`, which forwards to a local
Chatterbox Multilingual server (MIT licence, runs on your own GPU). If that
server is not running, it falls back to Piper in the browser.

First-time setup (Python 3.10+, NVIDIA GPU recommended):

```bash
cd tts-server
python -m venv .venv
.venv\Scripts\pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124
.venv\Scripts\pip install chatterbox-tts==0.1.7 fastapi "uvicorn[standard]"
```

Run it (first run downloads about 3 GB of model weights):

```bash
cd tts-server
.venv\Scripts\python server.py   # listens on http://127.0.0.1:8020
```

For a Jordanian accent, put a clean 8-15 second recording of a Jordanian
speaker at `tts-server/voices/reference.wav` and restart the server. Set
`NUXT_LOCAL_TTS_URL` if the server runs elsewhere.
