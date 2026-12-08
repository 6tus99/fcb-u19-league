-- Installed on the actual project with user approval. Source copy only; do not rerun for frontend installation.
-- No accounts, requests, fixtures, events or role changes are created by this migration.
-- Preserves existing profile/event IDs. Names without accounts live in squad_players.

create table if not exists public.squad_players (
 id uuid primary key default gen_random_uuid(),
 team_id uuid not null references public.teams(id),
 full_name text not null check(length(trim(full_name)) between 2 and 150),
 profile_id uuid unique references public.profiles(id),
 approved_request_id uuid not null unique references public.requests(id),
 approved_by uuid not null references public.profiles(id),
 approved_at timestamptz not null default now()
);
alter table public.squad_players enable row level security;
drop policy if exists squad_read on public.squad_players;
create policy squad_read on public.squad_players for select to authenticated using(true);
grant select on public.squad_players to authenticated;
revoke insert,update,delete on public.squad_players from authenticated,anon;
revoke all on public.squad_players from anon;
revoke all on public.squad_players from public;

alter table public.requests alter column player_profile_id drop not null;
alter table public.requests add column if not exists player_name text;
alter table public.requests add column if not exists squad_player_id uuid references public.squad_players(id);
alter table public.requests drop constraint if exists requests_type_check;
alter table public.requests add constraint requests_type_check check(type in ('add_player','transfer','link_player'));
alter table public.requests drop constraint if exists requests_player_identity_check;
alter table public.requests add constraint requests_player_identity_check check (
 (type='add_player' and squad_player_id is null and ((player_profile_id is not null and player_name is null) or (player_profile_id is null and player_name is not null and length(trim(player_name)) between 2 and 150)))
 or (type='transfer' and player_profile_id is not null and player_name is null and squad_player_id is null)
 or (type='link_player' and player_profile_id is not null and player_name is null and squad_player_id is not null)
);
create unique index if not exists requests_one_pending_named_player on public.requests(team_id,lower(regexp_replace(trim(player_name),'\s+',' ','g'))) where status='pending' and type='add_player' and player_profile_id is null;
create unique index if not exists requests_one_pending_squad_link on public.requests(squad_player_id) where status='pending' and type='link_player';

create or replace function public.validate_squad_request() returns trigger language plpgsql security definer set search_path=public as $$
declare who public.profiles;
begin
 select * into who from public.profiles where id=auth.uid();
 if new.requested_by is distinct from who.id or who.id is null or new.status <> 'pending' or new.resolved_at is not null or new.resolved_by is not null then raise exception 'Submit a pending request as yourself.'; end if;
 new.player_name:=nullif(regexp_replace(trim(new.player_name),'\s+',' ','g'),'');
 new.note:=nullif(trim(new.note),'');
 if length(coalesce(new.note,''))>1000 then raise exception 'Note must be at most 1000 characters.'; end if;
 if new.type in ('add_player','link_player') then
  if who.role <> 'manager' or who.team_id is distinct from new.team_id then raise exception 'Managers may request players only for their own team.'; end if;
  if new.player_profile_id is not null and not exists(select 1 from public.profiles where id=new.player_profile_id and role in ('fan','player') and (team_id is null or (new.type='link_player' and team_id=new.team_id))) then raise exception 'Select an eligible registered player without another team.'; end if;
  if new.type='link_player' and not exists(select 1 from public.squad_players where id=new.squad_player_id and team_id=new.team_id and profile_id is null) then raise exception 'Select an unlinked approved squad player in your team.'; end if;
 elsif new.type='transfer' then
  if who.role <> 'player' or new.player_profile_id is distinct from who.id or new.from_team_id is distinct from who.team_id or who.team_id is null or new.team_id=who.team_id then raise exception 'Players may request only their own transfer to a different team.'; end if;
 end if;
 return new;
end $$;
drop trigger if exists validate_squad_request on public.requests;
create trigger validate_squad_request before insert on public.requests for each row execute function public.validate_squad_request();
drop policy if exists "requests: managers add, players transfer" on public.requests;
create policy "requests: managers add, players transfer" on public.requests for insert to authenticated with check (
 requested_by=auth.uid() and status='pending' and (
 (type in ('add_player','link_player') and public.has_role('{manager}') and exists(select 1 from public.profiles where id=auth.uid() and team_id=requests.team_id))
 or (type='transfer' and public.has_role('{player}') and player_profile_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and team_id=requests.from_team_id))));

