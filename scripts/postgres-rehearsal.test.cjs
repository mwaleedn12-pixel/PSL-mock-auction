// Native PostgreSQL concurrency and recovery test. Never uses the application's database.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {execFileSync} = require("node:child_process");
const {randomBytes,randomInt,randomUUID} = require("node:crypto");
const assert = require("node:assert/strict");
const build = require("./build-rooms.cjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"hammerdown-qa-"));
const data = path.join(tmp,"data");
const log = path.join(tmp,"postgres.log");
const passwordFile = path.join(tmp,"pw");
const port = String(randomInt(49000,59000));
const env = Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^PG/i.test(name)));
Object.assign(env,{PGHOST:"127.0.0.1",PGPORT:port,PGUSER:"hdqa",PGDATABASE:"postgres",PGPASSWORD:randomBytes(32).toString("hex"),PGCONNECT_TIMEOUT:"5"});
function run(tool,args,input=""){
  return execFileSync(tool,args,{env,input,encoding:"utf8",windowsHide:true,timeout:90000,stdio:["pipe","pipe","pipe"]}).trim();
}
const sql = (input,db="postgres")=>run("psql",["-XqAt","-v","ON_ERROR_STOP=1","-d",db],input);
// A detached Windows postmaster can inherit pipes and prevent the parent from seeing EOF.
const cli = (...args)=>execFileSync("pg_ctl",["-D",data,"-w",...args],{env,stdio:"ignore",windowsHide:true,timeout:90000});
let running=false;
try {
  fs.writeFileSync(passwordFile,env.PGPASSWORD+"\n",{mode:0o600});
  run("initdb",["-D",data,"-U","hdqa","-A","scram-sha-256","--pwfile="+passwordFile,"--no-locale","-E","UTF8"]);
  fs.unlinkSync(passwordFile);
  cli("-l",log,"-o","-h 127.0.0.1 -p "+port,"start");
  running=true;
  assert.equal(sql("show data_directory").replaceAll("\\","/"),data.replaceAll("\\","/"));
  console.log("Temporary cluster",sql("show server_version"));
  sql(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql as $$ select current_setting('qa.uid')::uuid $$;
    create table psl_user_roles(user_id uuid,role text,display_name text);`);
  sql(build());
  assert.equal(sql(fs.readFileSync("supabase/staging/health.sql","utf8")).replaceAll("\r",""),"0|0|0|0\nf");
  const ids = Array.from({length:8},()=>randomUUID());
  const clubs = ["iu","kk","pz","qg","ms","hhk","raw","lq"];
  const rooms=[randomUUID(),randomUUID()];
  for (const id of rooms) {
    const host=randomUUID();
    const fixture={
      settings:{id,roomCode:id.slice(0,10),defaultTimerSeconds:30,autoCloseBidding:true,enableRTM:false,
        minSquadSize:16,maxSquadSize:20,basePrices:[{price:6000000,increment:250000}]},
      currentPlayerIndex:0,auctionStatus:"Ready",timer:30,isTimerRunning:false,currentBids:[],eventLogs:[],
      franchiseStatuses:{},messages:[],players:Array.from({length:309},(_,i)=>({id:"p"+i,name:"Test "+i,status:"upcoming",basePrice:6000000})),
      franchises:clubs.map(id=>({id,name:id,remainingPurse:450000000,squadCount:0}))
    };
    sql(`insert into psl_user_roles values('${host}','admin','QA');
      set qa.uid='${host}'; select hd_create('${JSON.stringify(fixture)}');
      ${clubs.map((c,i)=>`set qa.uid='${host}';
        select hd_private('${id}','issue','{"team":"${c}"}');
        set qa.uid='${ids[i]}';
        select hd_private('${id}','claim',jsonb_build_object('team','${c}','name','QA ${i}','code',
          (select token from hd_invites where room_id='${id}' and team='${c}')));`).join("\n")}
      set qa.uid='${host}';
      select hd_save(room_id,state||'{"auctionStatus":"Live","isTimerRunning":true,"timerExpiresAt":1}',revision)
        from hd_rooms where room_id='${id}';`);
  }
  sql(`create table measures(room text, outcome text);
    create function attempt(i int) returns void language plpgsql as $$
    declare r text; f text; s jsonb; rev bigint; bid jsonb; outcome text;
    begin
      r:=(array['${rooms.join("','")}'])[1+i/8];
      f:=(array['${clubs.join("','")}'])[1+i%8];
      perform set_config('qa.uid',(array['${ids.join("','")}'])[1+i%8],true);
      select state,revision into strict s,rev from hd_rooms where room_id=r;
      bid:=jsonb_build_object('id',gen_random_uuid(),'franchiseId',f,'franchiseName',f,'playerId','p0',
        'amount',6000000+250000*jsonb_array_length(s->'currentBids'));
      begin
        perform hd_save(r,jsonb_set(s,'{currentBids}',s->'currentBids'||bid),rev);
        outcome:='accepted';
      exception when raise_exception then
        if sqlerrm='Room changed. Refresh before retrying.' then outcome:='stale';
        elsif sqlerrm='This team cannot bid again' then outcome:='already_leading';
        else raise; end if;
      end;
      insert into measures values(r,outcome);
    end $$;
    grant insert on measures to authenticated;`);
  const job=path.join(tmp,"load.sql");
  fs.writeFileSync(job,"set role authenticated;\nselect attempt(:client_id);\n");
  const stats=run("pgbench",["-n","-c","16","-j","4","-t","75","-f",job,"--exit-on-abort","postgres"]);
  console.log(stats.split("\n").filter(l=>/processed|failed|latency average|^tps/.test(l)).join("\n"));
  assert.equal(sql("select count(*) from measures"),"1200");
  console.log(sql("select outcome,count(*) from measures group by outcome"));
  assert.equal(sql("select count(*) from measures where outcome='stale'")>0,true);
  assert.equal(sql(`select count(*) from hd_rooms h where
    jsonb_array_length(state->'currentBids')=(select count(*) from measures where room=h.room_id and outcome='accepted')
    and jsonb_array_length(state->'currentBids')>1 and (state->>'timerExpiresAt')::bigint>extract(epoch from now())*1000
    and not exists(select from jsonb_array_elements(state->'currentBids') with ordinality t(b,n)
      where (b->>'amount')::bigint<>6000000+250000*(n-1))`),"2");
  sql("update hd_rooms set state=jsonb_set(state,'{timerExpiresAt}','1'); select hd_tick(); select hd_tick();");
  assert.equal(sql(`select count(*) from hd_rooms where state#>>'{players,0,status}'='sold'
    and jsonb_array_length(state->'eventLogs')=1 and
    (select sum(450000000-(x->>'remainingPurse')::bigint) from jsonb_array_elements(state->'franchises') x)
    =(state#>>'{currentBids,-1,amount}')::bigint`),"2");
  console.log("PASS duplicate settlement and purse integrity in both rooms");
  const backup=path.join(tmp,"qa.dump");
  run("pg_dump",["-Fc","-f",backup,"postgres"]);
  sql("create database restored");
  run("pg_restore",["-e","-d","restored",backup]);
  const snapshot="select room_id,revision,state from hd_rooms order by room_id; select * from hd_seats order by room_id,user_id;";
  assert.equal(sql(snapshot,"restored"),sql(snapshot));
  sql(fs.readFileSync("supabase/staging/rollback.sql","utf8"),"restored");
  assert.equal(sql(snapshot,"restored"),sql(snapshot));
  assert.equal(sql("select has_table_privilege('anon','hd_rooms','SELECT')","restored"),"f");
  console.log("PASS native backup, restore, room and seat equality, rollback");
} catch (error) {
  console.error(error.message,error.stderr?.slice(-700));
  if(!running && fs.existsSync(log)) console.error(fs.readFileSync(log,"utf8").slice(-500));
  process.exitCode=1;
} finally {
  if(running) cli("stop","-m","fast");
  if(!fs.existsSync(path.join(data,"postmaster.pid")) && path.dirname(tmp)===os.tmpdir() && path.basename(tmp).startsWith("hammerdown-qa-"))
    fs.rmSync(tmp,{recursive:true,force:true});
}
