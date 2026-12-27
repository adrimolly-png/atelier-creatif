-- Deux comptes : chacun consulte l'espace de l'autre, mais ne change que le sien.
-- AVANT : les deux comptes doivent exister (Authentication > Users).
-- Remplace les 4 valeurs à l'étape 1, puis : SQL Editor > New query > Run.
-- Tout se fait d'un bloc : en cas d'erreur, rien n'est modifié.

begin;

-- 1. Les deux comptes. « moi » reçoit toutes les données existantes.
create temp table comptes on commit drop as
select * from (values
  ('moi',   'MON-EMAIL',  'MON-PRENOM'),
  ('autre', 'SON-EMAIL',  'SON-PRENOM')
) as c (role, email, prenom);

create table if not exists public.membres (
  user_id uuid primary key references auth.users (id) on delete cascade,
  prenom  text not null check (char_length(trim(prenom)) between 1 and 30)
);

do $$
declare
  moi uuid;
  autre uuid;
  premiere_fois boolean := not exists (select 1 from public.membres);
  c record;
  mienne uuid;
begin
  select u.id into moi from auth.users u join comptes k on lower(u.email) = lower(k.email) where k.role = 'moi';
  select u.id into autre from auth.users u join comptes k on lower(u.email) = lower(k.email) where k.role = 'autre';
  if moi is null then raise exception 'Ton compte est introuvable : vérifie ton e-mail à l''étape 1.'; end if;
  if autre is null then raise exception 'Son compte est introuvable : crée-le d''abord, ou vérifie son e-mail.'; end if;
  if moi = autre then raise exception 'Les deux e-mails désignent le même compte.'; end if;
  if exists (select 1 from comptes where prenom in ('MON-PRENOM', 'SON-PRENOM')) then
    raise exception 'Remplace aussi les deux prénoms à l''étape 1.';
  end if;

  delete from public.membres where user_id not in (moi, autre);
  insert into public.membres (user_id, prenom)
    select case role when 'moi' then moi else autre end, prenom from comptes
    on conflict (user_id) do update set prenom = excluded.prenom;

  -- La photo doit être rangée dans le dossier de son propriétaire quand on la choisit.
  -- (Un déclencheur, et non plus une contrainte : les anciennes photos gardent leur dossier.)
  for c in select conname from pg_constraint where conrelid = 'public.creations'::regclass
           and contype = 'c' and pg_get_constraintdef(oid) like '%split_part%' loop
    execute format('alter table public.creations drop constraint %I', c.conname);
  end loop;

  -- 2. Rattacher les données existantes à mon compte (la première fois : toutes)
  alter table public.decouvertes drop constraint if exists decouvertes_categorie_id_user_id_fkey;
  -- catégories de même nom : on n'en garde qu'une
  for c in select id, nom from public.categories
           where user_id <> moi and (premiere_fois or user_id <> autre) order by created_at loop
    select id into mienne from public.categories where user_id = moi and lower(nom) = lower(c.nom);
    if mienne is null then
      update public.categories set user_id = moi where id = c.id;
    else
      update public.decouvertes set categorie_id = mienne where categorie_id = c.id;
      delete from public.categories where id = c.id;
    end if;
  end loop;
  update public.decouvertes set user_id = moi where user_id <> moi and (premiere_fois or user_id <> autre);
  update public.creations   set user_id = moi where user_id <> moi and (premiere_fois or user_id <> autre);
  alter table public.decouvertes add constraint decouvertes_categorie_id_user_id_fkey
    foreign key (categorie_id, user_id) references public.categories (id, user_id);
end $$;

create or replace function public.verifier_dossier_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.photo is not null and split_part(new.photo, '/', 1) <> new.user_id::text then
    if tg_op = 'INSERT' then
      raise exception 'La photo doit être dans ton dossier.' using errcode = 'check_violation';
    elsif new.photo is distinct from old.photo then
      raise exception 'La photo doit être dans ton dossier.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dossier_photo on public.creations;
create trigger dossier_photo before insert or update on public.creations
  for each row execute function public.verifier_dossier_photo();

-- 3. « Suis-je l'un des deux comptes ? »
create or replace function public.est_membre() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membres where user_id = auth.uid());
$$;
revoke all on function public.est_membre() from public, anon;
grant execute on function public.est_membre() to authenticated;

-- 4. La liste des membres : lisible par eux, modifiable par personne depuis l'appli
revoke all on table public.membres from anon, authenticated;
grant select on table public.membres to authenticated;
alter table public.membres enable row level security;

-- 5. RLS des tables : on repart de zéro
do $$
declare p record; t text;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('membres', 'creations', 'categories', 'decouvertes') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;

  create policy "membres : lire" on public.membres
    for select to authenticated using ((select public.est_membre()));

  foreach t in array array['creations', 'categories', 'decouvertes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "les deux lisent" on public.%I for select to authenticated
      using ((select public.est_membre()))', t);
    execute format('create policy "ajouter chez soi" on public.%I for insert to authenticated
      with check ((select public.est_membre()) and (select auth.uid()) = user_id)', t);
    execute format('create policy "modifier chez soi" on public.%I for update to authenticated
      using ((select public.est_membre()) and (select auth.uid()) = user_id)
      with check ((select public.est_membre()) and (select auth.uid()) = user_id)', t);
    execute format('create policy "supprimer chez soi" on public.%I for delete to authenticated
      using ((select public.est_membre()) and (select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- 6. RLS des photos
drop policy if exists "voir ses photos" on storage.objects;
drop policy if exists "ajouter ses photos" on storage.objects;
drop policy if exists "supprimer ses photos" on storage.objects;
drop policy if exists "photos : les deux voient" on storage.objects;
drop policy if exists "photos : ajouter chez soi" on storage.objects;
drop policy if exists "photos : supprimer chez soi" on storage.objects;

create policy "photos : les deux voient" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (select public.est_membre()) and (
    exists (select 1 from public.membres m where m.user_id::text = (storage.foldername(objects.name))[1])
    or exists (select 1 from public.creations c where c.photo = objects.name)));

create policy "photos : ajouter chez soi" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (select public.est_membre())
    and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "photos : supprimer chez soi" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (select public.est_membre()) and (
    (storage.foldername(objects.name))[1] = (select auth.uid())::text
    -- ancienne photo rattachée à ton compte mais restée dans un autre dossier
    or (not exists (select 1 from public.membres m where m.user_id::text = (storage.foldername(objects.name))[1])
        and exists (select 1 from public.creations c where c.photo = objects.name and c.user_id = (select auth.uid())))));

commit;

-- Récapitulatif
select m.prenom,
  (select count(*) from public.creations c where c.user_id = m.user_id) as creations,
  (select count(*) from public.decouvertes d where d.user_id = m.user_id) as a_decouvrir,
  (select count(*) from public.categories k where k.user_id = m.user_id) as categories
from public.membres m;
