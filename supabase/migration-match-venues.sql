-- Additive venue directory. No fixtures, scores, odds or old venue strings rewritten.
create table public.match_venues (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 2 and 120),
 area text not null default '' check(length(area)<=160),
 latitude double precision,
 longitude double precision,
 entrance_notes text not null default '' check(length(entrance_notes)<=500),
 confirmed boolean not null default false,
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 constraint match_venues_coordinates check ((latitude is null and longitude is null and not confirmed) or (latitude between -90 and 90 and longitude between -180 and 180 and latitude is not null and longitude is not null))
);
create unique index match_venues_unique_name on public.match_venues(lower(btrim(name)));
alter table public.match_venues enable row level security;
revoke all on public.match_venues from public,anon,authenticated;
grant select on public.match_venues to anon,authenticated;
grant insert,update on public.match_venues to authenticated;
create policy venue_public_read on public.match_venues for select to anon,authenticated using(true);
create policy venue_admin_insert on public.match_venues for insert to authenticated with check(public.has_role(array['admin']::text[]));
create policy venue_admin_update on public.match_venues for update to authenticated using(public.has_role(array['admin']::text[])) with check(public.has_role(array['admin']::text[]));
create function public.stamp_match_venue() returns trigger language plpgsql set search_path=public as $$
begin
 new.name:=btrim(new.name); new.area:=btrim(new.area); new.entrance_notes:=btrim(new.entrance_notes);
 if tg_op='INSERT' then new.revision:=1; else new.revision:=old.revision+1; end if;
 new.updated_at:=clock_timestamp(); return new;
end $$;
revoke all on function public.stamp_match_venue() from public,anon,authenticated;
create trigger match_venue_stamp before insert or update on public.match_venues for each row execute function public.stamp_match_venue();
alter table public.matches add column venue_id uuid references public.match_venues(id) on delete restrict;
create index matches_venue_id_idx on public.matches(venue_id) where venue_id is not null;
-- Existing commissioner score/report rights do not grant control of new venue links.
create function public.guard_match_venue_link() returns trigger language plpgsql set search_path=public as $$
begin
 if (tg_op='INSERT' and new.venue_id is not null) or (tg_op='UPDATE' and new.venue_id is distinct from old.venue_id) then
  if not coalesce(public.has_role(array['admin']::text[]),false) then raise exception 'Only an admin can change a saved match venue'; end if;
  if new.venue_id is not null and not exists(select 1 from public.match_venues where id=new.venue_id and confirmed) then raise exception 'Confirm this venue pin before linking it to a match'; end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_match_venue_link() from public,anon,authenticated;
create trigger guard_match_venue_link before insert or update of venue_id on public.matches for each row execute function public.guard_match_venue_link();
