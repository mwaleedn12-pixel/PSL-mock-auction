-- Build using node scripts/build-rooms.cjs. Separate tables leave legacy rooms intact.
create table public.hd_rooms (
  room_id text primary key, host_id uuid not null default auth.uid(),
  state jsonb not null, revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint room_identity check (state#>>'{settings,id}' is not distinct from room_id)
);
create unique index hd_codes on public.hd_rooms (upper(replace(state#>>'{settings,roomCode}','-','')));
create table public.hd_seats (
  room_id text references public.hd_rooms on delete cascade, user_id uuid not null,
  franchise_id text, display_name text not null, role text not null check(role in ('admin','team_owner')),
  joined timestamptz default now(), primary key(room_id,user_id), unique(room_id,franchise_id)
);
create table public.hd_invites (
  room_id text references public.hd_rooms on delete cascade, team text,
  token uuid unique default gen_random_uuid(), expires timestamptz default now()+interval '72 hours',
  primary key(room_id,team)
);
create table public.hd_lists (
  room_id text, franchise_id text, watchlists jsonb not null, primary key(room_id,franchise_id),
  foreign key(room_id,franchise_id) references public.hd_seats(room_id,franchise_id) on delete cascade
);
create table public.hd_chat (
  id uuid primary key default gen_random_uuid(), room_id text references public.hd_rooms on delete cascade,
  sender_id uuid not null, sender_role text, sender_name text, franchise_id text,
  created_at timestamptz default clock_timestamp(), message text check(length(trim(message)) between 1 and 2000)
);
create index hd_inbox on public.hd_chat(room_id,created_at desc);
create index hd_users on public.hd_seats(user_id,joined desc);
create table public.hd_sessions (
  room_id text, user_id uuid, tab uuid, until_at timestamptz not null,
  primary key(room_id,user_id,tab), foreign key(room_id,user_id) references public.hd_seats on delete cascade
);
create index hd_expiry on public.hd_sessions(until_at);
create table public.hd_visits (
  id uuid default gen_random_uuid() primary key, room_id text references public.hd_rooms on delete cascade,
  team text not null, entered boolean not null, at_ms bigint not null
);
create index hd_recent on public.hd_visits(room_id,at_ms desc);
do $$
declare t text;
begin
 foreach t in array array['hd_rooms','hd_seats','hd_invites','hd_lists','hd_chat','hd_sessions','hd_visits'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated',t);
   if t in ('hd_rooms','hd_chat','hd_lists','hd_visits') and exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
     execute format('alter publication supabase_realtime add table public.%I',t);
   end if;
 end loop;
end $$;
grant select on public.hd_rooms,public.hd_visits to authenticated,anon;
grant select on public.hd_seats,public.hd_lists,public.hd_chat to authenticated;
create policy self_only on public.hd_seats for select using(user_id=(select auth.uid()));
create policy team_only on public.hd_lists for select using(exists(select from public.hd_seats m where m.room_id=hd_lists.room_id and m.franchise_id=hd_lists.franchise_id and m.user_id=(select auth.uid())));
create policy member_only on public.hd_chat for select using(exists(select from public.hd_seats m where m.room_id=hd_chat.room_id and m.user_id=(select auth.uid())));
-- Public viewer links are capabilities. No listing of other rooms.
create function public.hd_room_access(r text) returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-hd-room'=r,false)
 or exists(select from public.hd_seats where room_id=r and user_id=auth.uid())
$$;
create policy room_read on public.hd_rooms for select using(public.hd_room_access(room_id));
create policy visits_read on public.hd_visits for select using(public.hd_room_access(room_id));
create function public.hd_code(code text) returns text language sql stable security definer set search_path=pg_catalog,public as $$
 select room_id from public.hd_rooms where upper(replace(state#>>'{settings,roomCode}','-',''))=upper(replace(trim(code),'-','')) and length(trim(code))>=8
$$;
create function public.hd_create(p_state jsonb) returns text language plpgsql security definer set search_path=pg_catalog,public as $$
declare r text:=p_state#>>'{settings,id}'; n text;
begin
 select display_name into n from public.psl_user_roles where user_id=auth.uid() and role='admin';
 if n is null or r::uuid is null or p_state->>'auctionStatus' is distinct from 'Ready' or coalesce(p_state#>>'{settings,roomCode}','')='' then raise exception 'Invalid room or auctioneer'; end if;
 insert into public.hd_rooms(room_id,state) values(r,p_state);
 insert into public.hd_seats(room_id,user_id,role,display_name) values(r,auth.uid(),'admin',n);
 return r;
end $$;
create function public.hd_private(r text, op text, payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare m public.hd_seats; f text:=payload->>'team'; n text:=trim(payload->>'name'); result jsonb; s jsonb; pos int; seat_uid uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select state into strict s from public.hd_rooms where room_id=r for update;
 select * into m from public.hd_seats where room_id=r and user_id=auth.uid();
 if op='claim' or (op in ('issue','release') and m.role='admin') then
   select ord-1 into strict pos from jsonb_array_elements(s->'franchises') with ordinality a(v,ord) where v->>'id'=f;
   if op='issue' then
     if exists(select from public.hd_seats where room_id=r and franchise_id=f) then raise exception 'Team already assigned'; end if;
     insert into public.hd_invites(room_id,team) values(r,f) on conflict(room_id,team) do update set token=default,expires=default returning to_jsonb(token) into result;
     return result;
   elsif op='claim' then
     if coalesce(length(n),0) not between 2 and 80 then raise exception 'Invalid owner name'; end if;
     delete from public.hd_invites where room_id=r and team=f and token=(payload->>'code')::uuid and expires>clock_timestamp();
     if not found then raise exception 'Invitation invalid or expired'; end if;
     insert into public.hd_seats(room_id,user_id,franchise_id,display_name,role) values(r,auth.uid(),f,n,'team_owner');
   else
     delete from public.hd_invites where room_id=r and team=f;
     delete from public.hd_seats where room_id=r and franchise_id=f;
     n:='';
   end if;
   update public.hd_rooms set state=jsonb_set(s,array['franchises',pos::text],s->'franchises'->pos||jsonb_build_object('isClaimed',op='claim','ownerName',n)) where room_id=r;
   return to_jsonb(f);
 elsif op='rename' and m.user_id is not null and length(n) between 2 and 80 then
   update public.hd_seats set display_name=n where room_id=r and user_id=auth.uid();
   if m.role='team_owner' then
     select ord-1 into strict pos from jsonb_array_elements(s->'franchises') with ordinality a(v,ord) where v->>'id'=m.franchise_id;
     update public.hd_rooms set state=jsonb_set(s,array['franchises',pos::text,'ownerName'],to_jsonb(n)) where room_id=r;
   else
     update public.psl_user_roles set display_name=n where user_id=auth.uid() and role='admin';
   end if;
 elsif op='wishlist' and m.role='team_owner' and jsonb_typeof(payload->'items')='array' then
   if exists(select from jsonb_array_elements(payload->'items') x where x->>'franchiseId' is distinct from m.franchise_id) then raise exception 'Invalid wishlist'; end if;
   insert into public.hd_lists values(r,m.franchise_id,payload->'items') on conflict(room_id,franchise_id) do update set watchlists=excluded.watchlists;
 elsif op='chat' and m.user_id is not null and payload->>'text' is not null then
   insert into public.hd_chat(room_id,sender_id,sender_role,sender_name,franchise_id,message) values(r,m.user_id,m.role,m.display_name,m.franchise_id,payload->>'text') returning to_jsonb(hd_chat) into result;
   return result;
 elsif op='remove' and m.role='admin' then
   delete from public.hd_chat where room_id=r and id=(payload->>'id')::uuid;
 elsif op='delete' and m.role='admin' and s->>'auctionStatus' not in ('Live','Paused') then
   delete from public.hd_rooms where room_id=r;
 else raise exception 'Action denied'; end if;
 return 'true';
end $$;
create function public.hd_revision() returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 new.updated_at:=clock_timestamp();
 new.revision:=old.revision+1;
 return new;
end $$;
create trigger hd_version before update on public.hd_rooms for each row execute function public.hd_revision();
create function public.hd_visit(r text, session_id uuid, leaving boolean default false) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare f text;
begin
 select coalesce(franchise_id,'') into strict f from public.hd_seats where room_id=r and user_id=auth.uid() for update;
 if leaving then
   update public.hd_sessions set until_at=now()+interval '2 seconds' where room_id=r and user_id=auth.uid() and tab=session_id;
 else
   if not exists(select from public.hd_sessions where room_id=r and user_id=auth.uid()) then
     insert into public.hd_visits(room_id,team,entered,at_ms) values(r,f,true,extract(epoch from clock_timestamp())*1000);
   end if;
   insert into public.hd_sessions values(r,auth.uid(),session_id,now()+interval '35 seconds') on conflict(room_id,user_id,tab) do update set until_at=excluded.until_at;
 end if;
end $$;
