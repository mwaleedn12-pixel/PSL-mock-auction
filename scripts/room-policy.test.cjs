const {PGlite}=require("@electric-sql/pglite");
const assert=require("node:assert/strict");
const sql=require("node:fs").readFileSync("supabase/role_security.sql","utf8");
const section=(first,last)=>{const i=sql.indexOf(first),j=sql.indexOf(last,i+1);assert.ok(i>=0&&j>i);return sql.slice(i,j)};
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;
 create table psl_user_roles(user_id uuid,role text,franchise_id text);
 create table psl_private_team_state(franchise_id text);
 create table psl_auction_rooms(room_id text primary key, state jsonb);
 alter table psl_user_roles enable row level security;
 alter table psl_private_team_state enable row level security;
 alter table psl_auction_rooms enable row level security;
 grant select on psl_user_roles,psl_private_team_state to authenticated;
 grant select,insert,update,delete on psl_auction_rooms to anon,authenticated;
 insert into psl_user_roles values('00000000-0000-0000-0000-000000000001','admin',null),
 ('00000000-0000-0000-0000-000000000002','team_owner','iu');
 insert into psl_private_team_state values('iu'),('kk');
 `);
 const parts=[
 section("CREATE OR REPLACE FUNCTION public.psl_my_role", "DROP POLICY"),
 section('DROP POLICY IF EXISTS "psl rooms public read"', "-- Remove private"),
 section('DROP POLICY IF EXISTS "psl roles own read"', "CREATE TABLE IF NOT EXISTS"),
 section('DROP POLICY IF EXISTS "psl private team state read"', "CREATE TABLE IF NOT EXISTS")
 ].join("\n");
 await db.exec(parts);
 await db.exec(parts);
 const count=async q=>(await db.query(q)).rows.length;
 await db.exec("set role authenticated;set test.uid='00000000-0000-0000-0000-000000000001';insert into psl_auction_rooms values('main','{}')");
 assert.equal(await count("select * from psl_private_team_state"),2);
 assert.equal(await count("update psl_auction_rooms set state='{}' returning *"),1);
 await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'");
 assert.deepEqual((await db.query("select * from psl_private_team_state")).rows,[{franchise_id:"iu"}]);
 assert.equal(await count("select * from psl_user_roles"),1);
 assert.equal(await count("update psl_auction_rooms set state='{}' returning *"),0);
 await db.exec("set role anon");
 assert.equal(await count("select * from psl_auction_rooms"),1);
 assert.equal(await count("delete from psl_auction_rooms returning *"),0);
 await assert.rejects(db.query("select psl_my_role()"),/permission denied/);
 console.log("PASS repeatable policies, host writes, owner privacy, spectator read-only, private role lookup");
 await db.close()
})().catch(e=>{console.error(e.message);process.exitCode=1})
