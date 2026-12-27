-- ⚠️ Installation d'origine : ne pas relancer après supabase-deux-comptes.sql.
-- Ajoute les photos. À coller dans Supabase : SQL Editor > New query > Run.
-- Ne touche pas aux créations existantes, et peut être relancé sans erreur.

-- 1. La création retient le chemin de sa photo : "identifiant-utilisateur/nom.jpg"
alter table public.creations
  add column if not exists photo text
  check (photo is null or split_part(photo, '/', 1) = user_id::text);

-- 2. Un espace de stockage privé : JPEG uniquement, 2 Mo maximum par fichier
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. RLS : chacun n'accède qu'au dossier qui porte son identifiant
drop policy if exists "voir ses photos" on storage.objects;
create policy "voir ses photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "ajouter ses photos" on storage.objects;
create policy "ajouter ses photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "supprimer ses photos" on storage.objects;
create policy "supprimer ses photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
