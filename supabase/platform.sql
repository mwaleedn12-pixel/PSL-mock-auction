begin;
create table if not exists public.psl_platform_defaults (
  id int primary key check (id=1),
  config jsonb not null check (jsonb_typeof(config)='object')
);
alter table public.psl_platform_defaults enable row level security;
revoke all on public.psl_platform_defaults from public, anon, authenticated;
grant select,insert,update on public.psl_platform_defaults to authenticated;

create schema if not exists hammerdown_private;
revoke all on schema hammerdown_private from public, anon, authenticated;
grant usage on schema hammerdown_private to authenticated;
do $move$
begin
  if to_regprocedure('public.psl_platform_admin()') is not null then
    alter function public.psl_platform_admin() set schema hammerdown_private;
  end if;
end
$move$;
create or replace function hammerdown_private.psl_platform_admin()
returns boolean language sql stable security definer set search_path=''
as $$
 select public.psl_my_role()='admin' and exists (
   select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
     and lower(u.email)='support.hammerdown@gmail.com'
 )
$$;
revoke all on function hammerdown_private.psl_platform_admin() from public, anon;
grant execute on function hammerdown_private.psl_platform_admin() to authenticated;
drop policy if exists platform_read on public.psl_platform_defaults;
drop policy if exists platform_write on public.psl_platform_defaults;
drop policy if exists platform_insert on public.psl_platform_defaults;
drop policy if exists platform_update on public.psl_platform_defaults;
create policy platform_read on public.psl_platform_defaults for select to authenticated
 using ((select public.psl_my_role())='admin');
create policy platform_insert on public.psl_platform_defaults for insert to authenticated
 with check ((select hammerdown_private.psl_platform_admin()));
create policy platform_update on public.psl_platform_defaults for update to authenticated
 using ((select hammerdown_private.psl_platform_admin()))
 with check ((select hammerdown_private.psl_platform_admin()));

-- Only seed a new installation. Never replace settings saved in the dashboard.
insert into public.psl_platform_defaults(id,config)
values (1,'{"purse":45,"seconds":30,"minimum":16,"maximum":20,"overseas":7,"uncapped":2,
 "retentions":7,"rtm":2,"before":true,"after":true,"auto":true,"prefill":false,
 "players":[],"hidden":[]}'::jsonb)
on conflict(id) do nothing;
notify pgrst,'reload schema';
commit;

-- Count unique auctions independently of the single shared room. No draft content is uploaded.
begin;
create table if not exists hammerdown_private.auction_registry (
  auction_id text primary key,
  first_seen timestamptz not null default now()
);
alter table hammerdown_private.auction_registry enable row level security;
revoke all on hammerdown_private.auction_registry from public, anon, authenticated;

create or replace function hammerdown_private.track_auction_ids(ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.psl_my_role() is distinct from 'admin' then
    raise insufficient_privilege;
  end if;
  if cardinality(ids)>100 then raise exception 'Batch too large'; end if;
  insert into hammerdown_private.auction_registry(auction_id)
  select distinct id::text from unnest(ids) as t(id) where id is not null
  on conflict do nothing;
end $$;
create or replace function public.psl_track_auction_ids(ids uuid[])
returns void language sql security invoker set search_path='' as $$
  select hammerdown_private.track_auction_ids(ids);
$$;

insert into hammerdown_private.auction_registry(auction_id)
select state#>>'{settings,id}' from public.psl_auction_rooms
where nullif(state#>>'{settings,id}','') is not null and coalesce(state#>>'{settings,deleted}','false')<>'true'
on conflict do nothing;

create or replace function hammerdown_private.platform_overview(page_index int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or hammerdown_private.psl_platform_admin() is not true then
    raise insufficient_privilege;
  end if;
  with feedback as (
    select coalesce(nullif(u.display_name,''),'Member') as name,
      case when u.role='admin' then 'Auctioneer' when u.role='team_owner' then 'Owner' else 'Member' end as role,
      r.rating, r.body, r.submitted_at, r.featured, 'u'||r.user_id::text as sort_id
    from public.psl_reviews r left join public.psl_user_roles u on u.user_id=r.user_id
    union all
    select 'Spectator','Spectator',rating,body,submitted_at,featured,'s'||viewer_key::text
      from public.psl_viewer_reviews
  ), recent as (
    select name,role,rating,body,submitted_at,featured from feedback
    order by submitted_at desc, sort_id limit 6 offset greatest(page_index,0)::bigint*6
  )
  select jsonb_build_object(
    'users',(select count(*) from auth.users where deleted_at is null and not is_anonymous),
    'confirmed',(select count(*) from auth.users where deleted_at is null and not is_anonymous and email_confirmed_at is not null),
    'owners',(select count(*) from public.psl_user_roles where role='team_owner'),
    'hosts',(select count(*) from public.psl_user_roles where role='admin'),
    'auctions',(select count(*) from hammerdown_private.auction_registry),
    'live',(select count(*) from public.psl_auction_rooms where state->>'auctionStatus'='Live' and coalesce(state#>>'{settings,deleted}','false')<>'true'),
    'ratings',(select count(*) from feedback),
    'average',(select round(avg(rating),1) from feedback),
    'reviews',coalesce((select jsonb_agg(to_jsonb(recent)) from recent),'[]'::jsonb)
  ) into result;
  return result;
end $$;
create or replace function public.psl_platform_overview(page_index int default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
  select hammerdown_private.platform_overview(page_index);
$$;
revoke all on function hammerdown_private.track_auction_ids(uuid[]),public.psl_track_auction_ids(uuid[]),
  hammerdown_private.platform_overview(int),public.psl_platform_overview(int) from public,anon;
grant execute on function hammerdown_private.track_auction_ids(uuid[]),public.psl_track_auction_ids(uuid[]),
  hammerdown_private.platform_overview(int),public.psl_platform_overview(int) to authenticated;
notify pgrst,'reload schema';
commit;
