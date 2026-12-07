-- REVIEW BEFORE RUNNING. Apply to a staging copy first; not a production auto-update.
-- Requires existing role codes, fixture officials, commissioner assignment,
-- live-clock and event-corrections migrations. Does not modify scores or delete data.
begin;
-- Refuse unsafe legacy state rather than silently moving a commissioner.
do $$ begin
 if to_regprocedure('public.save_match_event(uuid,uuid,text,text,uuid,uuid,integer,text,text,integer)') is null
 or to_regprocedure('public.manage_match_report(uuid,text,text)') is null then
   raise exception 'Apply the existing event-corrections migration first.';
 end if;
 if exists(select 1 from public.matches where status='live' and commissioner_id is not null
   group by commissioner_id having count(*)>1) then
   raise exception 'A commissioner already has multiple live matches. Review these matches before applying.';
 end if;
end $$;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('admin','commissioner','official','manager','player','fan','editor'));
alter table public.pending_role_changes drop constraint if exists pending_role_changes_new_role_check;
alter table public.pending_role_changes add constraint pending_role_changes_new_role_check check(new_role in ('admin','commissioner','official','manager','player','fan','editor'));
alter table public.officials add column if not exists user_id uuid references public.profiles(id) on delete set null;
alter table public.matches add column if not exists assistant_referee_1_id uuid references public.officials(id) on delete set null;
alter table public.matches add column if not exists assistant_referee_2_id uuid references public.officials(id) on delete set null;
alter table public.matches add column if not exists commissioner_summary text;
-- One account cannot impersonate several official records.
do $$ begin
 if exists(select 1 from public.officials where user_id is not null group by user_id having count(*)>1) then
  raise exception 'An app account is linked to multiple official records. Resolve the duplicate links first.';
 end if;
end $$;
-- Private role-based reports require that a member cannot promote their own
-- account through the old generic profile-update policy. Existing verified
-- role-code RPCs run as their definer and keep working; admins retain access.
create or replace function public.guard_official_profile_role() returns trigger
language plpgsql set search_path=public as $$
begin
 if current_user in ('authenticated','anon') and new.role is distinct from old.role
 and not public.has_role('{admin}') then raise exception 'Only an admin-approved role change can change your role.'; end if;
 return new;
end $$;
drop trigger if exists zz_official_profile_role_guard on public.profiles;
create trigger zz_official_profile_role_guard before update of role on public.profiles for each row execute function public.guard_official_profile_role();

create unique index if not exists one_official_record_per_account on public.officials(user_id) where user_id is not null;
create unique index if not exists one_live_match_per_commissioner on public.matches(commissioner_id) where status='live' and commissioner_id is not null;
-- Preserve the existing centre-referee availability rule; check all duties below too.
create or replace function public.is_assigned_match_official(p_match uuid, p_user uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.matches m join public.officials o
 on o.id in (m.referee_id,m.assistant_referee_1_id,m.assistant_referee_2_id)
 where m.id=p_match and o.user_id=p_user)
$$;
revoke all on function public.is_assigned_match_official(uuid,uuid) from public,anon;
grant execute on function public.is_assigned_match_official(uuid,uuid) to authenticated;

create table if not exists public.commissioner_controls (
 commissioner_id uuid primary key references public.profiles(id),
 match_id uuid not null unique references public.matches(id) on delete cascade,
 claimed_at timestamptz not null default now()
);
alter table public.commissioner_controls enable row level security;
revoke all on public.commissioner_controls from anon,authenticated;
grant select on public.commissioner_controls to authenticated;
drop policy if exists control_visible_to_owner on public.commissioner_controls;
create policy control_visible_to_owner on public.commissioner_controls for select to authenticated
 using(commissioner_id=auth.uid() or public.has_role('{admin}'));
insert into public.commissioner_controls(commissioner_id,match_id)
 select commissioner_id,id from public.matches where status='live' and commissioner_id is not null
 on conflict do nothing;
