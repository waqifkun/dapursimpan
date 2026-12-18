# Panduan Deploy & Pasang PWA DapurSimpan (Tahap 5)

Panduan ringkas untuk menayangkan **DapurSimpan** ke internet (HTTPS wajib agar tombol Share Android PWA bekerja) menggunakan tier gratis:
- **Web App (`web/`):** Vercel Hobby (gratis)
- **Media Worker (`worker/`):** Render Free (Docker) atau Google Cloud Run (free tier)
- **Database & Auth:** Supabase (sudah aktif di project `Resep-instagram`)

---

## 1. Push Repository ke GitHub

Buat repository kosong baru di GitHub (misal `dapursimpan`, boleh Private), lalu jalankan di Terminal:

```bash
cd ~/Documents/"aplikasi resep makanan"
git remote add origin https://github.com/USERNAME_KAMU/dapursimpan.git
git push -u origin main
```

Pastikan `web/.env.local`, `web/node_modules`, dan `worker/.venv` tidak ikut ter-commit (sudah diabaikan otomatis oleh `.gitignore`).

---

## 2. Deploy Worker Python (`yt-dlp` + `ffmpeg`)

### Opsi A: Render (Paling Cepat, 1-Klik lewat `render.yaml`)
1. Masuk ke [dashboard.render.com](https://dashboard.render.com) -> **New +** -> **Blueprint**.
2. Pilih repository GitHub `dapursimpan` -> Render otomatis membaca [render.yaml](render.yaml).
3. Klik **Apply** dan tunggu build Docker selesai (~2 sampai 4 menit).
4. Setelah aktif, salin 2 nilai dari halaman service `dapursimpan-worker`:
   - **Service URL**, misal `https://dapursimpan-worker.onrender.com` (tes `/health` di browser -> harus muncul `{"ok":true,"ffmpeg_available":true,...}`).
   - **Environment -> `WORKER_SHARED_SECRET`** (sudah dibuat otomatis oleh Render).

*Catatan Free Tier Render:* service gratis akan tidur jika tidak dipakai 15 menit (request pertama butuh ~20 sampai 40 detik untuk bangun). Untuk tanpa cold-start panjang, pakai Opsi B (Cloud Run).

### Opsi B: Google Cloud Run (Free Tier Lega & Lebih Cepat)
Jika punya akun Google Cloud & `gcloud` CLI:

```bash
cd ~/Documents/"aplikasi resep makanan"
gcloud run deploy dapursimpan-worker \
  --source ./worker \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --memory 1Gi \
  --set-env-vars WORKER_SHARED_SECRET=ISI_SECRET_ACAK_PANJANG
```

---

## 3. Deploy Web Next.js PWA ke Vercel

1. Masuk ke [vercel.com/new](https://vercel.com/new) dan import repository GitHub `dapursimpan`.
2. **Penting:** pada **Root Directory**, klik **Edit** lalu pilih folder **`web`**.
3. Tambahkan **Environment Variables** berikut:
   - `NEXT_PUBLIC_SUPABASE_URL` (contoh: `https://oetuvsvzajbndbijhvzn.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `WORKER_URL` (URL dari Langkah 2, tanpa garis miring di akhir)
   - `WORKER_SHARED_SECRET` (samakan persis dengan secret di Langkah 2)
4. Klik **Deploy**.
5. Setelah live (misal `https://dapursimpan.vercel.app`), buka `https://dapursimpan.vercel.app/api/health` untuk memastikan keempat status `Configured` bernilai `true`.

---

## 4. Daftarkan Domain Produksi di Supabase Auth

Buka **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** `https://domain-vercel-kamu.vercel.app`
- **Redirect URLs:** tambahkan `https://domain-vercel-kamu.vercel.app/**`

---

## 5. Pasang PWA di HP Android (Tombol Share Langsung!)

1. Buka `https://domain-vercel-kamu.vercel.app` lewat **Google Chrome di HP Android**.
2. Login dengan akun DapurSimpan kamu.
3. Ketuk tombol **"Pasang App"** pada banner hijau yang muncul di halaman Koleksi (atau ketuk menu **⋮** Chrome -> **Install app / Tambahkan ke layar utama**).
4. Tunggu beberapa detik sampai Android memasang aplikasi **DapurSimpan** (ikon `DS` hijau muncul di home screen).
5. **Uji Tombol Share:** buka TikTok, Instagram Reels, atau YouTube Shorts -> ketuk **Share** -> pilih **DapurSimpan** -> halaman `/save` otomatis terbuka dengan tautan terisi dan siap ditarik!

---

## Bonus: Tombol Share 2-Tap di iPhone (Apple Shortcuts)

Karena Safari iOS belum mendukung `Web Share Target` secara bawaan untuk PWA, kamu tetap bisa mendapat pengalaman Share 2-tap di iPhone dalam 1 menit:
1. Buka aplikasi **Shortcuts** di iPhone -> ketuk **`+`** (buat shortcut baru, beri nama `Simpan ke DapurSimpan`).
2. Ketuk ikon **i** di bawah -> aktifkan **Show in Share Sheet** -> atur menerima **URLs** dan **Text**.
3. Tambahkan 2 aksi berurutan:
   - **URL Encode** -> input: `Shortcut Input`
   - **Open URLs** -> isi: `https://domain-vercel-kamu.vercel.app/save?text=` lalu tempel variabel `URL Encoded Text`.
4. Selesai! Sekarang dari TikTok/IG di iPhone, ketuk **Share** -> pilih **Simpan ke DapurSimpan**.
