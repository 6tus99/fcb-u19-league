-- Installed on the actual project with explicit user approval. Source copy only; no frontend SQL step.
-- Adds optional position metadata to existing rows; never invents historic positions.
alter table public.profiles add column if not exists main_position text;
alter table public.profiles add column if not exists detailed_position text;
alter table public.profiles add column if not exists position_updated_at timestamptz;
alter table public.squad_players add column if not exists main_position text;
alter table public.squad_players add column if not exists detailed_position text;
alter table public.squad_players add column if not exists position_updated_at timestamptz;
alter table public.requests add column if not exists main_position text;
alter table public.requests add column if not exists detailed_position text;
do $$declare t text;begin
 foreach t in array array['profiles','squad_players','requests'] loop
  execute format('alter table public.%I drop constraint if exists valid_main_position',t);
  execute format('alter table public.%I add constraint valid_main_position check(main_position is null or main_position in (''Goalkeeper'',''Defender'',''Midfielder'',''Forward''))',t);
  execute format('alter table public.%I drop constraint if exists valid_detailed_position',t);
  execute format('alter table public.%I add constraint valid_detailed_position check(detailed_position is null or length(detailed_position)<=100)',t);
 end loop;
end $$;
create table if not exists public.squad_submission_batches (
 id uuid primary key,
 manager_id uuid not null references public.profiles(id),
 team_id uuid not null references public.teams(id),
 payload jsonb not null,
 request_ids uuid[] not null default '{}',
 created_at timestamptz not null default now()
);
alter table public.squad_submission_batches enable row level security;
revoke all on public.squad_submission_batches from public,anon,authenticated;
grant select on public.squad_submission_batches to authenticated;
drop policy if exists read_own_squad_batches on public.squad_submission_batches;
create policy read_own_squad_batches on public.squad_submission_batches for select to authenticated using(manager_id=auth.uid() or public.has_role('{admin}'));

create or replace function public.submit_squad_batch(p_batch_id uuid,p_players jsonb,p_note text default null)
returns uuid[] language plpgsql security definer set search_path=public as $$
declare who public.profiles;b public.squad_submission_batches;item jsonb;payload jsonb;ids uuid[]:='{}';rid uuid;nm text;pos text;detail text;seen text[]:='{}';
begin
 select * into who from public.profiles where id=auth.uid() for update;
 if who.id is null or who.role<>'manager' or who.team_id is null then raise exception 'Only a team manager may submit a squad batch.'; end if;
 if p_batch_id is null then raise exception 'A batch reference is required.'; end if;
 if jsonb_typeof(p_players) is distinct from 'array' then raise exception 'Provide a list of players.'; end if;
 if jsonb_array_length(p_players) not between 1 and 100 then raise exception 'Submit between 1 and 100 players per batch.'; end if;
 if length(coalesce(trim(p_note),''))>1000 then raise exception 'Note must be at most 1000 characters.'; end if;
 payload:=jsonb_build_object('players',p_players,'note',nullif(trim(p_note),''));
 select * into b from public.squad_submission_batches where id=p_batch_id;
 if b.id is not null then
  if b.manager_id<>who.id or b.team_id<>who.team_id or b.payload is distinct from payload then raise exception 'Batch reference already used. Reload the request list before starting a new batch.'; end if;
  return b.request_ids;
 end if;
 for item in select value from jsonb_array_elements(p_players) loop
  if jsonb_typeof(item) is distinct from 'object' then raise exception 'Each player must have a name and main position.'; end if;
  nm:=regexp_replace(trim(item->>'full_name'),'\s+',' ','g');
  pos:=item->>'main_position';detail:=nullif(trim(item->>'detailed_position'),'');
  if nm is null or length(nm) not between 2 and 150 then raise exception 'Each player name must contain 2 to 150 characters.'; end if;
  if pos is null or pos not in ('Goalkeeper','Defender','Midfielder','Forward') then raise exception 'Choose Goalkeeper, Defender, Midfielder or Forward for every player.'; end if;
  if length(coalesce(detail,''))>100 then raise exception 'Optional position details must be at most 100 characters.'; end if;
  if lower(nm)=any(seen) then raise exception 'Duplicate player name in batch: %. Check the names before submitting.',nm; end if;
  seen:=array_append(seen,lower(nm));
  insert into public.requests(type,requested_by,team_id,player_name,main_position,detailed_position,note)
   values('add_player',who.id,who.team_id,nm,pos,detail,nullif(trim(p_note),'')) returning id into rid;
  ids:=array_append(ids,rid);
 end loop;
 insert into public.squad_submission_batches(id,manager_id,team_id,payload,request_ids) values(p_batch_id,who.id,who.team_id,payload,ids);
 return ids;
end $$;
revoke all on function public.submit_squad_batch(uuid,jsonb,text) from public,anon;
grant execute on function public.submit_squad_batch(uuid,jsonb,text) to authenticated;