create table if not exists public.commissioner_control_history (
 id uuid primary key default gen_random_uuid(), match_id uuid not null,
 commissioner_id uuid, actor_id uuid, action text not null, reason text,
 created_at timestamptz not null default now()
);
alter table public.commissioner_control_history enable row level security;
revoke all on public.commissioner_control_history from anon,authenticated;
grant select on public.commissioner_control_history to authenticated;
drop policy if exists control_history_admin on public.commissioner_control_history;
create policy control_history_admin on public.commissioner_control_history for select to authenticated using(public.has_role('{admin}'));

create or replace function public.claim_match_control(p_match_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare m public.matches; who public.profiles; current_match uuid;
begin
 select * into who from public.profiles where id=auth.uid();
 select * into m from public.matches where id=p_match_id for update;
 if who.id is null or who.role<>'commissioner' or m.commissioner_id is distinct from who.id then
  raise exception 'Only the assigned commissioner may take control.'; end if;
 if m.status='finished' then raise exception 'This match is finished. Open Reports instead.'; end if;
 insert into public.commissioner_controls(commissioner_id,match_id) values(who.id,m.id)
 on conflict(commissioner_id) do nothing;
 select match_id into current_match from public.commissioner_controls where commissioner_id=who.id;
 if current_match is distinct from m.id then raise exception 'Finish your active match first, or ask an admin to release it.'; end if;
end $$;
revoke all on function public.claim_match_control(uuid) from public,anon;
grant execute on function public.claim_match_control(uuid) to authenticated;

-- Releasing never marks the match finished or loses its score/events. It unassigns
-- the old commissioner so another admin-chosen commissioner can take over.
create or replace function public.admin_release_match_control(p_match_id uuid,p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare m public.matches;
begin
 if not public.has_role('{admin}') then raise exception 'Admin only.'; end if;
 if length(trim(coalesce(p_reason,'')))<5 then raise exception 'Give a release reason (at least 5 characters).'; end if;
 select * into m from public.matches where id=p_match_id for update;
 if m.id is null then raise exception 'Match not found.'; end if;
 insert into public.commissioner_control_history(match_id,commissioner_id,actor_id,action,reason)
 values(m.id,m.commissioner_id,auth.uid(),'admin_release',trim(p_reason));
 delete from public.commissioner_controls where match_id=m.id;
 update public.matches set commissioner_id=null where id=m.id;
end $$;
revoke all on function public.admin_release_match_control(uuid,text) from public,anon;
grant execute on function public.admin_release_match_control(uuid,text) to authenticated;

create or replace function public.guard_official_match_control() returns trigger
language plpgsql security definer set search_path=public as $$
declare other_match uuid; oid uuid; seen uuid[] := '{}';
begin
 if tg_op='UPDATE' and exists(select 1 from public.commissioner_controls where match_id=old.id)
 and new.commissioner_id is distinct from old.commissioner_id then
   raise exception 'Release the current control with a reason before reassigning this match.';
 end if;
 if tg_op='UPDATE' and not public.has_role('{admin}') and
 (new.assistant_referee_1_id,new.assistant_referee_2_id) is distinct from
 (old.assistant_referee_1_id,old.assistant_referee_2_id) then
   raise exception 'Only admins assign referees.';
 end if;
 foreach oid in array array[new.referee_id,new.assistant_referee_1_id,new.assistant_referee_2_id] loop
  if oid is not null then
   if oid=any(seen) then raise exception 'An official cannot fill two duties in the same match.'; end if;
   seen:=array_append(seen,oid);
   -- Serialize concurrent assignments for this official. Admin fixture writes
   -- are also protected by this trigger, not merely by browser checks.
   perform 1 from public.officials where id=oid for update;
   if new.status<>'finished' and exists(select 1 from public.matches x where x.id<>new.id
      and x.status='live' and oid in(x.referee_id,x.assistant_referee_1_id,x.assistant_referee_2_id)) then
      raise exception 'That official is working on another live match.'; end if;
  end if;
 end loop;
 if new.commissioner_id is not null and not exists(select 1 from public.profiles where id=new.commissioner_id and role='commissioner') then
   raise exception 'Assign a Commissioner account to this match.'; end if;
 if new.status='live' and new.commissioner_id is not null then
   insert into public.commissioner_controls(commissioner_id,match_id) values(new.commissioner_id,new.id)
    on conflict(commissioner_id) do nothing;
   select match_id into other_match from public.commissioner_controls where commissioner_id=new.commissioner_id;
   if other_match is distinct from new.id then raise exception 'This commissioner must finish the active match first.'; end if;
 end if;
 return new;
end $$;
-- Summary writes go through the RPC below. That function uses a narrowly scoped
-- local flag; the guard still authenticates its caller and preserves old guards.
create or replace function public.guard_official_summary() returns trigger
language plpgsql set search_path=public as $$
begin
 if new.commissioner_summary is distinct from old.commissioner_summary and
  not (current_user<>'authenticated' and current_setting('app.official_summary_rpc',true)='yes') then
   raise exception 'Use Save summary in Reports.'; end if;
 return new;
end $$;
drop trigger if exists official_match_control_guard on public.matches;
create trigger official_match_control_guard before insert or update on public.matches for each row execute function public.guard_official_match_control();
drop trigger if exists official_summary_guard on public.matches;
create trigger official_summary_guard before update on public.matches for each row execute function public.guard_official_summary();
create or replace function public.release_finished_control() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if new.status='finished' then delete from public.commissioner_controls where match_id=new.id; end if;
 return new;
end $$;
drop trigger if exists official_release_finished_control on public.matches;
create trigger official_release_finished_control after update of status on public.matches for each row execute function public.release_finished_control();
-- Events cannot be written in a live match that the assigned commissioner has
-- not claimed. Applies inside the existing security-definer event RPC as well.
create or replace function public.guard_official_event_control() returns trigger
language plpgsql security definer set search_path=public as $$
declare m public.matches; mid uuid;
begin
 mid:=case when tg_op='DELETE' then old.match_id else new.match_id end;
 select * into m from public.matches where id=mid;
 if public.has_role('{commissioner}') then
   if m.commissioner_id is distinct from auth.uid() then raise exception 'Not your assigned match.'; end if;
   if m.status='live' and not exists(select 1 from public.commissioner_controls where commissioner_id=auth.uid() and match_id=m.id) then
    raise exception 'Take control of this match first.'; end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
drop trigger if exists official_event_control_guard on public.match_events;
create trigger official_event_control_guard before insert or update or delete on public.match_events for each row execute function public.guard_official_event_control();

create table if not exists public.official_match_reports (
 id uuid primary key default gen_random_uuid(),
 match_id uuid not null references public.matches(id),
 author_id uuid not null references public.profiles(id),
 duty text not null check(duty in('centre','assistant_1','assistant_2')),
 body text not null default '' check(length(body)<=10000),
 voice_path text, status text not null default 'draft' check(status in('draft','submitted')),
 revision int not null default 1, submitted_at timestamptz, updated_at timestamptz not null default now(),
 unique(match_id,author_id),
 check(status='draft' or length(trim(body))>0 or voice_path is not null)
);
alter table public.official_match_reports enable row level security;
revoke all on public.official_match_reports from anon,authenticated;
grant select on public.official_match_reports to authenticated;
drop policy if exists official_report_private_read on public.official_match_reports;
create policy official_report_private_read on public.official_match_reports for select to authenticated using(
 author_id=auth.uid() or (status='submitted' and (public.has_role('{admin}') or exists(
 select 1 from public.matches m where m.id=match_id and m.commissioner_id=auth.uid() and public.has_role('{commissioner}'))))
);
create index if not exists official_reports_match_status on public.official_match_reports(match_id,status);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('official-reports','official-reports',false,10485760,array['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/x-m4a'])
 on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists official_voice_upload on storage.objects;
create policy official_voice_upload on storage.objects for insert to authenticated with check(
 bucket_id='official-reports' and public.has_role('{official}')
 and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.matches m where m.id::text=(storage.foldername(name))[2]
 and public.is_assigned_match_official(m.id,auth.uid()))
);
create or replace function public.can_read_official_voice(p_path text) returns boolean
language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (split_part(p_path,'/',1)=auth.uid()::text or exists(
 select 1 from public.official_match_reports r join public.matches m on m.id=r.match_id
 where r.voice_path=p_path and r.status='submitted' and
 (public.has_role('{admin}') or (m.commissioner_id=auth.uid() and public.has_role('{commissioner}')))))
$$;
revoke all on function public.can_read_official_voice(text) from public;
grant execute on function public.can_read_official_voice(text) to authenticated,anon;
drop policy if exists official_voice_read on storage.objects;
create policy official_voice_read on storage.objects for select to authenticated using(
 bucket_id='official-reports' and public.can_read_official_voice(name)
);
-- Existing projects may have broad permissive storage policies. Restrictive
-- bucket fences ensure those cannot accidentally make private reports public.
drop policy if exists official_voice_private_fence on storage.objects;
create policy official_voice_private_fence on storage.objects as restrictive for select to authenticated,anon using(
 bucket_id<>'official-reports' or public.can_read_official_voice(name)
);
drop policy if exists official_voice_insert_fence on storage.objects;
create policy official_voice_insert_fence on storage.objects as restrictive for insert to authenticated,anon with check(
 bucket_id<>'official-reports' or (public.has_role('{official}') and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.matches m where m.id::text=(storage.foldername(name))[2] and public.is_assigned_match_official(m.id,auth.uid())))
);
drop policy if exists official_voice_no_replace on storage.objects;
create policy official_voice_no_replace on storage.objects as restrictive for update to authenticated,anon using(bucket_id<>'official-reports') with check(bucket_id<>'official-reports');
drop policy if exists official_voice_no_delete on storage.objects;
create policy official_voice_no_delete on storage.objects as restrictive for delete to authenticated,anon using(bucket_id<>'official-reports');
-- No UPDATE or DELETE policy for app accounts: uploaded recordings cannot be
-- replaced or removed, including in a simultaneous submit/delete race. Re-record
-- uses a new random path. Unused uploads require trusted storage maintenance.
drop policy if exists official_voice_delete_unused on storage.objects;
create or replace function public.save_official_report(p_match_id uuid,p_body text,p_voice_path text,p_submit boolean,p_revision int default 0)
returns public.official_match_reports language plpgsql security definer set search_path=public as $$
declare r public.official_match_reports; m public.matches; v_duty text; obj record;
begin
 if not public.has_role('{official}') then raise exception 'Official account required.'; end if;
 select * into m from public.matches where id=p_match_id for update;
 select case when o.id=m.referee_id then 'centre' when o.id=m.assistant_referee_1_id then 'assistant_1' else 'assistant_2' end
 into v_duty from public.officials o where o.user_id=auth.uid()
 and o.id in(m.referee_id,m.assistant_referee_1_id,m.assistant_referee_2_id);
 if v_duty is null then raise exception 'You are not assigned to this match.'; end if;
 if length(coalesce(p_body,''))>10000 then raise exception 'Report is too long (maximum 10000 characters).'; end if;
 if p_voice_path is not null then
  if split_part(p_voice_path,'/',1)<>auth.uid()::text or split_part(p_voice_path,'/',2)<>p_match_id::text then
   raise exception 'Recording does not belong to this report.'; end if;
  select * into obj from storage.objects where bucket_id='official-reports' and name=p_voice_path for share;
  if obj.id is null then raise exception 'Recording has not uploaded. Save again after upload completes.'; end if;
 end if;
 select * into r from public.official_match_reports where match_id=m.id and author_id=auth.uid() for update;
 if r.status='submitted' then raise exception 'Submitted reports are preserved and cannot be edited.'; end if;
 if coalesce(r.revision,0)<>coalesce(p_revision,0) then raise exception 'Report changed on another device. Reload before saving.'; end if;
 if p_submit and length(trim(coalesce(p_body,'')))=0 and p_voice_path is null then raise exception 'Add text or a voice recording before submitting.'; end if;
 if p_submit and m.commissioner_id is null then raise exception 'No commissioner is assigned yet. Save a draft and ask the admin.'; end if;
 if r.id is null then
  insert into public.official_match_reports(match_id,author_id,duty,body,voice_path,status,submitted_at)
  values(m.id,auth.uid(),v_duty,coalesce(p_body,''),p_voice_path,case when p_submit then 'submitted' else 'draft' end,case when p_submit then now() end) returning * into r;
 else
  update public.official_match_reports set body=coalesce(p_body,''),voice_path=p_voice_path,duty=v_duty,
   status=case when p_submit then 'submitted' else 'draft' end,submitted_at=case when p_submit then now() end,
   revision=revision+1,updated_at=now() where id=r.id returning * into r;
 end if;
 if p_submit and to_regprocedure('public.notify_users(uuid[],text,text,text)') is not null then
  perform public.notify_users(array[m.commissioner_id],'Official report submitted','A text or voice report is ready for review.','/commissioner/match-center/reports');
 end if;
 return r;
