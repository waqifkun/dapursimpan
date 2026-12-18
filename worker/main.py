import base64
import hmac
import ipaddress
import os
import re
import shutil
import socket
import subprocess
import tempfile
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import httpx
import yt_dlp
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="DapurSimpan Media Worker", version="1.0.0")

TRACKING_PARAMS = {
    "fbclid",
    "gclid",
    "igsh",
    "igshid",
    "is_from_webapp",
    "sender_device",
    "sender_web_id",
    "share_app_id",
    "share_link_id",
    "si",
    "_r",
    "_t",
}

RECIPE_CUE_PATTERN = re.compile(
    r"\b(sdm|sdt|gram|gr|kg|ml|liter|siung|buah|butir|lembar|batang|ikat|tbsp|tsp|cup|oz|"
    r"bahan|langkah|cara|bumbu|resep|ingredients|instructions|garam|gula|bawang|kecap|goreng|tumis|rebus|kukus)\b",
    re.IGNORECASE,
)

MAX_AUDIO_BYTES = 3_500_000
MAX_KEYFRAME_BYTES = 800_000
MAX_MEDIA_DURATION_SECONDS = 240


class ExtractUrlRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)
    mode: Literal["auto", "metadata_only"] = "auto"


class KeyframePayload(BaseModel):
    mime_type: str = "image/jpeg"
    data_base64: str


class ExtractUrlResponse(BaseModel):
    ok: bool
    canonical_url: Optional[str] = None
    platform: Literal["tiktok", "instagram", "youtube", "manual"] = "manual"
    title: Optional[str] = None
    raw_caption: Optional[str] = None
    subtitles_text: Optional[str] = None
    author_handle: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_seconds: Optional[int] = None
    media_stage: Optional[
        Literal["caption", "subtitles", "audio", "keyframes", "thumbnail"]
    ] = None
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    keyframes: list[KeyframePayload] = Field(default_factory=list)
    code: Optional[str] = None
    error: Optional[str] = None


def detect_platform(hostname: str) -> Literal["tiktok", "instagram", "youtube", "manual"]:
    host = hostname.lower().removeprefix("www.").removeprefix("m.")
    if host == "tiktok.com" or host.endswith(".tiktok.com"):
        return "tiktok"
    if host == "instagram.com" or host.endswith(".instagram.com") or host == "instagr.am":
        return "instagram"
    if host == "youtube.com" or host.endswith(".youtube.com") or host == "youtu.be":
        return "youtube"
    return "manual"


def validate_public_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL harus memakai protokol http atau https yang valid.")

    hostname = parsed.hostname.lower()
    if hostname in ("localhost", "127.0.0.1", "::1") or hostname.endswith(".local"):
        raise ValueError("Host lokal tidak diizinkan.")

    try:
        infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise ValueError(f"Domain tidak dapat dijangkau: {hostname}") from exc

    for info in infos:
        ip_str = info[4][0]
        ip_obj = ipaddress.ip_address(ip_str)
        if not ip_obj.is_global:
            raise ValueError("Alamat IP non-publik tidak diizinkan.")

    return raw_url.strip()


def clean_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    filtered_params = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in TRACKING_PARAMS and not k.lower().startswith("utm_")
    ]
    path = parsed.path[:-1] if len(parsed.path) > 1 and parsed.path.endswith("/") else parsed.path
    return urlunparse(
        (
            parsed.scheme,
            parsed.netloc,
            path,
            "",
            urlencode(filtered_params),
            "",
        )
    )


def resolve_short_url(raw_url: str) -> str:
    parsed = urlparse(raw_url)
    host = (parsed.hostname or "").lower()
    needs_redirect = (
        host in ("vt.tiktok.com", "vm.tiktok.com", "youtu.be", "instagr.am")
        or (host.endswith("instagram.com") and parsed.path.startswith("/share/"))
    )
    if not needs_redirect:
        return clean_url(raw_url)

    try:
        with httpx.Client(
            follow_redirects=True,
            timeout=10.0,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Linux; Android 14; Pixel 8) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
                )
            },
        ) as client:
            resp = client.head(raw_url)
            final_url = str(resp.url)
            validate_public_url(final_url)
            return clean_url(final_url)
    except Exception:
        return clean_url(raw_url)


