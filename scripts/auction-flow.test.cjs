// Run with node scripts/auction-flow.test.cjs. No account credentials are needed.
// Each mounted provider has a separate transport and role. No production writes.
const fs = require('fs'), path = require('path'), Module = require('module')
const assert = require('node:assert/strict'), ts = require('typescript')
const {PGlite}=require('@electric-sql/pglite')
const React=require("react")
const orig=Module._resolveFilename
Module._resolveFilename=function(id,...args){
 return orig.call(this,id.startsWith("@/")?path.resolve("src",id.slice(2)):id,...args)
}
const renderer=require('react-test-renderer')
function compile(file){
 return ts.transpileModule(fs.readFileSync(file,"utf8"),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
}
require.extensions[".tsx"]=require.extensions[".ts"]=(m,file)=>m._compile(compile(file),file)
const {newDraft}=require('../src/app/admin/model')
const file=require.resolve('../src/context/AuctionContext')
const js=compile(file), db=new PGlite()
const users=[], roots=[], sockets=[], times=[]
const ids=process.argv.includes("--auth-ids")?JSON.parse(fs.readFileSync("build/auction-qa/ids.json")):Array.from({length:8},()=>crypto.randomUUID())
assert.equal(new Set(ids).size,8)
const state={...newDraft({defaultTimerSeconds:30,openingDelaySeconds:2},"QA",""),currentPlayerIndex:-1,auctionStatus:"Ready",currentBids:[],franchiseStatuses:{},timer:30,isTimerRunning:false,timerExpiresAt:null,rtmState:null,announcementOverlay:null,watchlists:[],messages:[],eventLogs:[],rulePreset:"PSL12"}
state.players=structuredClone(require('../src/data/initialPlayers').INITIAL_PLAYERS)
const clubs=state.franchises
const [one,two,three]=state.players
for (const p of [one,two,three]) Object.assign(p,{status:"upcoming",basePrice:6000000,previousFranchiseId:undefined})
one.previousFranchiseId=clubs[0].id
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(check,label,ms=4500)=>{
 const end=Date.now()+ms
 while(!check()){if(Date.now()>end)throw Error("Timeout "+label);await sleep(12)}
}
const read=async()=>(await db.query('select state from psl_auction_rooms')).rows[0].state
async function relay(){
 const data=await read()
 renderer.unstable_batchedUpdates(()=>sockets.forEach(socket=>{if(socket.online)socket.event({new:{state:structuredClone(data)}})}))
}
function mount(i) {
 const profile={role:i===8?"admin":"team_owner",display_name:"Test "+i,franchise_id:clubs[i]?.id}
 const user=i===9?null:{user:{id:ids[i]||crypto.randomUUID(),email:"qa@example.invalid"}}
 const socket=sockets[i]={online:true}
 const client={
  auth:{onAuthStateChange(fn){fn('INITIAL_SESSION',user);return {data:{subscription:{unsubscribe(){}}}}}},
  from(table){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:table==="psl_user_roles"?profile:null}),order:async()=>({data:[]})}},
  channel(name){return {on(type,config,fn){if(config.table==="psl_auction_rooms")socket.event=fn;return this},subscribe(fn){if(fn){socket.status=fn;fn("SUBSCRIBED")}return this},unsubscribe(){}}},
  async rpc(fn,p){
   try{
    await db.transaction(async tx=>{
     await tx.query("select set_config('test.uid',$1,true)",[ids[i]])
     if(fn==="psl_save_auction_state")await tx.query("select psl_save_auction_state('psl12-main',$1)",[JSON.stringify(p.p_state)])
     else if(fn==="psl_rtm_choice")await tx.query("select psl_rtm_choice($1,$2,$3,$4,$5)",[p.choice,p.amount,p.deadline,p.player,p.auction])
     else throw Error(fn)
    })
    await relay()
    return {}
   }catch(e){return {error:e}}
  }
 }
 const api={isSupabaseConfigured:()=>true,getSupabase:()=>client,fetchRemoteAuctionState:read,recordSupabaseBid:async()=>{},
 saveRemoteAuctionState:async data=>{assert.equal(i,8);await db.query("update psl_auction_rooms set state=$1",[JSON.stringify(data)]);await relay();return true}}
 const mod=new Module(file,module)
 mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file))
 mod.require=id=>id==="@/lib/supabase"?api:require(id)
 mod._compile(js,file)
 const {AuctionProvider,useAuction}=mod.exports
 function Probe(){users[i]=useAuction();return null}
 roots.push(renderer.create(React.createElement(AuctionProvider,null,React.createElement(Probe)),{unstable_isConcurrent:true}))
}
async function main(){
 await db.exec(`create role authenticated;create role anon;create schema auth;
 create table psl_user_roles(user_id uuid primary key,role text,franchise_id text,display_name text);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function psl_my_role() returns text language sql as $$select role from psl_user_roles where user_id=auth.uid()$$;
 create table psl_auction_rooms(room_id text primary key,state jsonb);`)
 const sql=fs.readFileSync("supabase/role_security.sql","utf8"), pos=sql.indexOf("CREATE OR REPLACE FUNCTION public.psl_save_auction_state")
 await db.exec(sql.slice(pos,sql.indexOf("$$;",pos)+3))
 await db.exec(fs.readFileSync("supabase/rtm.sql","utf8"))
 await db.query("insert into psl_auction_rooms values ('psl12-main',$1)",[JSON.stringify(state)])
 for (let i=0;i<8;i++)await db.query("insert into psl_user_roles values($1,'team_owner',$2,$3)",[ids[i],clubs[i].id,"Test "+i])
 global.location={pathname:'/auction',search:''}
 global.localStorage=global.sessionStorage={getItem:()=>null,setItem:()=>{}}
 global.window={location,setInterval,clearInterval,setTimeout,addEventListener(){},removeEventListener(){}}
 global.document={addEventListener(){},removeEventListener(){},visibilityState:"visible"}
 for(let i=0;i<10;i++)mount(i)
 await until(()=>users.filter(u=>u?.authReady).length===10,"login")
 const admin=()=>users[8], viewers=()=>users[9], sync=(test,label)=>until(()=>users.every(test),label)
 for(let i=0;i<8;i++)assert.equal(users[i].activeFranchise.id,clubs[i].id)
 assert.equal(admin().role,"admin")
 assert.equal(viewers().role,"spectator")
 console.log("PASS 10 mounted clients with",state.players.length,"players")
 admin().startAuction(true)
 await sync(u=>u.auctionStatus==="Live","start")
 admin().openRun([one.id,two.id])
 await sync(u=>u.currentPlayer?.id===one.id,"opening")
 assert.equal((await viewers().placeBid(clubs[0].id)).success,false)
 const race=await Promise.all([users[2].placeBid(),users[3].placeBid()])
 assert.equal(race.filter(r=>r.success).length,1,JSON.stringify(race))
 await sync(u=>u.currentBids.length===1,"race")
 users[1].skipCurrentPlayer()
 await sync(u=>u.franchiseStatuses[clubs[1].id]==="skipped","skip")
 admin().pauseAuction()
 await sync(u=>u.auctionStatus==="Paused","pause")
 assert.equal((await users[1].placeBid()).success,false)
 admin().resumeAuction()
 await sync(u=>u.auctionStatus==="Live","resume")
 sockets[9].online=false;sockets[9].status("CHANNEL_ERROR")
 for(const i of [1,0,1,2,3,4,5,6,7,1]){
  const t=performance.now(), result=await users[i].placeBid()
  assert.ok(result.success,result.message)
  await until(()=>users.slice(0,9).every(u=>u.highestBid?.franchiseId===clubs[i].id && u.timer===30),"bid reset")
  times.push(Math.round(performance.now()-t))
 }
 console.log("PASS simultaneous bid, skip, pause, re-entry, all eight owners, local ms",times)
 // The spectator can receive bids by HTTP every three seconds even with the socket offline.
 await sync(u=>u.currentBids.length===11,"HTTP fallback",6500)
 users[5].skipCurrentPlayer()
 await until(()=>admin().franchiseStatuses[clubs[5].id]==="skipped","skip while spectator disconnected")
 sockets[9].online=true;sockets[9].status("SUBSCRIBED")
 await sync(u=>u.franchiseStatuses[clubs[5].id]==="skipped","reconnect")
 // Realtime can omit a large state value. Simulate a missed event and an update notification.
 sockets[9].online=false
 users[4].outCurrentPlayer()
 await until(()=>admin().franchiseStatuses[clubs[4].id]==="out","withdraw")
 assert.equal((await users[4].placeBid()).success,false)
 sockets[9].online=true
 sockets[9].event({eventType:"UPDATE",new:{}})
 await sync(u=>u.franchiseStatuses[clubs[4].id]==="out","recover missing payload")
 const purse=admin().franchises[0].remainingPurse
 admin().finalizePlayer(false)
 viewers().finalizePlayer(true)
 await sleep(100)
 assert.ok(users.every(u=>u.currentPlayer?.status==="upcoming" && !u.rtmState))
 admin().finalizePlayer(true)
 await sync(u=>u.rtmState?.stage==="prompt_rtm","RTM")
 assert.equal(await users[0].respondRtm("exercise"),"")
 await sync(u=>u.rtmState?.stage==="awaiting_raise","exercise")
 assert.equal(await users[1].respondRtm("raise",15000000),"")
 await sync(u=>u.rtmState?.stage==="rtm_decision","raise")
 assert.equal(await users[0].respondRtm("match"),"")
 await sync(u=>u.currentPlayer?.soldToFranchiseId===clubs[0].id,"match sale")
 assert.equal(admin().franchises[0].remainingPurse,purse-15000000)
 assert.ok(admin().undoLastAuctionResult().success)
 await sync(u=>!u.currentPlayer&&u.settings.customQueue?.includes(one.id),"undo")
 await sleep(2150)
 assert.ok(users.every(u=>!u.currentPlayer&&!u.isTimerRunning&&u.franchises[0].remainingPurse===purse))
 console.log("PASS reconnect, RTM exercise, raise, match, sale, refund and manual hold")
 admin().updateSettings({defaultTimerSeconds:5,autoCloseBidding:true})
 await sync(u=>u.settings.defaultTimerSeconds===5,"timer settings")
 admin().openRun([two.id,three.id])
 await sync(u=>u.currentPlayer?.id===two.id,"manual open")
 await until(()=>users.every(u=>u.currentPlayer?.status==="unsold"),"auto unsold",7500)
 await sync(u=>u.currentPlayer?.id===three.id,"next")
 assert.ok((await users[3].placeBid()).success)
 await sync(u=>u.highestBid,"final bid")
 await until(()=>users.every(u=>u.currentPlayer?.status==="sold"),"auto sold",7500)
 admin().pauseAuction()
 await sync(u=>u.auctionStatus==="Paused","pause during sale")
 admin().resumeAuction()
 await sync(u=>u.auctionStatus==="Live" && !u.isTimerRunning,"no restart after sale")
 await sync(u=>!u.currentPlayer,"no automatic opening")
 admin().openRun([one.id])
 await sync(u=>u.currentPlayer?.id===one.id,"explicitly reopen")
 assert.ok((await users[0].placeBid()).success)
 await sync(u=>u.highestBid,"last bid")
 admin().finalizePlayer(true)
 await sync(u=>!u.currentPlayer,"end of queue")
 admin().finishAuction()
 await sync(u=>u.auctionStatus==="Completed","finish")
 console.log("PASS unsold, next player, sold, manual reopen, completion and spectator synchronization")
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.message,e.stack?.split("\n")[1]);console.log(users.map(u=>[u.role,u.auctionStatus,u.currentPlayer?.status,u.rtmState?.stage,u.roomIssue,u.authIssue]));process.exit(1)})