end $$;
revoke all on function public.save_official_report(uuid,text,text,boolean,integer) from public,anon;
grant execute on function public.save_official_report(uuid,text,text,boolean,integer) to authenticated;
create or replace function public.save_commissioner_summary(p_match_id uuid,p_summary text,p_expected text)
returns void language plpgsql security definer set search_path=public as $$
declare m public.matches;
begin
 select * into m from public.matches where id=p_match_id for update;
 if m.id is null or not (public.has_role('{admin}') or (public.has_role('{commissioner}') and m.commissioner_id=auth.uid())) then raise exception 'Not authorised for this summary.'; end if;
 if m.report_finalized_at is not null then raise exception 'Ask an admin to reopen the finalised report first.'; end if;
 if length(coalesce(p_summary,''))>20000 then raise exception 'Summary is too long.'; end if;
 if m.commissioner_summary is distinct from p_expected then raise exception 'Summary changed on another device. Reload first.'; end if;
 perform set_config('app.official_summary_rpc','yes',true);
 update public.matches set commissioner_summary=p_summary where id=m.id;
 insert into public.match_correction_history(match_id,actor_id,actor_name,action,reason,before_data,after_data)
 values(m.id,auth.uid(),coalesce((select full_name from public.profiles where id=auth.uid()),'Commissioner'),'summary','Official reports reviewed',
 jsonb_build_object('summary',m.commissioner_summary),jsonb_build_object('summary',p_summary));
