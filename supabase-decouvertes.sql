-- ⚠️ Installation d'origine : ne pas relancer après supabase-deux-comptes.sql.
-- Page « À découvrir ». À coller dans Supabase : SQL Editor > New query > Run.
-- Peut être relancé sans erreur et ne touche pas à tes créations.

create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom        text not null check (char_length(trim(nom)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists categories_nom on public.categories (user_id, lower(nom));

create table if not exists public.decouvertes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  categorie    text not null check (categorie in ('film', 'serie', 'livre', 'musique', 'perso')),
  categorie_id uuid,
  titre        text not null check (char_length(trim(titre)) between 1 and 200),
  auteur       text not null default '' check (char_length(auteur) <= 200),
  image_url    text not null default '' check (image_url = '' or (image_url like 'https://%' and char_length(image_url) <= 1000)),
  lien         text not null default '' check (lien = '' or (lien like 'https://%' and char_length(lien) <= 1000)),
  statut       text not null default 'a_decouvrir' check (statut in ('a_decouvrir', 'decouvert')),
  created_at   timestamptz not null default now(),
  -- une catégorie personnalisée a un identifiant, les autres non
  check ((categorie = 'perso') = (categorie_id is not null)),
  -- et elle doit t'appartenir
  foreign key (categorie_id, user_id) references public.categories (id, user_id)
);
create index if not exists decouvertes_user_date on public.decouvertes (user_id, created_at desc);

-- GRANT : seules les personnes connectées atteignent les tables
revoke all on table public.categories, public.decouvertes from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, delete on table public.categories to authenticated;
grant select, insert, update, delete on table public.decouvertes to authenticated;

-- RLS : chacun ne voit et ne change que ses propres lignes
alter table public.categories enable row level security;
alter table public.decouvertes enable row level security;

drop policy if exists "ses categories" on public.categories;
create policy "ses categories" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "ses decouvertes" on public.decouvertes;
create policy "ses decouvertes" on public.decouvertes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
