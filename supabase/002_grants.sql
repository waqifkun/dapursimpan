-- =============================================================================
-- Migrasi 002: Explicit Table & Function Grants untuk role `authenticated`
-- Jalankan di Supabase Dashboard -> SQL Editor jika muncul error:
-- "permission denied for table recipes" (code 42501)
-- =============================================================================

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
