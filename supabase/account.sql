begin;
create table if not exists public.psl_reviews (
 user_id uuid primary key references auth.users(id) on delete cascade,
 rating smallint not null check (rating between 1 and 5),
 body text not null check (length(body)<=500),
 featured boolean not null default false,
 submitted_at timestamptz not null default now()
);
alter table public.psl_reviews enable row level security;
revoke all on public.psl_reviews from public,anon,authenticated;

-- Viewers do not have auth.users records. The browser keeps a private random
-- key so another submission updates the same review without publishing the key.
create table if not exists public.psl_viewer_reviews (
 viewer_key uuid primary key,
 rating smallint not null check (rating between 1 and 5),
 body text not null check (length(body)<=500),
 featured boolean not null default true,
 submitted_at timestamptz not null default now()
);
alter table public.psl_viewer_reviews enable row level security;
revoke all on public.psl_viewer_reviews from public,anon,authenticated;

create or replace function public.psl_submit_viewer_review(viewer_key uuid,rating integer,body text)
returns void language sql security definer set search_path=pg_catalog,public as $$
 insert into public.psl_viewer_reviews(viewer_key,rating,body) values($1,$2,trim($3))
 on conflict(viewer_key) do update set rating=excluded.rating,body=excluded.body,submitted_at=now(),featured=true
$$;
revoke all on function public.psl_submit_viewer_review(uuid,integer,text) from public;
grant execute on function public.psl_submit_viewer_review(uuid,integer,text) to anon,authenticated;

create or replace function public.psl_submit_review(rating integer,body text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if not exists(select from public.psl_user_roles where user_id=auth.uid()) then raise exception 'Sign in first';end if;
 insert into public.psl_reviews(user_id,rating,body,featured) values(auth.uid(),$1,trim($2),true)
 on conflict(user_id) do update set rating=excluded.rating,body=excluded.body,submitted_at=now(),featured=true;
end $$;
create or replace function public.psl_featured_reviews()
returns table(name text,rating smallint,body text) language sql stable security definer set search_path=pg_catalog,public as $$
 select v.author,v.rating,v.body from (
   select case when u.display_name like '%@%' then 'Member'
          else coalesce(nullif(split_part(trim(u.display_name),' ',1),''),'Member') end author,
          r.rating,r.body,r.submitted_at,r.user_id as sort_key
     from public.psl_reviews r join public.psl_user_roles u using(user_id)
    where r.featured
   union all
   select 'Viewer',r.rating,r.body,r.submitted_at,r.viewer_key
     from public.psl_viewer_reviews r where r.featured
 ) v order by v.submitted_at desc,v.sort_key
$$;
create or replace function public.psl_update_name(new_name text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare team text;
begin
 new_name:=trim(new_name);
 if coalesce(length(new_name),0) not between 1 and 80 then raise exception 'Invalid display name';end if;
 update public.psl_user_roles set display_name=new_name where user_id=auth.uid() returning franchise_id into team;
 if not found then raise exception 'No profile';end if;
 if team is not null then
 update public.psl_auction_rooms r set state=jsonb_set(state,'{franchises}',(
 select jsonb_agg(case when f->>'id'=team then f||jsonb_build_object('ownerName',new_name) else f end order by idx)
 from jsonb_array_elements(r.state->'franchises') with ordinality a(f,idx)))
 where room_id='psl12-main' and jsonb_array_length(state->'franchises')>0;
 end if;
end $$;

create or replace function public.psl_delete_auction(auction_id text,blank jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare prior jsonb;
begin
 if not exists(select from public.psl_user_roles where user_id=auth.uid() and role='admin') then raise exception 'Auctioneer required';end if;
 select state into prior from public.psl_auction_rooms where room_id='psl12-main' for update;
 if prior is null or auction_id is null or prior#>>'{settings,id}' is distinct from auction_id or prior->>'auctionStatus' in ('Live','Paused')
 or blank#>>'{settings,deleted}' is distinct from 'true' or blank->'players' is distinct from '[]'::jsonb or blank->'tradeOffers' is distinct from '[]'::jsonb
 then raise exception 'Room changed or auction in progress';end if;
 update public.psl_auction_rooms set state=blank where room_id='psl12-main';
 update public.psl_franchise_invites set expires_at=now() where used_at is null and expires_at>now();
 return blank;
end $$;
revoke all on function public.psl_update_name(text),public.psl_submit_review(integer,text),public.psl_delete_auction(text,jsonb),public.psl_featured_reviews() from public,anon;
grant execute on function public.psl_update_name(text),public.psl_submit_review(integer,text),public.psl_delete_auction(text,jsonb) to authenticated;
grant execute on function public.psl_featured_reviews() to authenticated,anon;
commit;
