# DapurSimpan Media Worker (FastAPI + yt-dlp + ffmpeg)

Worker Python ringan untuk mengekstrak metadata, caption, subtitle, audio (voiceover), dan keyframe dari tautan TikTok, Instagram Reels, dan YouTube Shorts sebelum diproses Gemini.

## Menjalankan Lokal

```bash
cd worker
./.venv/bin/uvicorn main:app --reload --port 8000
```

Cek kesehatan worker di `http://localhost:8000/health`.

## Variabel Environment Opsional

- `WORKER_SHARED_SECRET`: samakan dengan `WORKER_SHARED_SECRET` di `web/.env.local` untuk mengamankan endpoint `/extract-url`.
- `YTDLP_COOKIES_FILE`: path ke file `cookies.txt` (format Netscape) akun tumbal jika ingin menarik postingan Instagram/TikTok yang kena login wall.
- `YTDLP_PROXY`: URL proxy HTTP/SOCKS5 (opsional untuk skala publik).

## Deploy Cepat (Google Cloud Run / Railway / Render)

Worker ini sudah dilengkapi `Dockerfile` dengan `ffmpeg` terpasang:

- **Google Cloud Run:** `gcloud run deploy dapursimpan-worker --source ./worker --region asia-southeast2 --allow-unauthenticated`
- **Railway / Render:** pilih Root Directory `worker` dan gunakan `Dockerfile`.

Setelah deploy, isi `WORKER_URL` dan `WORKER_SHARED_SECRET` di environment variable Vercel / `web/.env.local`.