create or replace function public.handle_request_resolution() returns trigger language plpgsql security definer set search_path=public as $$
declare p public.profiles;s public.squad_players;
begin
 if not public.has_role('{admin}') then raise exception 'Only an admin may resolve requests.'; end if;
 if (to_jsonb(new)-array['status','resolved_at','resolved_by']) is distinct from (to_jsonb(old)-array['status','resolved_at','resolved_by']) then raise exception 'Request details cannot be changed during review.'; end if;
 if new.status is not distinct from old.status then return new; end if;
 if old.status <> 'pending' or new.status not in ('approved','rejected') then raise exception 'This request has already been resolved.'; end if;
 new.resolved_at:=now();new.resolved_by:=auth.uid();
 if new.status='rejected' then return new; end if;
 if new.type='add_player' and new.player_profile_id is null then
  insert into public.squad_players(team_id,full_name,approved_request_id,approved_by) values(new.team_id,new.player_name,new.id,auth.uid());
 else
  select * into p from public.profiles where id=new.player_profile_id for update;
  if p.id is null or p.role not in ('fan','player') then raise exception 'This account is no longer eligible. Reject and submit a new request.'; end if;
  if new.type='transfer' then
   if p.role <> 'player' or p.team_id is distinct from new.from_team_id then raise exception 'The player team changed. Review a new request.'; end if;
  elsif p.team_id is not null and not (new.type='link_player' and p.team_id=new.team_id) then raise exception 'The account already belongs to a team.';
  end if;
  if new.type='link_player' then
   select * into s from public.squad_players where id=new.squad_player_id for update;
   if s.id is null or s.team_id<>new.team_id or s.profile_id is not null then raise exception 'The squad player is no longer available for linking.'; end if;
   if exists(select 1 from public.squad_players where profile_id=p.id) then raise exception 'The account is already linked to a squad player.'; end if;
   update public.squad_players set profile_id=p.id where id=s.id;
  elsif new.type='add_player' and exists(select 1 from public.squad_players where profile_id=p.id) then
   raise exception 'Use the existing squad player account link instead.';
  end if;
  -- Team membership never silently grants a dashboard role: other roles still need a code.
  update public.profiles set team_id=new.team_id where id=p.id;
  if new.type='transfer' then update public.squad_players set team_id=new.team_id where profile_id=p.id; end if;
 end if;
 return new;
end $$;

-- Name-only requests cannot notify a nonexistent account. Keep registered/transfer notifications.
create or replace function public.handle_request_notified() returns trigger language plpgsql security definer set search_path=public as $$
declare player text;requester text;team text;admins uuid[];
begin
 select full_name into player from public.profiles where id=new.player_profile_id;
 player:=coalesce(new.player_name,player,'a player');
 select full_name into requester from public.profiles where id=new.requested_by;
 select name into team from public.teams where id=new.team_id;
 select array_agg(id) into admins from public.profiles where role='admin';
 perform public.notify_users(admins,case when new.type='transfer' then 'New transfer request' when new.type='link_player' then 'Player account link request' else 'New player addition request' end,
 coalesce(requester,'A member')||' requests '||replace(new.type,'_',' ')||': '||player||' — '||coalesce(team,'team')||'.','/admin/requests');
 return new;
end $$;
create or replace function public.handle_request_resolved_notify() returns trigger language plpgsql security definer set search_path=public as $$
declare player text;team text;label text;managers uuid[];
begin
 if new.status is not distinct from old.status then return new; end if;
 select full_name into player from public.profiles where id=new.player_profile_id;
 player:=coalesce(new.player_name,player,'The player');
 select name into team from public.teams where id=new.team_id;
 label:=case when new.type='transfer' then 'Transfer' when new.type='link_player' then 'Player account link' else 'Player addition' end||' '||new.status;
 perform public.notify_users(array[new.requested_by],label,player||' — '||coalesce(team,'team')||'.','/');
 if new.player_profile_id is not null and new.player_profile_id<>new.requested_by then
  perform public.notify_users(array[new.player_profile_id],label,coalesce(team,'Team')||'. Team membership does not activate a new dashboard role; use the role code from your admin.','/');
 end if;
 if new.type='transfer' and new.status='approved' then
  select array_agg(id) into managers from public.profiles where role='manager' and team_id in(new.team_id,new.from_team_id);
  perform public.notify_users(managers,label,player||' transferred to '||coalesce(team,'the new team')||'.','/manager');
 end if;
 return new;
