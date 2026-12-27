-- Note sur 5, coup de cœur, solo ou à deux. SQL Editor > New query > Run.
-- Peut être relancé sans erreur et ne touche pas aux créations existantes.
-- Les règles RLS et les GRANT de la table s'appliquent aussi à ces colonnes.
alter table public.creations
  add column if not exists evaluation numeric(2,1)
    check (evaluation between 1 and 5 and evaluation * 2 = trunc(evaluation * 2)),
  add column if not exists coup_de_coeur boolean not null default false,
  add column if not exists a_deux boolean not null default false;
