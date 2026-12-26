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
    <AppShell userEmail={null}>
      <div className="flex flex-col gap-12 pt-2 sm:gap-16 sm:pt-6">
        <section className="grid grid-cols-1 gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div className="flex flex-col items-start">
            <h1 className="font-editorial text-[clamp(2.1rem,5vw,3.35rem)] leading-[1.08] font-semibold tracking-tight text-[var(--ink-primary)]">
              Simpan resep masakan sebelum tenggelam di archive.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-[var(--ink-secondary)]">
              Bagikan tautan TikTok, Instagram, atau YouTube, atau unggah foto
              hidangan tanpa takaran. DapurSimpan merapikannya jadi daftar bahan
              siap masak, menyorot resep mirip di koleksimu, dan menemani di
              dapur dengan Mode Masak.
            </p>
            <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                href="/login"
                className="ds-transition inline-flex min-h-12 items-center justify-center rounded-lg bg-[var(--accent)] px-6 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
              >
                Masuk ke Koleksi
              </Link>
              <Link
                href="/login?mode=register"
                className="ds-transition inline-flex min-h-12 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-6 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Buat Akun Baru
              </Link>
            </div>
          </div>

          <aside
            aria-label="Contoh tampilan kartu resep"
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3 text-xs">
              <span className="font-medium text-[var(--ink-secondary)]">
                Contoh kartu resep
              </span>
              <span className="rounded-md bg-[var(--ai-bg)] px-2 py-0.5 font-semibold text-[var(--ai-ink)]">
                Estimasi AI
              </span>
            </div>

            <div className="pt-4">
              <p className="font-editorial text-2xl leading-snug font-semibold text-[var(--ink-primary)]">
                Ayam Bakar Madu Ketumbar
              </p>
              <p className="tabular-nums mt-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                35 menit · 2 porsi · 6 bahan inti
              </p>

              <ul className="mt-5 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)] text-sm">
                {[
                  ["500 gram", "paha ayam fillet"],
                  ["2 sdm", "madu murni"],
                  ["1 sdt", "ketumbar sangrai"],
                  ["3 siung", "bawang putih, haluskan"],
                ].map(([qty, name]) => (
                  <li
                    key={name}
                    className="flex items-baseline justify-between gap-3 py-2.5"
                  >
                    <span className="text-[var(--ink-primary)]">{name}</span>
                    <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-secondary)]">
                      {qty}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="mt-4 text-xs leading-5 text-[var(--ink-secondary)]">
                Takaran otomatis berubah saat jumlah porsi disesuaikan, lengkap
                dengan timer di tiap langkah masak.
              </p>
            </div>
          </aside>
        </section>

        <section
          aria-labelledby="capabilities-heading"
          className="border-t border-[var(--border-hairline)] pt-8 sm:pt-10"
        >
          <h2 id="capabilities-heading" className="sr-only">
            Cara kerja DapurSimpan
          </h2>

          <ol className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
            {[
              {
                num: "01",
                title: "Tarik dari tautan atau foto",
                body: "Bagikan langsung dari TikTok, Instagram, atau YouTube lewat menu Share Android, atau tempel caption dan foto makanan tanpa resep.",
              },
              {
                num: "02",
                title: "Sorot duplikat sebelum menumpuk",
                body: "Tautan yang sama persis atau resep dengan bahan serupa langsung ditandai beserta ringkasan bedanya, bisa dibuka atau digabung jadi varian.",
              },
              {
                num: "03",
                title: "Cari bahan kulkas lalu masak",
                body: "Ketik bahan yang tersedia di rumah untuk menyaring koleksi, atur jumlah porsi, lalu jalankan Mode Masak layar penuh bertimer.",
              },
            ].map((item) => (
              <li key={item.num} className="flex flex-col gap-2">
                <span className="font-editorial text-2xl font-medium italic text-[var(--spice)]">
                  {item.num}
                </span>
                <h3 className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h3>
                <p className="text-sm leading-6 text-[var(--ink-secondary)]">
                  {item.body}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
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