end $$;

-- Admin-only, atomic demotion: invalidate pending upgrades before removing access.
create or replace function public.demote_user_to_fan(p_profile_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare p public.profiles;
begin
 if not public.has_role('{admin}') then raise exception 'Admin only.'; end if;
 -- Serialise admin removals, then lock the target (same order as code verification).
 perform id from public.profiles where role='admin' order by id for update;
 select * into p from public.profiles where id=p_profile_id for update;
 if p.id is null then raise exception 'Member not found.'; end if;
 if p.role='admin' and (select count(*) from public.profiles where role='admin')<=1 then raise exception 'Keep at least one league admin.'; end if;
 update public.pending_role_changes set status='cancelled' where profile_id=p.id and status='pending';
 delete from public.commissioner_controls where commissioner_id=p.id;
 update public.profiles set role='fan',dashboard_pin_hash=null where id=p.id;
 -- Preserve account, team membership, reports, fixtures and historic player events.
end $$;
revoke all on function public.demote_user_to_fan(uuid) from public,anon;
grant execute on function public.demote_user_to_fan(uuid) to authenticated;

create or replace function public.guard_pending_role_change() returns trigger language plpgsql security definer set search_path=public as $$
declare actor uuid;
begin
 actor:=auth.uid();
 -- The existing email Edge Function uses a service client after authenticating the admin.
 if auth.role()='service_role' then actor:=new.requested_by; end if;
 if actor is null or new.requested_by is distinct from actor or not exists(select 1 from public.profiles where id=actor and role='admin') then raise exception 'Admin only.'; end if;
 if new.new_role='fan' then raise exception 'Use immediate demotion to Fan; no activation code is needed.'; end if;
 if new.status<>'pending' then raise exception 'Submit a pending role change.'; end if;
 perform id from public.profiles where id=new.profile_id for update;
 update public.pending_role_changes set status='cancelled' where profile_id=new.profile_id and status='pending';
 return new;
end $$;
drop trigger if exists guard_pending_role_change on public.pending_role_changes;
create trigger guard_pending_role_change before insert on public.pending_role_changes for each row execute function public.guard_pending_role_change();

-- Both verification and demotion take the profile lock first, so a cancelled code cannot restore access.
create or replace function public.verify_role_code(code_hash text) returns text language plpgsql security definer set search_path=public as $$
declare r public.pending_role_changes;
begin
 perform id from public.profiles where id=auth.uid() for update;
 select * into r from public.pending_role_changes where profile_id=auth.uid() and status='pending' order by created_at desc,id desc limit 1 for update;
 if r.id is null then raise exception 'no pending role change for you'; end if;
 if r.expires_at<now() then raise exception 'code expired - ask the admin to send a new one'; end if;
 if r.code_hash is distinct from code_hash then raise exception 'wrong code'; end if;
 update public.profiles set role=r.new_role where id=r.profile_id;
 update public.pending_role_changes set status='verified',verified_at=now() where id=r.id;
 return r.new_role;
end $$;
revoke all on function public.verify_role_code(text) from public,anon;
grant execute on function public.verify_role_code(text) to authenticated;

alter table public.match_events add column if not exists squad_player_id uuid references public.squad_players(id);
create index if not exists match_events_squad_player_idx on public.match_events(squad_player_id);
-- The squad-aware RPC below retains score deltas, locks, revision checks and audit snapshots.
create or replace function public.save_squad_match_event(
 p_match_id uuid, p_event_id uuid default null, p_action text default 'record',
 p_event_type text default null, p_team_id uuid default null, p_player_id uuid default null,
 p_minute int default null, p_description text default null, p_reason text default null,
 p_revision int default null, p_squad_player_id uuid default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare
 m public.matches; old_ev public.match_events; new_ev public.match_events;
 who public.profiles; dh int := 0; da int := 0;
begin
 select * into who from public.profiles where id=auth.uid();
 -- Lock the match FIRST: concurrent goals/cancellations/finalisation are serialised.
 select * into m from public.matches where id=p_match_id for update;
 if m.id is null or who.id is null or (who.role <> 'admin' and
   (who.role <> 'commissioner' or m.commissioner_id is distinct from who.id)) then
   raise exception 'Only the assigned commissioner or an admin may change this match.';
 end if;
 if m.report_finalized_at is not null then raise exception 'Report is finalised. Ask an admin to reopen it.'; end if;
 if m.status not in ('live','finished') then raise exception 'Start the match before recording events.'; end if;
 if p_action not in ('record','edit','cancel') then raise exception 'Invalid event action.'; end if;
 if p_action <> 'record' then
   if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Give a reason for this correction.'; end if;
   select * into old_ev from public.match_events where id=p_event_id and match_id=m.id for update;
   if old_ev.id is null then raise exception 'Event not found.'; end if;
   if p_revision is distinct from old_ev.revision then raise exception 'This event changed on another device. Reload it and try again.'; end if;
   if old_ev.cancelled_at is not null then raise exception 'This event has already been cancelled.'; end if;
   if old_ev.event_type='goal' then
     dh := case when old_ev.team_id=m.home_team_id then -1 else 0 end;
     da := case when old_ev.team_id=m.away_team_id then -1 else 0 end;
   end if;
 end if;
 if p_action <> 'cancel' then
   if p_event_type is null or p_event_type not in ('goal','foul','yellow_card','red_card','substitution','note','half_time','second_half','extra_time') then
     raise exception 'Choose a valid event type.';
   end if;
   if p_minute is not null and (p_minute < 0 or p_minute > 300) then raise exception 'Minute must be between 0 and 300.'; end if;
   if p_event_type in ('goal','foul','yellow_card','red_card','substitution') and p_team_id is null then raise exception 'Select the team.'; end if;
   if p_team_id is not null and p_team_id not in (m.home_team_id,m.away_team_id) then raise exception 'Team is not in this match.'; end if;
   if p_squad_player_id is not null and (p_player_id is not null or not exists(select 1 from public.squad_players where id=p_squad_player_id and team_id=p_team_id)) then raise exception 'Select an approved squad player belonging to this team.'; end if;
   if p_player_id is not null and not exists(select 1 from public.profiles where id=p_player_id and role='player' and team_id=p_team_id) then
     raise exception 'Select a player belonging to this team.';
   end if;
   if p_event_type in ('half_time','second_half') and exists(select 1 from public.match_events where match_id=m.id and event_type=p_event_type and cancelled_at is null and id is distinct from p_event_id) then
     raise exception 'That match phase is already recorded.';
   end if;
   if p_event_type='goal' then
     dh := dh + case when p_team_id=m.home_team_id then 1 else 0 end;
     da := da + case when p_team_id=m.away_team_id then 1 else 0 end;
   end if;
 end if;
 if m.home_score+dh < 0 or m.away_score+da < 0 then raise exception 'Score is inconsistent. Ask an admin to review this match.'; end if;
 -- Score + event + audit + notification all commit or roll back together.
 -- Deltas preserve older manually entered results; do not reset historical scores.
 update public.matches set home_score=home_score+dh, away_score=away_score+da where id=m.id;
 if p_action='record' then
   insert into public.match_events(match_id,event_type,team_id,player_id,squad_player_id,minute,description)
   values(m.id,p_event_type,p_team_id,p_player_id,p_squad_player_id,p_minute,nullif(trim(p_description),'')) returning * into new_ev;
 elsif p_action='edit' then
   update public.match_events set event_type=p_event_type,team_id=p_team_id,player_id=p_player_id,squad_player_id=p_squad_player_id,
     minute=p_minute,description=nullif(trim(p_description),''),revision=revision+1
     where id=old_ev.id returning * into new_ev;
 else
   update public.match_events set cancelled_at=now(),cancelled_by=who.id,
     cancellation_reason=trim(p_reason),revision=revision+1 where id=old_ev.id returning * into new_ev;
 end if;
 insert into public.match_correction_history(match_id,event_id,actor_id,actor_name,action,reason,before_data,after_data)
 values(m.id,new_ev.id,who.id,coalesce(who.full_name,'Match official'),p_action,
   case when p_action='record' then 'Event recorded' else trim(p_reason) end,
   case when p_action='record' then null else to_jsonb(old_ev) end,to_jsonb(new_ev));
 if p_action <> 'record' and to_regprocedure('public.notify_users(uuid[],text,text,text)') is not null
   and to_regprocedure('public.all_user_ids()') is not null then
   perform public.notify_users(public.all_user_ids(),
     case when p_action='cancel' then 'Event cancelled' else 'Match event corrected' end,
     (select name from public.teams where id=m.home_team_id) || ' v ' ||
     (select name from public.teams where id=m.away_team_id) || ': ' ||
     coalesce(old_ev.description,replace(old_ev.event_type,'_',' ')) ||
     case when p_action='edit' then ' → ' || coalesce(new_ev.description,replace(new_ev.event_type,'_',' ')) else '' end ||
     ' — ' || trim(p_reason) ||
     '. Score: ' || (m.home_score+dh) || '-' || (m.away_score+da), '/matches/' || m.id);
 end if;
 return new_ev.id;
end $$;
revoke all on function public.save_squad_match_event(uuid,uuid,text,text,uuid,uuid,int,text,text,int,uuid) from public,anon;
grant execute on function public.save_squad_match_event(uuid,uuid,text,text,uuid,uuid,int,text,text,int,uuid) to authenticated;


-- Prevent client-side changes to team membership; approved definer functions retain access.
create or replace function public.guard_profile_team_change() returns trigger language plpgsql set search_path=public as $$
begin
 if current_user in ('authenticated','anon') and new.team_id is distinct from old.team_id and not public.has_role('{admin}') then raise exception 'Team membership requires admin approval.'; end if;
 return new;
end $$;
drop trigger if exists guard_profile_team_change on public.profiles;
create trigger guard_profile_team_change before update of team_id on public.profiles for each row execute function public.guard_profile_team_change();

-- Keep registered-to-squad membership consistent when an admin changes a linked account's team.
create or replace function public.sync_linked_squad_team() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.team_id is distinct from old.team_id then
  if new.team_id is null and exists(select 1 from public.squad_players where profile_id=new.id) then raise exception 'A linked squad player needs a team. Transfer them to another team instead.'; end if;
  update public.squad_players set team_id=new.team_id where profile_id=new.id;
 end if;
 return new;
end $$;
drop trigger if exists sync_linked_squad_team on public.profiles;
create trigger sync_linked_squad_team after update of team_id on public.profiles for each row execute function public.sync_linked_squad_team();

-- Old clients cannot accidentally attach a squad event to a different registered identity.
create or replace function public.guard_squad_event_identity() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.squad_player_id is not null and (new.player_id is not null or not exists(select 1 from public.squad_players where id=new.squad_player_id and team_id=new.team_id)) then
  -- Cancellation or a description-only correction of an unchanged historic association is valid after a transfer.
  if tg_op='INSERT' then raise exception 'Invalid approved squad player identity.'; end if;
  if new.squad_player_id is distinct from old.squad_player_id or new.team_id is distinct from old.team_id or new.player_id is distinct from old.player_id then raise exception 'Invalid approved squad player identity.'; end if;
 end if;
 return new;
end $$;
drop trigger if exists guard_squad_event_identity on public.match_events;
create trigger guard_squad_event_identity before insert or update on public.match_events for each row execute function public.guard_squad_event_identity();

-- Trigger functions are not callable client APIs.
revoke all on function public.validate_squad_request(),public.handle_request_resolution(),public.handle_request_notified(),public.handle_request_resolved_notify(),public.guard_pending_role_change(),public.guard_profile_team_change(),public.sync_linked_squad_team(),public.guard_squad_event_identity() from public,anon,authenticated;
notify pgrst,'reload schema';
