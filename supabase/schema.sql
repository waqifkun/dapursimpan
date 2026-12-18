-- =============================================================================
-- Schema Supabase: Aplikasi Resep Makanan Berbasis AI
-- Jalankan seluruh file ini di Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Extensions
create extension if not exists "pgcrypto" with schema extensions;
create extension if not exists "vector" with schema extensions;

-- 2. Helper Trigger untuk updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 3. Tabel source_posts (Cache postingan sosmed & status ekstraksi)
-- Dipisah dari `recipes` agar URL yang sama tidak perlu di-scrape & diproses AI dua kali.
-- Penulisan dilakukan oleh server/worker menggunakan service_role key.
create table if not exists public.source_posts (
  id uuid primary key default extensions.gen_random_uuid(),
  canonical_url text not null unique,
  original_url text,
  platform text not null check (platform in ('tiktok', 'instagram', 'youtube', 'manual')),
  raw_caption text,
  audio_transcript text,
  thumbnail_url text,
  author_handle text,
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'processing', 'completed', 'failed')),
  error_message text,
  ai_raw_output jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_source_posts_updated_at on public.source_posts;
create trigger trg_source_posts_updated_at
  before update on public.source_posts
  for each row execute function public.set_updated_at();

-- 4. Tabel recipes (Koleksi resep milik masing-masing user)
-- Dimensi vector(768) cocok untuk Gemini embeddings (outputDimensionality: 768)
-- dan lebih hemat ruang penyimpanan di Supabase Free Tier.
create table if not exists public.recipes (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_post_id uuid references public.source_posts(id) on delete set null,
  title text not null check (length(trim(title)) > 0),
  description text,
  source_type text not null default 'extracted'
    check (source_type in ('extracted', 'ai_reconstructed', 'manual')),
  servings integer not null default 2 check (servings > 0),
  total_time_minutes integer check (total_time_minutes is null or total_time_minutes >= 0),
  status text not null default 'saved'
    check (status in ('saved', 'cooked', 'favorite')),
  thumbnail_url text,
  embedding extensions.vector(768),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_recipes_updated_at on public.recipes;
create trigger trg_recipes_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

-- 5. Tabel recipe_ingredients (Terstruktur untuk scale porsi & cari bahan kulkas)
create table if not exists public.recipe_ingredients (
  id uuid primary key default extensions.gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  normalized_name text generated always as (lower(trim(name))) stored,
  amount double precision check (amount is null or amount >= 0),
  unit text,
  notes text,
  order_index integer not null default 0
);

-- 6. Tabel recipe_steps (Langkah masak & durasi timer opsional)
create table if not exists public.recipe_steps (
  id uuid primary key default extensions.gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  step_number integer not null check (step_number > 0),
  instruction text not null check (length(trim(instruction)) > 0),
  timer_seconds integer check (timer_seconds is null or timer_seconds > 0),
  unique (recipe_id, step_number)
);

-- 7. Tabel recipe_notes (Catatan pribadi & hasil merge varian dari resep duplikat)
create table if not exists public.recipe_notes (
  id uuid primary key default extensions.gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  source_post_id uuid references public.source_posts(id) on delete set null,
  note text not null check (length(trim(note)) > 0),
  created_at timestamptz not null default now()
);

-- 8. Tabel tags & recipe_tags (Many-to-many)
create table if not exists public.tags (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null unique
    check (name = lower(trim(name)) and length(name) > 0)
);

create table if not exists public.recipe_tags (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (recipe_id, tag_id)
);

-- 9. Indexes
create index if not exists idx_recipes_user_created
  on public.recipes (user_id, created_at desc);

create index if not exists idx_recipes_user_source_post
  on public.recipes (user_id, source_post_id)
  where source_post_id is not null;

-- HNSW bisa langsung dibuat di tabel kosong (berbeda dengan IVFFlat)
create index if not exists idx_recipes_embedding_hnsw
  on public.recipes
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists idx_recipe_ingredients_recipe
  on public.recipe_ingredients (recipe_id, order_index);

create index if not exists idx_recipe_ingredients_normalized_name
  on public.recipe_ingredients (normalized_name);

create index if not exists idx_recipe_steps_recipe
  on public.recipe_steps (recipe_id, step_number);

create index if not exists idx_recipe_notes_recipe
  on public.recipe_notes (recipe_id, created_at desc);

create index if not exists idx_recipe_tags_tag
  on public.recipe_tags (tag_id);

-- 10. Row Level Security (RLS)
alter table public.source_posts enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.recipe_notes enable row level security;
alter table public.tags enable row level security;
alter table public.recipe_tags enable row level security;

-- source_posts: user hanya bisa membaca postingan yang terhubung ke resep/catatannya sendiri
drop policy if exists "Users can view linked source posts" on public.source_posts;
create policy "Users can view linked source posts"
  on public.source_posts for select
  to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.source_post_id = source_posts.id
        and r.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.recipe_notes rn
      join public.recipes r on r.id = rn.recipe_id
      where rn.source_post_id = source_posts.id
        and r.user_id = (select auth.uid())
    )
  );

