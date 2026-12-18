import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { RecipeCollection } from "@/components/recipe-collection";
import { getOptionalUser } from "@/lib/supabase/get-user";

async function HomeContent() {
  const user = await getOptionalUser();

  if (user) {
    return (
      <AppShell userEmail={user.email ?? null}>
        <RecipeCollection />
      </AppShell>
    );
  }

  return (
    <AppShell
      userEmail={null}
      headerBandContent={
        <div className="max-w-2xl py-4 sm:py-6">
          <h1 className="text-[clamp(1.75rem,4vw,2.5rem)] leading-[1.15] font-bold tracking-tight text-[var(--header-band-ink)]">
            Simpan resep dari postingan masakan sebelum tenggelam di archive.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-[var(--header-band-muted)] sm:text-base">
            Tarik otomatis dari tautan TikTok, Instagram, dan YouTube, rapikan
            caption atau foto tanpa takaran, deteksi resep duplikat, dan masak
            dengan mode layar penuh.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/login"
              className="ds-transition inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-[#144928] hover:bg-[#E6F4EA]"
            >
              Masuk ke Koleksi
            </Link>
            <Link
              href="/login?mode=register"
              className="ds-transition inline-flex min-h-12 items-center justify-center rounded-full border border-white/40 bg-white/10 px-6 text-sm font-semibold text-[var(--header-band-ink)] hover:bg-white/20"
            >
              Buat Akun Baru
            </Link>
          </div>
        </div>
      }
    >
      <section
        aria-labelledby="workflow-heading"
        className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
      >
        <h2
          id="workflow-heading"
          className="border-b border-[var(--border-hairline)] pb-3 text-base font-bold text-[var(--ink-primary)]"
        >
          Alur kerja di DapurSimpan
        </h2>

        <ol className="mt-5 flex flex-col">
          {[
            {
              tag: "Tarik URL",
              title: "Bagikan tautan TikTok, Instagram, atau YouTube",
              body: "Worker yt-dlp menarik caption, subtitle, suara voiceover, atau frame video secara otomatis; tersedia form tempel caption jika postingan bersifat privat.",
            },
            {
              tag: "Racik AI",
              title: "Susun bahan terstruktur dan takaran estimasi",
              body: "Gemini mengubah caption panjang atau foto hidangan tanpa takaran menjadi daftar bahan, satuan baku, durasi timer, dan label Estimasi AI bila diperkirakan.",
            },
            {
              tag: "Cek Mirip",
              title: "Sorot duplikat sebelum koleksi menumpuk",
              body: "Tautan yang sama persis atau resep dengan bahan serupa lewat pgvector langsung ditampilkan beserta ringkasan bedanya untuk dibuka atau digabung jadi varian.",
            },
            {
              tag: "Masak",
              title: "Cari bahan kulkas, skala porsi, dan Mode Masak",
              body: "Saring koleksi dari bahan yang tersedia di rumah, ubah porsi otomatis, lalu jalankan langkah layar penuh dengan timer hitung mundur.",
            },
          ].map((item, idx, arr) => (
            <li key={item.tag} className="relative flex gap-4 pb-6 last:pb-0">
              <div className="flex w-16 shrink-0 flex-col items-end pt-0.5 text-xs font-semibold text-[var(--ink-secondary)]">
                {item.tag}
              </div>
              <div className="relative flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full bg-[var(--accent)]"
                />
                {idx < arr.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="mt-1 w-0 flex-1 border-l-2 border-dashed border-[var(--border-control)]"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <p className="text-sm font-bold text-[var(--ink-primary)] sm:text-base">
                  {item.title}
                </p>
                <p className="mt-1 text-sm leading-6 text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-[var(--ink-secondary)]">
          Memuat DapurSimpan...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
