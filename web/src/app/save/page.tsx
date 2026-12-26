import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { RecipeSaveWorkbench } from "@/components/recipe-save-workbench";
import { getOptionalUser } from "@/lib/supabase/get-user";
import { extractSharedUrl } from "@/lib/url";

export const metadata: Metadata = {
  title: "Simpan Resep",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

async function SavePageContent({
  searchParamsPromise,
}: {
  searchParamsPromise: PageProps<"/save">["searchParams"];
}) {
  const [user, params] = await Promise.all([
    getOptionalUser(),
    searchParamsPromise,
  ]);

  const title = firstParam(params.title);
  const text = firstParam(params.text);
  const url = firstParam(params.url);

  const hasSharedPayload = Boolean(title || text || url);
  const parsed = extractSharedUrl({ title, text, url });

  const initialSourceUrl = parsed?.normalizedUrl ?? "";
  const remainingText = [title, text]
    .filter((value): value is string => Boolean(value && value.trim().length > 0))
    .join("\n")
    .replace(parsed?.rawUrl ?? "", "")
    .trim();

  if (!user) {
    const query = new URLSearchParams();
    if (title) query.set("title", title);
    if (text) query.set("text", text);
    if (url) query.set("url", url);
    const returnTo = query.toString() ? `/save?${query.toString()}` : "/save";

    return (
      <AppShell userEmail={null}>
        <section className="mx-auto flex max-w-lg flex-col gap-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:my-6 sm:p-8">
          <div>
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[1.75rem]">
              Masuk untuk menyimpan resep
            </h1>
            <p className="mt-2 text-sm leading-6 text-[var(--ink-secondary)]">
              {parsed
                ? `Tautan ${parsed.platform} sudah tertangkap. Masuk dulu supaya hasilnya tersimpan langsung ke koleksi pribadimu.`
                : "Masuk dengan akun DapurSimpan agar tautan, caption, atau foto masakan bisa diracik dan disimpan."}
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--ink-secondary)]">
              Setelah masuk, kamu akan langsung kembali ke halaman ini tanpa
              kehilangan tautan yang dibagikan.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(returnTo)}`}
              className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              Masuk dan Lanjutkan
            </Link>
            <Link
              href={`/login?mode=register&next=${encodeURIComponent(returnTo)}`}
              className="ds-transition inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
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
            Simpan Resep
          </h1>
          <p className="text-sm leading-6 text-[var(--ink-secondary)]">
            Tarik otomatis dari tautan TikTok, Instagram, atau YouTube, tempel
            caption dan foto, atau catat manual.
          </p>
        </header>

        <RecipeSaveWorkbench
          initialSourceUrl={initialSourceUrl}
          initialCaption={remainingText}
          detectedPlatform={parsed?.platform ?? null}
          fromShareTarget={hasSharedPayload}
        />
      </div>
    </AppShell>
  );
}

export default function SavePage({ searchParams }: PageProps<"/save">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-[var(--ink-secondary)]">
          Menyiapkan halaman simpan resep...
        </div>
      }
    >
      <SavePageContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
