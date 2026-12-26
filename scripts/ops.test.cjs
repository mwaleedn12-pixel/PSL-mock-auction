const {PGlite}=require("@electric-sql/pglite");
const fs=require("node:fs");
const assert=require("node:assert/strict");
async function verify(){
  const db=new PGlite();
  try{
    const migration=fs.readFileSync("supabase/migrations/20261225153018_hammerdown_recovery_monitor.sql","utf8");
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create schema cron;create table cron.job(jobid int,jobname text,active boolean);
      create table cron.job_run_details(jobid int,start_time timestamptz,end_time timestamptz,status text);
      create function cron.schedule(text,text,text) returns int language sql as 'select 1';
      insert into cron.job values(1,'hd-staging-clock',true);
      insert into cron.job_run_details values(1,now(),now(),'succeeded');
      create table hd_rooms(state jsonb);insert into hd_rooms values('{"auctionStatus":"Live"}');`);
    for(const [,name] of migration.matchAll(/jsonb_agg\(t\) from public\.(\w+) t/g)){
      if(name!=="hd_rooms")await db.exec("create table "+name+"(id int)");
    }
    await db.exec(migration);
    const row=async q=>(await db.query(q)).rows[0];
    const health=await row("select * from hd_ops.checks");
    assert.ok(health.clock_ok && health.backup_ok && health.overdue===0 && health.failed_jobs===0);
    await db.exec(`update hd_rooms set state='{"auctionStatus":"Live","timerExpiresAt":1}';
      update cron.job set active=false;select hd_ops.monitor();`);
    assert.equal((await row("select count(*) n from hd_ops.checks where not clock_ok and overdue=1")).n,1);
    assert.equal((await row("select payload#>>'{hd_rooms,0,state,auctionStatus}' status from hd_ops.snapshots")).status,"Live");
    for(const role of ["anon","authenticated","service_role"]){
      await db.exec("set role "+role);
      await assert.rejects(()=>db.query("select payload from hd_ops.snapshots"));
      await db.exec("reset role");
    }
    console.log("PASS private app snapshots, health and missed deadline detection with mocked scheduler");
  }finally{await db.close()}
}
verify().catch(e=>{console.error(e.message);process.exitCode=1});