def has_sufficient_recipe_text(caption: Optional[str], subtitles: Optional[str]) -> bool:
    combined = f"{caption or ''}\n{subtitles or ''}".strip()
    if len(combined) < 160:
        return False
    matches = set(m.group(0).lower() for m in RECIPE_CUE_PATTERN.finditer(combined))
    return len(matches) >= 3


def strip_vtt_to_text(raw_vtt: str) -> str:
    lines: list[str] = []
    seen: set[str] = set()
    for line in raw_vtt.splitlines():
        trimmed = line.strip()
        if (
            not trimmed
            or trimmed.startswith("WEBVTT")
            or trimmed.startswith("Kind:")
            or trimmed.startswith("Language:")
            or "-->" in trimmed
            or trimmed.isdigit()
        ):
            continue
        cleaned = re.sub(r"<[^>]+>", "", trimmed).strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            lines.append(cleaned)
    return " ".join(lines)[:4000]


def fetch_best_subtitles(info: dict) -> Optional[str]:
    for source_key in ("subtitles", "automatic_captions"):
        tracks = info.get(source_key) or {}
        for lang in ("id", "in", "en", "en-US", "en-GB"):
            entries = tracks.get(lang)
            if not entries:
                continue
            vtt_entry = next(
                (item for item in entries if item.get("ext") == "vtt" and item.get("url")),
                None,
            )
            if not vtt_entry:
                continue
            try:
                with httpx.Client(timeout=8.0, follow_redirects=True) as client:
                    resp = client.get(vtt_entry["url"])
                    if resp.status_code == 200 and resp.text:
                        text = strip_vtt_to_text(resp.text)
                        if len(text) >= 40:
                            return text
            except Exception:
                continue
    return None


def fetch_thumbnail_keyframe(thumbnail_url: Optional[str]) -> Optional[KeyframePayload]:
    if not thumbnail_url:
        return None
    try:
        validate_public_url(thumbnail_url)
        with httpx.Client(timeout=8.0, follow_redirects=True) as client:
            resp = client.get(thumbnail_url)
            if resp.status_code != 200:
                return None
            content_type = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
            if content_type not in ("image/jpeg", "image/png", "image/webp"):
                return None
            if len(resp.content) > MAX_KEYFRAME_BYTES * 2:
                return None
            return KeyframePayload(
                mime_type=content_type,
                data_base64=base64.b64encode(resp.content).decode("ascii"),
            )
    except Exception:
        return None


def base_ydl_opts() -> dict:
    opts: dict = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 15,
        "retries": 1,
        "extract_flat": False,
        "skip_download": True,
    }
    cookies_file = os.getenv("YTDLP_COOKIES_FILE", "").strip()
    if cookies_file and Path(cookies_file).is_file():
        opts["cookiefile"] = cookies_file
    proxy = os.getenv("YTDLP_PROXY", "").strip()
    if proxy:
        opts["proxy"] = proxy
    return opts


AUDIO_MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
}


