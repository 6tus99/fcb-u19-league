-- Team branding only. Preserve all existing team/squad/match/history values.
alter table public.teams add column if not exists logo_path text;
alter table public.teams add column if not exists cover_path text;
alter table public.teams add column if not exists profile_bio text;
alter table public.teams add column if not exists branding_updated_at timestamptz;
alter table public.teams drop constraint if exists team_profile_bio_length;
alter table public.teams add constraint team_profile_bio_length check (profile_bio is null or length(profile_bio)<=500);

create or replace function public.can_edit_team_profile(p_team_id uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and
  (role='admin' or (role='manager' and team_id=p_team_id)))
$$;
revoke all on function public.can_edit_team_profile(uuid) from public,anon;
grant execute on function public.can_edit_team_profile(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('team-branding','team-branding',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- Immutable assets: replacements get new names. Old artwork is not deleted.
create or replace function public.can_upload_team_branding(p_name text) returns boolean
language sql stable security definer set search_path=public as $$
 select coalesce(
 p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(logo|cover)-[0-9a-f-]{36}\.(webp|png|jpg)$'
 and split_part(p_name,'/',2)=auth.uid()::text
 and exists(select 1 from public.teams t where t.id::text=split_part(p_name,'/',1) and public.can_edit_team_profile(t.id)),false)
$$;
revoke all on function public.can_upload_team_branding(text) from public,anon;
grant execute on function public.can_upload_team_branding(text) to authenticated;

drop policy if exists team_branding_read on storage.objects;
create policy team_branding_read on storage.objects for select to public using(bucket_id='team-branding');
drop policy if exists team_branding_upload on storage.objects;
create policy team_branding_upload on storage.objects for insert to authenticated with check(bucket_id='team-branding' and public.can_upload_team_branding(name));
-- Restrictive fences also hold if another existing permissive policy is broad.
drop policy if exists team_branding_insert_fence on storage.objects;
create policy team_branding_insert_fence on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'team-branding' or public.can_upload_team_branding(name));
drop policy if exists team_branding_anon_insert_fence on storage.objects;
create policy team_branding_anon_insert_fence on storage.objects as restrictive for insert to anon with check(bucket_id<>'team-branding');
drop policy if exists team_branding_no_overwrite on storage.objects;
create policy team_branding_no_overwrite on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'team-branding') with check(bucket_id<>'team-branding');
drop policy if exists team_branding_keep_originals on storage.objects;
create policy team_branding_keep_originals on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'team-branding');

create or replace function public.update_team_profile(p_team_id uuid,p_logo_path text,p_cover_path text,p_profile_bio text,p_expected_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare t public.teams;path text;kind text;i int;
begin
 if not public.can_edit_team_profile(p_team_id) then raise exception 'Only this team manager or a league admin may edit this team profile.';end if;
 select * into t from public.teams where id=p_team_id for update;
 if t.id is null then raise exception 'Team not found.';end if;
 if t.branding_updated_at is distinct from p_expected_updated_at then raise exception 'Team profile changed on another screen. Close and reopen before saving.';end if;
 if length(coalesce(trim(p_profile_bio),''))>500 then raise exception 'Team bio must be at most 500 characters.';end if;
 for i in 1..2 loop
  path:=case when i=1 then p_logo_path else p_cover_path end;
  kind:=case when i=1 then 'logo' else 'cover' end;
  if path is not null then
   if split_part(path,'/',1)<>p_team_id::text or path !~ ('^[0-9a-f-]{36}/[0-9a-f-]{36}/'||kind||'-[0-9a-f-]{36}\.(webp|png|jpg)$') then raise exception 'Invalid team image reference.';end if;
   if not exists(select 1 from storage.objects where bucket_id='team-branding' and name=path and metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')) then raise exception 'Team image not found. Upload it before saving.';end if;
  end if;
 end loop;
 update public.teams set logo_path=p_logo_path,cover_path=p_cover_path,profile_bio=nullif(trim(p_profile_bio),''),branding_updated_at=clock_timestamp() where id=p_team_id;
 select * into t from public.teams where id=p_team_id;
 return jsonb_build_object('id',t.id,'logo_path',t.logo_path,'cover_path',t.cover_path,'profile_bio',t.profile_bio,'branding_updated_at',t.branding_updated_at);
end $$;
revoke all on function public.update_team_profile(uuid,text,text,text,timestamptz) from public,anon;
grant execute on function public.update_team_profile(uuid,text,text,text,timestamptz) to authenticated;
notify pgrst,'reload schema';