end $$;
revoke all on function public.save_commissioner_summary(uuid,text,text) from public,anon;
grant execute on function public.save_commissioner_summary(uuid,text,text) to authenticated;
-- Replace the old centre-only notification trigger: all three duty slots
-- now point to the Official dashboard; Commissioner notifications are retained.
create or replace function public.notify_match_assignment() returns trigger
language plpgsql security definer set search_path=public as $$
declare targets uuid[]; previous uuid[]; i int; uid uuid; duty_name text; fixture text;
begin
 if to_regprocedure('public.notify_users(uuid[],text,text,text)') is null then return new; end if;
 fixture:=coalesce((select name from public.teams where id=new.home_team_id),'TBD')||' v '||
  coalesce((select name from public.teams where id=new.away_team_id),'TBD')||' — '||
  coalesce(to_char(new.scheduled_at,'DD Mon YYYY, HH24:MI'),'Date TBC');
 if new.commissioner_id is not null and (tg_op='INSERT' or new.commissioner_id is distinct from old.commissioner_id) then
  perform public.notify_users(array[new.commissioner_id],'New match assignment',fixture,'/commissioner/match-center/live/'||new.id);
 end if;
 targets:=array[new.referee_id,new.assistant_referee_1_id,new.assistant_referee_2_id];
 if tg_op='UPDATE' then previous:=array[old.referee_id,old.assistant_referee_1_id,old.assistant_referee_2_id]; else previous:=array[null::uuid,null::uuid,null::uuid]; end if;
 for i in 1..3 loop
  if targets[i] is not null and targets[i] is distinct from previous[i] then
   select user_id into uid from public.officials where id=targets[i];
   duty_name:=case i when 1 then 'Centre referee' when 2 then 'Assistant referee 1' else 'Assistant referee 2' end;
   if uid is not null then perform public.notify_users(array[uid],'New Official assignment',duty_name||': '||fixture,'/official'); end if;
  end if;
 end loop;
 return new;
end $$;
drop trigger if exists trg_notify_match_assignment on public.matches;
create trigger trg_notify_match_assignment after insert or update of commissioner_id,referee_id,assistant_referee_1_id,assistant_referee_2_id on public.matches
 for each row execute function public.notify_match_assignment();
notify pgrst,'reload schema';
commit;
