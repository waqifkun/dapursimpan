# Blueprint Aplikasi Resep Makanan Berbasis AI

Dokumen ini berisi rancangan arsitektur, struktur database (ERD), alur data, UI/UX, dan roadmap pengembangan aplikasi web (PWA) penyimpan dan pembuat resep otomatis dari postingan media sosial.

---

## 1. Ringkasan Produk

### Masalah yang Diselesaikan
1. **Kuburan Bookmark:** Postingan masakan yang disimpan di Instagram/TikTok menumpuk di *archive*, sulit dicari saat ingin memasak, dan berakhir lupa.
2. **Postingan Tanpa Resep:** Banyak konten kreator hanya mengunggah video masak/ASMR/foto makanan tanpa menulis takaran atau langkah pembuatan.
3. **Duplikasi Resep:** Pengguna sering menyimpan resep masakan yang sama berulang kali dari kreator berbeda tanpa sadar sudah pernah menyimpannya.

### Solusi Utama
- **Android-First PWA (`Web Share Target`):** Pengguna cukup klik *Share* dari TikTok/IG/YouTube langsung ke aplikasi tanpa *copy-paste* manual.
- **AI Extractor & Reconstructor:**
  - *Extractor:* Merapikan resep dari caption atau transkrip suara (*voiceover*) video.
  - *Reconstructor:* Menebak bahan dan langkah masak dari visual video/foto jika kreator tidak menyertakan resep (ditandai sebagai `AI-Estimated`).
- **Smart Duplicate Detection (Highlight & Path):** Mendeteksi resep mirip secara semantik, menampilkan *highlight* ke resep lama beserta ringkasan perbedaannya, dan memberi opsi untuk menggabungkan sebagai varian.

---

## 2. Arsitektur & Tech Stack

| Layer | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Frontend & API** | Next.js (App Router), TypeScript, Tailwind CSS, `shadcn/ui` | Satu codebase untuk UI dan API; mendukung PWA `share_target` di Android. |
| **Database & Auth** | Supabase (PostgreSQL, `pgvector`, Auth, Storage, Realtime) | Mendukung relasional data, pencarian kemiripan vektor (`pgvector`), dan status proses *real-time*. |
| **AI & Embeddings** | Vercel AI SDK + Google Gemini Flash | Mendukung input multimodal (teks, audio, video) dan *Structured Output* (JSON) dengan biaya rendah. |
| **Media Extractor** | Python (FastAPI) + `yt-dlp` + `ffmpeg` (Cloud Run / Railway / Fly.io) | Berjalan terpisah dari Vercel agar bebas *timeout* saat menarik metadata/audio/keyframe dari URL sosmed. |
| **Background Queue** | Trigger.dev / Inngest (opsional untuk skala lanjut) | Menangani antrian proses ekstraksi agar UI tidak *blocking*. |

```text
[TikTok / IG / YT]
       │ (Share Sheet Android)
       ▼
[Next.js PWA (/save)] ──► [Supabase Auth & DB]
       │                          ▲
       │ (Trigger Job)            │ (Simpan JSON + Embedding)
       ▼                          │
[Worker: FastAPI + yt-dlp] ──► [Gemini Flash AI]
```

---

## 3. Struktur Database (ERD)

Prinsip utama: **memisahkan data postingan asli (`source_posts`) dengan koleksi resep milik pengguna (`recipes`)** agar link yang sama tidak perlu di-scrape dan diproses AI berulang kali.

```mermaid
erDiagram
    users ||--o{ recipes : owns
    source_posts ||--o{ recipes : "extracted into"
    recipes ||--|{ recipe_ingredients : contains
    recipes ||--|{ recipe_steps : has
    recipes ||--o{ recipe_notes : "has variants/notes"
    source_posts ||--o{ recipe_notes : "referenced by"
    recipes }o--o{ tags : "labeled with"

    source_posts {
        uuid id PK
        text canonical_url UK
        text platform "tiktok | instagram | youtube | manual"
        text raw_caption
        text audio_transcript
        text thumbnail_url
        text extraction_status "pending | processing | completed | failed"
        jsonb ai_raw_output
        timestamptz created_at
    }

    recipes {
        uuid id PK
        uuid user_id FK
        uuid source_post_id FK "nullable"
        text title
        text source_type "extracted | ai_reconstructed | manual"
        int servings
        int total_time_minutes
        text status "saved | cooked | favorite"
        vector embedding "pgvector(1536 / 768)"
        timestamptz created_at
    }

    recipe_ingredients {
        uuid id PK
        uuid recipe_id FK
        text name "nama bersih untuk pencarian kulkas"
        float amount "nullable (misal: secukupnya)"
        text unit
        text notes
        int order_index
    }

    recipe_steps {
        uuid id PK
        uuid recipe_id FK
        int step_number
        text instruction
        int timer_seconds "nullable"
    }

    recipe_notes {
        uuid id PK
        uuid recipe_id FK
        uuid source_post_id FK "nullable (path ke video varian)"
        text note
        timestamptz created_at
    }

    tags {
        uuid id PK
        text name UK
    }
```

---

## 4. Alur Data & Pipeline Ekstraksi

### A. Tahap Ingest (`/api/ingest`)
1. **Normalisasi URL:** Ekstrak URL bersih dari teks Share Sheet menggunakan Regex, lalu *unshorten* link pendek (misal `vt.tiktok.com` → URL kanonik) dan hapus parameter pelacakan.
2. **Cek Cache `source_posts`:**
   - Jika `canonical_url` sudah ada dengan status `completed`, langsung gunakan `ai_raw_output` tanpa memanggil `yt-dlp` atau AI lagi.
   - Jika belum ada, buat baris baru (`status: pending`) dan kirim tugas ke Worker.

