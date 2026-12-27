-- ⚠️ Installation d'origine : ne pas relancer après supabase-deux-comptes.sql.
-- À coller dans Supabase : SQL Editor > New query > Run.
-- À exécuter une seule fois.

create table public.creations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date       date not null default current_date,
  titre      text not null check (char_length(trim(titre)) between 1 and 120),
  type       text not null check (char_length(type) between 1 and 40),
  note       text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create index creations_user_date on public.creations (user_id, date desc);

-- GRANT : qui a le droit d'atteindre la table par l'API.
-- Seules les personnes connectées (authenticated) ; les visiteurs (anon) n'ont rien.
revoke all on table public.creations from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.creations to authenticated;

-- RLS : quelles lignes chacun peut voir ou changer. Ici : uniquement les siennes.
alter table public.creations enable row level security;

create policy "lire ses creations" on public.creations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ajouter ses creations" on public.creations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "modifier ses creations" on public.creations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "supprimer ses creations" on public.creations
  for delete to authenticated
  using ((select auth.uid()) = user_id);