-- Only metadata is copied after the existing approval trigger has added/linked the player.
create or replace function public.apply_approved_player_positions() returns trigger language plpgsql security definer set search_path=public as $$
declare s public.squad_players;
begin
 if new.status='approved' and old.status='pending' then
  if new.type='add_player' and new.player_profile_id is null then
   update public.squad_players set main_position=new.main_position,detailed_position=new.detailed_position,position_updated_at=now() where approved_request_id=new.id;
  elsif new.type='add_player' then
   if new.main_position is not null or new.detailed_position is not null then
    update public.profiles set main_position=coalesce(new.main_position,main_position),detailed_position=coalesce(new.detailed_position,detailed_position) where id=new.player_profile_id;
   end if;
  elsif new.type='link_player' then
   select * into s from public.squad_players where id=new.squad_player_id;
   update public.profiles set main_position=coalesce(s.main_position,main_position),detailed_position=coalesce(s.detailed_position,detailed_position) where id=new.player_profile_id;
  end if;
 end if;
 return new;
end $$;
drop trigger if exists apply_approved_player_positions on public.requests;
create trigger apply_approved_player_positions after update on public.requests for each row execute function public.apply_approved_player_positions();

create or replace function public.stamp_profile_position() returns trigger language plpgsql set search_path=public as $$
begin
 if new.main_position is distinct from old.main_position or new.detailed_position is distinct from old.detailed_position then
  new.detailed_position:=nullif(trim(new.detailed_position),'');new.position_updated_at:=clock_timestamp();
 end if;
 return new;
end $$;
drop trigger if exists stamp_profile_position on public.profiles;
create trigger stamp_profile_position before update of main_position,detailed_position on public.profiles for each row execute function public.stamp_profile_position();
create or replace function public.sync_profile_position_to_squad() returns trigger language plpgsql security definer set search_path=public as $$
begin
 update public.squad_players set main_position=new.main_position,detailed_position=new.detailed_position,position_updated_at=new.position_updated_at where profile_id=new.id;
 return new;
end $$;
drop trigger if exists sync_profile_position_to_squad on public.profiles;
create trigger sync_profile_position_to_squad after update of main_position,detailed_position on public.profiles for each row execute function public.sync_profile_position_to_squad();

create or replace function public.update_player_position(p_main_position text,p_detailed_position text default null,p_squad_player_id uuid default null,p_profile_id uuid default null,p_expected_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare who public.profiles;p public.profiles;s public.squad_players;target_profile uuid;team uuid;stamp timestamptz;result jsonb;
begin
 select * into who from public.profiles where id=auth.uid();
 if who.id is null then raise exception 'Sign in to update a player position.'; end if;
 if p_main_position is null or p_main_position not in ('Goalkeeper','Defender','Midfielder','Forward') then raise exception 'Choose one of the four main positions.'; end if;
 if length(coalesce(trim(p_detailed_position),''))>100 then raise exception 'Optional position details must be at most 100 characters.'; end if;
 if (p_squad_player_id is null)=(p_profile_id is null) then raise exception 'Select exactly one player identity.'; end if;
 -- Profile first, then squad: same lock order as approval/transfer/linking.
 if p_squad_player_id is not null then
  select profile_id into target_profile from public.squad_players where id=p_squad_player_id;
 else target_profile:=p_profile_id; end if;
 if target_profile is not null then select * into p from public.profiles where id=target_profile for update; end if;
 if p_squad_player_id is not null then
  select * into s from public.squad_players where id=p_squad_player_id for update;
  if s.id is null or s.profile_id is distinct from target_profile then raise exception 'This player changed. Reload before editing.'; end if;
  team:=s.team_id;stamp:=s.position_updated_at;
 else
  if p.id is null then raise exception 'Player not found.'; end if;
  team:=p.team_id;stamp:=p.position_updated_at;
 end if;
 if not (who.role='admin' or coalesce(who.id=target_profile,false) or coalesce((who.role='manager' and who.team_id is not null and who.team_id=team),false)) then raise exception 'Only this player, their team manager or an admin may update these details.'; end if;
 if stamp is distinct from p_expected_updated_at then raise exception 'Position changed on another screen. Close and reopen before saving.'; end if;
 if target_profile is not null then
  update public.profiles set main_position=p_main_position,detailed_position=nullif(trim(p_detailed_position),'') where id=target_profile returning jsonb_build_object('main_position',main_position,'detailed_position',detailed_position,'position_updated_at',position_updated_at) into result;
 else
  update public.squad_players set main_position=p_main_position,detailed_position=nullif(trim(p_detailed_position),''),position_updated_at=clock_timestamp() where id=s.id returning jsonb_build_object('main_position',main_position,'detailed_position',detailed_position,'position_updated_at',position_updated_at) into result;
 end if;
 return result;
end $$;
revoke all on function public.update_player_position(text,text,uuid,uuid,timestamptz) from public,anon;
grant execute on function public.update_player_position(text,text,uuid,uuid,timestamptz) to authenticated;
revoke all on function public.apply_approved_player_positions(),public.stamp_profile_position(),public.sync_profile_position_to_squad() from public,anon,authenticated;
notify pgrst,'reload schema';