def extract_audio_base64(url: str, tmpdir: Path) -> Optional[tuple[str, str]]:
    ffmpeg_bin = shutil.which("ffmpeg")
    out_tmpl = str(tmpdir / "audio.%(ext)s")
    opts = base_ydl_opts()
    opts.update(
        {
            "skip_download": False,
            "format": (
                "bestaudio[filesize<12M]/worstaudio/bestaudio"
                if ffmpeg_bin
                else "bestaudio[ext=m4a][filesize<3500000]/bestaudio[ext=mp3][filesize<3500000]/worstaudio[filesize<3500000]"
            ),
            "outtmpl": out_tmpl,
            "max_filesize": 15 * 1024 * 1024 if ffmpeg_bin else MAX_AUDIO_BYTES,
        }
    )

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])
    except Exception:
        return None

    downloaded = [p for p in tmpdir.glob("audio.*") if p.is_file() and p.stat().st_size > 0]
    if not downloaded:
        return None

    source_audio = downloaded[0]

    if not ffmpeg_bin:
        raw = source_audio.read_bytes()
        mime = AUDIO_MIME_BY_EXT.get(source_audio.suffix.lower())
        if not mime or len(raw) == 0 or len(raw) > MAX_AUDIO_BYTES:
            return None
        return (base64.b64encode(raw).decode("ascii"), mime)

    mp3_path = tmpdir / "voice.mp3"
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-i",
            str(source_audio),
            "-t",
            "180",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "32k",
            str(mp3_path),
        ],
        capture_output=True,
        timeout=25,
    )
    if proc.returncode != 0 or not mp3_path.is_file():
        return None

    data = mp3_path.read_bytes()
    if len(data) == 0 or len(data) > MAX_AUDIO_BYTES:
        return None

    return (base64.b64encode(data).decode("ascii"), "audio/mpeg")


def extract_video_keyframes(url: str, duration: Optional[int], tmpdir: Path) -> list[KeyframePayload]:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return []

    out_tmpl = str(tmpdir / "video.%(ext)s")
    opts = base_ydl_opts()
    opts.update(
        {
            "skip_download": False,
            "format": "worst[height>=240][ext=mp4]/best[height<=480][ext=mp4]/worst",
            "outtmpl": out_tmpl,
            "max_filesize": 20 * 1024 * 1024,
        }
    )

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])
    except Exception:
        return []

    downloaded = [p for p in tmpdir.glob("video.*") if p.is_file() and p.stat().st_size > 0]
    if not downloaded:
        return []

    video_path = downloaded[0]
    safe_duration = duration if duration and duration > 4 else 18
    timestamps = [
        max(1, int(safe_duration * 0.2)),
        max(2, int(safe_duration * 0.5)),
        max(3, int(safe_duration * 0.8)),
    ]

    frames: list[KeyframePayload] = []
    for idx, ts in enumerate(timestamps):
        out_jpg = tmpdir / f"frame_{idx}.jpg"
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-ss",
                str(ts),
                "-i",
                str(video_path),
                "-frames:v",
                "1",
                "-vf",
                "scale=640:-2",
                "-q:v",
                "5",
                str(out_jpg),
            ],
            capture_output=True,
            timeout=15,
        )
        if proc.returncode == 0 and out_jpg.is_file():
            raw = out_jpg.read_bytes()
            if 0 < len(raw) <= MAX_KEYFRAME_BYTES:
                frames.append(
                    KeyframePayload(
                        mime_type="image/jpeg",
                        data_base64=base64.b64encode(raw).decode("ascii"),
                    )
                )
    return frames


def classify_ytdlp_error(raw_error: str) -> tuple[str, str]:
    lower = raw_error.lower()
    if "login required" in lower or "sign in" in lower or "cookies" in lower or "rate-limit" in lower:
        return (
            "AUTH_REQUIRED",
            "Platform meminta login atau membatasi akses otomatis dari server. Tempel caption atau unggah screenshot postingannya di bawah.",
        )
    if "private" in lower or "unavailable" in lower or "not available" in lower:
        return (
            "PRIVATE_POST",
            "Postingan bersifat privat atau tidak dapat diakses secara publik. Tempel caption atau unggah screenshot di bawah.",
        )
    if "unsupported url" in lower:
        return (
            "UNSUPPORTED_URL",
            "Tautan ini belum didukung penarikan otomatis. Tempel teks resep atau unggah foto masakannya di bawah.",
        )
    return (
        "EXTRACTION_FAILED",
        "Gagal menarik isi postingan secara otomatis. Tempel caption atau unggah screenshot di bawah untuk tetap meracik resep.",
    )


@app.get("/health")
def health():
    return {
        "ok": True,
        "yt_dlp_version": yt_dlp.version.__version__,
        "ffmpeg_available": shutil.which("ffmpeg") is not None,
        "cookies_configured": bool(os.getenv("YTDLP_COOKIES_FILE", "").strip()),
    }