### B. Strategi Ekstraksi Berjenjang (Waterfall)
Worker mengeksekusi urutan berikut untuk menghemat kuota & waktu:
1. **Cek Caption & Metadata:** Ambil teks deskripsi postingan via `yt-dlp`.
2. **Cek Audio/Voiceover:** Jika caption tidak memuat resep lengkap, unduh audio saja (`-x`), lalu kirim ke Gemini untuk transkripsi dan ekstraksi resep.
3. **Cek Visual (Fallback AI Reconstructor):** Jika video hanya berisi musik/ASMR tanpa teks resep, ambil video resolusi rendah / *keyframes* lalu minta Gemini menebak bahan dan langkah masak. Tandai hasil sebagai `ai_reconstructed`.
4. **Fallback Manual:** Jika URL gagal ditarik (akun *private* atau diblokir IP), ubah status menjadi `failed` dan minta pengguna menempel caption atau mengunggah *screenshot* secara manual di UI.

### C. Deteksi Duplikat 2 Lapis (Highlight & Path)
Sebelum menyimpan ke tabel `recipes`:
1. **Lapis 1 (Exact Match):** Cek apakah `source_post_id` sudah dimiliki oleh `user_id` tersebut.
2. **Lapis 2 (Semantic Match):** Buat *embedding* dari `title + daftar bahan utama`, lalu cari kemiripan di `recipes` milik pengguna via `pgvector` (*cosine similarity* > 0.85).
3. **AI Diff:** Jika ditemukan resep mirip, minta AI merangkum perbedaan singkat antara resep lama dan resep baru (misal: *"Resep baru menambahkan madu dan saus tiram"*).

---

## 5. Alur Layar (UI/UX Mobile-First)

### 1. Layar Share Target & Proses (`/save`)
- **Progress Stepper Real-time:** Mengambil info → Membaca resep → Mengecek koleksi.
- **Fallback Card:** Muncul otomatis jika link gagal ditarik (form tempel caption / upload gambar).
- **Preview Resep Baru (Jika Unik):** Menampilkan hasil terstruktur dengan badge `Dari Kreator` atau `Estimasi AI`, tombol edit cepat, dan `[Simpan ke Koleksi]`.
- **Duplicate Highlight Card (Jika Mirip):**
  - Menampilkan persentase kemiripan + **Highlight & Path** ke resep lama.
  - Menampilkan ringkasan perbedaan (*AI Diff*).
  - **3 Aksi:** `[Buka Resep Lama]` | `[Gabung jadi Varian]` | `[Tetap Simpan Terpisah]`.

### 2. Layar Home / Koleksi (`/`)
- **Smart Search:** Cari berdasarkan judul masakan atau daftar bahan di kulkas (*"telur, kecap, bawang"*).
- **Filter Chips:** `Semua`, `Belum Dicoba`, `Favorit`, `#15menit`, `#anak-kos`.
- **Recipe Grid/List:** Thumbnail, judul, estimasi waktu, status masak, dan jumlah referensi video varian.
- **Floating Action Button (`+`):** Untuk input manual, paste URL, atau upload screenshot.

### 3. Layar Detail & Cooking Mode (`/recipe/[id]`)
- **Mode Detail:**
  - *Path* ke postingan video asli + daftar video varian di bagian Catatan.
  - **Pengatur Porsi (`-` / `+`):** Mengalikan takaran bahan secara otomatis.
  - **Checklist Bahan:** Untuk keperluan belanja.
  - Tombol **`Mulai Masak`**.
- **Cooking Mode:**
  - Layar penuh bebas distraksi dengan ukuran teks besar.
  - Navigasi langkah demi langkah (*swipe* kiri/kanan).
  - Tombol **Timer Otomatis** pada langkah yang memiliki durasi waktu.
  - Tombol akhir: **`Selesai & Tandai Sudah Dimasak`**.

---

## 6. Estimasi Biaya Operasional

| Komponen | Fase MVP / Personal (1–50 User) | Fase Publik / Ramai |
| :--- | :--- | :--- |
| **Next.js (Vercel)** | Gratis (Hobby Tier) | Pro (\$20/bln) jika perlu |
| **Supabase** | Gratis (500MB DB + `pgvector`) | Pro (\$25/bln) agar tidak auto-pause |
| **Worker (`yt-dlp`)** | Gratis (Cloud Run / Render Free) | VPS / Railway (~\$5/bln) |
| **Proxy IG/TikTok** | Gratis (pakai cookies akun tumbal) | Residential Proxy (\$3–\$10/GB) |
| **Gemini Flash API** | Gratis (Google AI Studio Free Tier) | Pay-as-you-go (sangat rendah per request) |

*Catatan hemat:* Konfigurasikan `yt-dlp` agar hanya mengunduh metadata, audio, atau video resolusi terendah (`360p`) guna menghemat bandwidth proxy dan penyimpanan.

---

## 7. Roadmap Implementasi

- **Phase 1 — Foundation:** Setup Next.js PWA (`manifest.json` + `share_target`), konfigurasi Supabase Auth, skema database SQL + `pgvector`.
- **Phase 2 — AI Core & Manual Input:** Integrasi Gemini Flash (*Structured Output*) untuk input teks/screenshot/foto, plus halaman `/` dan `/recipe/[id]`.
- **Phase 3 — URL Auto-Ingest Worker:** Bangun service Python (`FastAPI` + `yt-dlp` + `ffmpeg`) untuk menarik data TikTok/IG/YouTube secara otomatis + UI *Fallback*.
- **Phase 4 — Smart Duplicate & Cooking Mode:** Implementasi pencarian vektor `pgvector`, layar *Duplicate Highlight & Path*, pengatur porsi otomatis, dan *Cooking Mode* dengan timer.