-- recipes: akses penuh hanya untuk pemilik resep
drop policy if exists "Users can select own recipes" on public.recipes;
create policy "Users can select own recipes"
  on public.recipes for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can insert own recipes" on public.recipes;
create policy "Users can insert own recipes"
  on public.recipes for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update own recipes" on public.recipes;
create policy "Users can update own recipes"
  on public.recipes for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can delete own recipes" on public.recipes;
create policy "Users can delete own recipes"
  on public.recipes for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- recipe_ingredients
drop policy if exists "Users can manage ingredients of own recipes" on public.recipe_ingredients;
create policy "Users can manage ingredients of own recipes"
  on public.recipe_ingredients for all
  to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_ingredients.recipe_id
        and r.user_id = (select auth.uid())
    )
  );

-- recipe_steps
drop policy if exists "Users can manage steps of own recipes" on public.recipe_steps;
create policy "Users can manage steps of own recipes"
  on public.recipe_steps for all
  to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_steps.recipe_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_steps.recipe_id
        and r.user_id = (select auth.uid())
    )
  );

-- recipe_notes
drop policy if exists "Users can manage notes of own recipes" on public.recipe_notes;
create policy "Users can manage notes of own recipes"
  on public.recipe_notes for all
  to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_notes.recipe_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_notes.recipe_id
        and r.user_id = (select auth.uid())
    )
  );

-- tags: shared catalog, user bisa membaca & menambah tag baru
drop policy if exists "Authenticated users can view tags" on public.tags;
create policy "Authenticated users can view tags"
  on public.tags for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can create tags" on public.tags;
create policy "Authenticated users can create tags"
  on public.tags for insert
  to authenticated
  with check (true);

-- recipe_tags
drop policy if exists "Users can manage tags of own recipes" on public.recipe_tags;
create policy "Users can manage tags of own recipes"
  on public.recipe_tags for all
  to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_tags.recipe_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_tags.recipe_id
        and r.user_id = (select auth.uid())
    )
  );

-- 11. RPC: Pencarian kemiripan resep (Lapis 2 Smart Duplicate Detection)
-- security invoker memastikan RLS `recipes` tetap aktif secara otomatis.
create or replace function public.match_similar_recipes(
  query_embedding extensions.vector(768),
  match_threshold double precision default 0.85,
  match_count integer default 5
)
returns table (
  id uuid,
  title text,
  status text,
  source_type text,
  thumbnail_url text,
  created_at timestamptz,
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    r.id,
    r.title,
    r.status,
    r.source_type,
    r.thumbnail_url,
    r.created_at,
    1 - (r.embedding <=> query_embedding) as similarity
  from public.recipes r
  where r.user_id = (select auth.uid())
    and r.embedding is not null
    and 1 - (r.embedding <=> query_embedding) >= match_threshold
  order by r.embedding <=> query_embedding
  limit match_count;
$$;

-- 12. Explicit Grants untuk role authenticated & service_role
grant usage on schema public to authenticated, service_role;

grant select on public.source_posts to authenticated;
grant select, insert, update, delete on public.recipes to authenticated;
grant select, insert, update, delete on public.recipe_ingredients to authenticated;
grant select, insert, update, delete on public.recipe_steps to authenticated;
grant select, insert, update, delete on public.recipe_notes to authenticated;
grant select, insert on public.tags to authenticated;
grant select, insert, update, delete on public.recipe_tags to authenticated;

grant all on all tables in schema public to service_role;

grant execute on function public.match_similar_recipes(
  extensions.vector,
  double precision,
  integer
) to authenticated, service_role;