@app.post("/extract-url", response_model=ExtractUrlResponse)
def extract_url(
    payload: ExtractUrlRequest,
    x_worker_secret: Optional[str] = Header(default=None),
):
    expected_secret = os.getenv("WORKER_SHARED_SECRET", "").strip()
    if expected_secret:
        if not x_worker_secret or not hmac.compare_digest(x_worker_secret, expected_secret):
            raise HTTPException(status_code=401, detail="Unauthorized worker secret.")

    try:
        validated_url = validate_public_url(payload.url)
    except ValueError as exc:
        return ExtractUrlResponse(ok=False, code="INVALID_URL", error=str(exc))

    canonical_url = resolve_short_url(validated_url)
    platform = detect_platform(urlparse(canonical_url).hostname or "")

    try:
        with yt_dlp.YoutubeDL(base_ydl_opts()) as ydl:
            info = ydl.extract_info(canonical_url, download=False)
    except Exception as exc:
        code, message = classify_ytdlp_error(str(exc))
        return ExtractUrlResponse(
            ok=False,
            canonical_url=canonical_url,
            platform=platform,
            code=code,
            error=message,
        )

    if not isinstance(info, dict):
        return ExtractUrlResponse(
            ok=False,
            canonical_url=canonical_url,
            platform=platform,
            code="EXTRACTION_FAILED",
            error="Metadata postingan kosong.",
        )

    webpage_url = info.get("webpage_url") or canonical_url
    final_canonical = clean_url(str(webpage_url))
    final_platform = detect_platform(urlparse(final_canonical).hostname or "")

    title = (info.get("title") or "").strip() or None
    raw_caption = (info.get("description") or "").strip() or None
    author_handle = (
        info.get("uploader_id") or info.get("uploader") or info.get("channel") or ""
    ).strip() or None
    thumbnail_url = (info.get("thumbnail") or "").strip() or None
    raw_duration = info.get("duration")
    duration_seconds = int(raw_duration) if isinstance(raw_duration, (int, float)) and raw_duration > 0 else None

    subtitles_text = fetch_best_subtitles(info)
    media_stage: Literal["caption", "subtitles", "audio", "keyframes", "thumbnail"] = (
        "subtitles" if subtitles_text else "caption"
    )
    audio_b64: Optional[str] = None
    audio_mime: Optional[str] = None
    keyframes: list[KeyframePayload] = []

    needs_media = payload.mode == "auto" and not has_sufficient_recipe_text(
        raw_caption, subtitles_text
    )

    if needs_media and (duration_seconds is None or duration_seconds <= MAX_MEDIA_DURATION_SECONDS):
        with tempfile.TemporaryDirectory(prefix="dapursimpan_") as tmp:
            tmpdir = Path(tmp)
            extracted_audio = extract_audio_base64(final_canonical, tmpdir)
            if extracted_audio:
                audio_b64, audio_mime = extracted_audio
                media_stage = "audio"

            if not raw_caption or len(raw_caption) < 60:
                extracted_frames = extract_video_keyframes(final_canonical, duration_seconds, tmpdir)
                if extracted_frames:
                    keyframes = extracted_frames
                    if not audio_b64:
                        media_stage = "keyframes"

    if not keyframes and needs_media:
        thumb_frame = fetch_thumbnail_keyframe(thumbnail_url)
        if thumb_frame:
            keyframes = [thumb_frame]
            if not audio_b64 and not subtitles_text and not raw_caption:
                media_stage = "thumbnail"

    return ExtractUrlResponse(
        ok=True,
        canonical_url=final_canonical,
        platform=final_platform,
        title=title,
        raw_caption=raw_caption,
        subtitles_text=subtitles_text,
        author_handle=author_handle,
        thumbnail_url=thumbnail_url,
        duration_seconds=duration_seconds,
        media_stage=media_stage,
        audio_base64=audio_b64,
        audio_mime_type=audio_mime,
        keyframes=keyframes,
    )
