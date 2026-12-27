import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { CookIdeasWizard } from "@/components/cook-ideas-wizard";
import { getOptionalUser } from "@/lib/supabase/get-user";

export const metadata: Metadata = {
  title: "Masak Apa?",
};

async function CookIdeasPageContent() {
  const user = await getOptionalUser();

  if (!user) {
    return (
      <AppShell userEmail={null}>
        <section className="mx-auto flex max-w-lg flex-col gap-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:my-6 sm:p-8">
          <div>
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[1.75rem]">
              Masuk untuk cari ide masak
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--ink-secondary)]">
              DapurSimpan akan mencocokkan bahan di kulkasmu dengan koleksi
              resep yang sudah kamu simpan, lalu meracik 3 ide menu baru sesuai
              alat masak dan seleramu.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href={`/login?next=${encodeURIComponent("/masak-apa")}`}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] sm:w-auto"
            >
              Masuk dan Mulai
            </Link>
            <Link
              href={`/login?mode=register&next=${encodeURIComponent("/masak-apa")}`}
              className="ds-transition inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] sm:w-auto"
            >
              Buat Akun Baru
            </Link>
          </div>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell userEmail={user.email ?? null}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="font-editorial text-[clamp(1.75rem,4vw,2.4rem)] leading-tight font-semibold tracking-tight text-[var(--ink-primary)]">
            Masak Apa?
          </h1>
          <p className="text-sm leading-6 text-[var(--ink-secondary)]">
            Pilih selera, konfirmasi alat masak, lalu masukkan bahan yang ada.
            Kami carikan dari koleksimu sekaligus 3 ide menu baru.
          </p>
        </header>

        <CookIdeasWizard />
      </div>
    </AppShell>
  );
}

export default function CookIdeasPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-[var(--ink-secondary)]">
          Menyiapkan halaman Masak Apa?...
        </div>
      }
    >
      <CookIdeasPageContent />
    </Suspense>
  );
}
