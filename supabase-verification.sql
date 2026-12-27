-- Vérifie que chacun ne peut pas toucher à l'espace de l'autre.
-- À lancer après supabase-deux-comptes.sql : SQL Editor > New query > Run.
-- Les essais sont faits « dans la peau » de chaque compte, puis tous annulés.

create or replace function pg_temp.verifier() returns table (qui text, essai text, resultat text)
language plpgsql as $$
declare
  a record; b record;
  lignes text[] := '{}';
  n int; cat uuid; l text;
begin
  begin
    for a in select user_id, prenom from public.membres loop
      select user_id, prenom into b from public.membres where user_id <> a.user_id;

      -- des données d'essai chez l'autre
      insert into public.creations (user_id, titre, type, photo)
        values (b.user_id, 'essai', 'Autre', b.user_id || '/essai.jpg');
      insert into public.categories (user_id, nom) values (b.user_id, 'essai ' || left(gen_random_uuid()::text, 8))
        returning id into cat;
      insert into public.decouvertes (user_id, categorie, titre) values (b.user_id, 'film', 'essai');
      insert into storage.objects (bucket_id, name) values ('photos', b.user_id || '/essai.jpg');

      -- on devient « a »
      perform set_config('request.jwt.claims', json_build_object('sub', a.user_id, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', a.user_id::text, true);
      perform set_config('storage.allow_delete_query', 'true', true);
      set local role authenticated;

      select count(*) into n from public.creations where user_id = b.user_id;
      lignes := lignes || format('%s|voit les créations de %s|%s', a.prenom, b.prenom, case when n > 0 then 'OK' else 'ÉCHEC' end);

      update public.creations set titre = 'piraté' where user_id = b.user_id; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne modifie pas ses créations|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);
      delete from public.creations where user_id = b.user_id; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne supprime pas ses créations|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);
      update public.decouvertes set statut = 'decouvert' where user_id = b.user_id; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne modifie pas sa liste|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);
      delete from public.decouvertes where user_id = b.user_id; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne supprime rien de sa liste|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);
      delete from public.categories where id = cat; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne supprime pas ses catégories|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);
      delete from storage.objects where name = b.user_id || '/essai.jpg'; get diagnostics n = row_count;
      lignes := lignes || format('%s|ne supprime pas ses photos|%s', a.prenom, case when n = 0 then 'OK' else 'ÉCHEC' end);

      begin
        insert into public.creations (user_id, titre, type) values (b.user_id, 'intrus', 'Autre');
        l := 'ÉCHEC';
      exception when insufficient_privilege then l := 'OK'; end;
      lignes := lignes || format('%s|n''ajoute pas de création chez %s|%s', a.prenom, b.prenom, l);
      begin
        insert into public.categories (user_id, nom) values (b.user_id, 'intrus');
        l := 'ÉCHEC';
      exception when insufficient_privilege then l := 'OK'; end;
      lignes := lignes || format('%s|n''ajoute pas de catégorie chez %s|%s', a.prenom, b.prenom, l);
      begin
        insert into public.decouvertes (user_id, categorie, titre) values (b.user_id, 'film', 'intrus');
        l := 'ÉCHEC';
      exception when insufficient_privilege then l := 'OK'; end;
      lignes := lignes || format('%s|n''ajoute rien à la liste de %s|%s', a.prenom, b.prenom, l);
      begin
        insert into storage.objects (bucket_id, name) values ('photos', b.user_id || '/intrus.jpg');
        l := 'ÉCHEC';
      exception when insufficient_privilege then l := 'OK'; end;
      lignes := lignes || format('%s|n''ajoute pas de photo chez %s|%s', a.prenom, b.prenom, l);

      reset role;
    end loop;

    -- un compte qui n'est pas membre ne voit rien
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
    set local role authenticated;
    select (select count(*) from public.creations) + (select count(*) from public.decouvertes)
         + (select count(*) from public.categories) + (select count(*) from public.membres)
         + (select count(*) from storage.objects where bucket_id = 'photos') into n;
    lignes := lignes || format('un autre compte|ne voit rien du tout|%s', case when n = 0 then 'OK' else 'ÉCHEC' end);
    reset role;

    raise exception 'annuler' using errcode = 'P0099';   -- efface tous les essais
  exception when sqlstate 'P0099' then null;
  end;

  foreach l in array lignes loop
    qui := split_part(l, '|', 1); essai := split_part(l, '|', 2); resultat := split_part(l, '|', 3);
    return next;
  end loop;
end $$;

select * from pg_temp.verifier();
