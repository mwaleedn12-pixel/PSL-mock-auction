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
process.env.NEXT_PUBLIC_SALE_CLIPS="iu-01,iu-02"
const {newDraft}=require('../src/app/admin/model')
const file=require.resolve('../src/context/AuctionContext')
const js=compile(file), db=new PGlite()
const isolated=process.argv.includes("--isolated")
const users=[], roots=[], sockets=[], times=[]
const ids=process.argv.includes("--auth-ids")?JSON.parse(fs.readFileSync("build/auction-qa/ids.json")):Array.from({length:8},()=>crypto.randomUUID())
assert.equal(new Set(ids).size,8)
const state={...newDraft({defaultTimerSeconds:30,openingDelaySeconds:2},"QA",""),currentPlayerIndex:-1,auctionStatus:"Ready",currentBids:[],franchiseStatuses:{},timer:30,isTimerRunning:false,timerExpiresAt:null,rtmState:null,announcementOverlay:null,watchlists:[],messages:[],eventLogs:[],rulePreset:"PSL12"}
state.players=structuredClone(require('../src/data/initialPlayers').INITIAL_PLAYERS)
const clubs=state.franchises
const host=crypto.randomUUID()
const [one,two,three]=state.players
for (const p of [one,two,three]) Object.assign(p,{status:"upcoming",basePrice:6000000,previousFranchiseId:undefined})
one.previousFranchiseId=clubs[0].id
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(check,label,ms=4500)=>{
 const end=Date.now()+ms
 while(!check()){if(Date.now()>end)throw Error("Timeout "+label);await sleep(12)}
}
const read=async()=>(await db.query(isolated?"select state||jsonb_build_object('revision',revision) state from hd_rooms":'select state from psl_auction_rooms')).rows[0].state
async function relay(){
 const data=await read()
 renderer.unstable_batchedUpdates(()=>sockets.forEach(socket=>{if(socket.online)socket.event({new:{state:structuredClone(data)}})}))
}
function mount(i) {
 const profile={role:i===8?"admin":"team_owner",display_name:"Test "+i,franchise_id:clubs[i]?.id}
 const user=i===9?null:{user:{id:ids[i]||host,email:"qa@example.invalid"}}
 const socket=sockets[i]={online:true}
 const client={
  auth:{onAuthStateChange(fn){fn('INITIAL_SESSION',user);return {data:{subscription:{unsubscribe(){}}}}}},
  from(table){return {select(){return this},eq(){return this},
    maybeSingle:async()=>({data:table==="psl_user_roles"?profile:(await db.query("select watchlists from psl_private_team_state where franchise_id=$1",[profile.franchise_id])).rows[0]}),
    order:()=>table==="hd_chat"?{limit:async()=>({data:[]})}:db.query("select * from psl_auction_owner_messages order by created_at desc").then(result=>({data:result.rows}))}},
  channel(name){return {on(type,config,fn){
    if(config.table==="psl_auction_rooms")socket.event=fn
    if(config.table==="psl_auction_owner_messages")socket.message=fn
    return this},subscribe(fn){if(fn){if(name==="psl_live_auction_channel")socket.status=fn;fn("SUBSCRIBED")}return this},unsubscribe(){}}},
  async rpc(fn,p){
   try{
    const data=await db.transaction(async tx=>{
     await tx.query("select set_config('test.uid',$1,true)",[ids[i]||host])
     if(fn==="psl_post_owner_message")return (await tx.query("select * from psl_post_owner_message($1)",[p.p_message])).rows[0]
     if(fn==="psl_save_my_watchlist")return tx.query("select psl_save_my_watchlist($1)",[JSON.stringify(p.p_watchlist)])
     if(fn==="psl_save_auction_state")await tx.query("select psl_save_auction_state('psl12-main',$1)",[JSON.stringify(p.p_state)])
     else if(fn==="psl_rtm_choice")await tx.query("select psl_rtm_choice($1,$2,$3,$4,$5)",[p.choice,p.amount,p.deadline,p.player,p.auction])
     else throw Error(fn)
    })
    if(fn==="psl_post_owner_message"){
      for(const s of sockets)if(s.online)s.message?.({eventType:"INSERT",new:data})
      return {data}
    }
    if(fn==="psl_save_my_watchlist")return {}
    await relay()
    return {}
   }catch(e){return {error:e}}
  }
 }
 const api={isSupabaseConfigured:()=>true,getSupabase:()=>client,fetchRemoteAuctionState:read,recordSupabaseBid:async()=>{},
 saveRemoteAuctionState:async data=>{assert.equal(i,8);await db.query("update psl_auction_rooms set state=$1",[JSON.stringify(data)]);await relay();return true}}
 if(isolated){
  const r=state.settings.id
  Object.assign(api,{scoped:true,DEFAULT_ROOM_ID:r,roomRow:row=>row.state,
   scopedProfile:async()=>({data:profile}),
   saveRemoteAuctionState:async(data,id,expected)=>{
    const result=await client.rpc("hd_save",{p_room_id:id,p_state:data,expected})
    if(result.error)console.log(result.error.message)
    return !result.error
   }})
  client.rpc=async(fn,p)=>{
    try{
      await db.transaction(async tx=>{
        await tx.query("select set_config('test.uid',$1,true)",[ids[i]||host])
        if(fn==="hd_save")await tx.query("select hd_save($1,$2,$3)",[p.p_room_id,JSON.stringify(p.p_state),p.expected])
        else if(fn==="hd_step")await tx.query("select hd_step($1,$2,$3,$4,$5)",[p.r,p.action,p.amount,p.deadline,p.player])
        else throw Error(fn)
      })
      await relay();return {}
    }catch(error){return {error}}
  }
  const channel=client.channel
  client.channel=name=>{
    const ch=channel(name),on=ch.on
    ch.on=function(type,config,fn){return on.call(ch,type,{...config,table:config.table==="hd_rooms"?"psl_auction_rooms":config.table},fn)}
    return ch
  }
 }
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
 await db.exec("create table auth.users(id uuid primary key);create function psl_is_auctioneer() returns boolean language sql as $$select psl_my_role()='admin'$$;")
 await db.exec(sql.slice(sql.indexOf("CREATE TABLE IF NOT EXISTS public.psl_private_team_state"),sql.indexOf("CREATE OR REPLACE FUNCTION public.psl_delete_owner_message")))
 for(const id of [...ids,host])await db.query("insert into auth.users values($1)",[id])
 await db.query("insert into psl_user_roles values($1,'admin',null,'Host')",[host])
 await db.exec(sql.slice(pos,sql.indexOf("$$;",pos)+3))
 await db.exec(fs.readFileSync("supabase/rtm.sql","utf8"))
 await db.query("insert into psl_auction_rooms values ('psl12-main',$1)",[JSON.stringify(state)])
 for (let i=0;i<8;i++)await db.query("insert into psl_user_roles values($1,'team_owner',$2,$3)",[ids[i],clubs[i].id,"Test "+i])
 if(isolated){
   await db.exec(require("./build-rooms.cjs")())
   await db.query("select set_config('test.uid',$1,false)",[host])
   await db.query("select hd_create($1)",[JSON.stringify(state)])
   await db.query("insert into hd_seats(room_id,user_id,franchise_id,display_name,role) select $1,user_id,franchise_id,display_name,role from psl_user_roles where role='team_owner'",[state.settings.id])
 }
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
 const started = admin().settings.openedAt
 assert.ok(await viewers().stopAutoRun())
 assert.ok(await users[0].stopAutoRun())
 assert.equal(await admin().stopAutoRun(),"")
 await sync(u=>u.settings.openingQueue?.length===0 && u.settings.customQueue?.[0]===two.id,"hold category")
 assert.ok(users.every(u=>u.settings.openedAt===started && u.currentPlayer?.id===one.id && u.isTimerRunning))
 for(const enabled of [true,false]){
   admin().updateSettings({allowTradesAfterAuction:enabled})
   await sync(u=>u.settings.allowTradesAfterAuction===enabled,"live post-trade permission")
 }
 console.log("PASS host-only stop, preserved current player, custom queue and live post-trade toggle")
 if(isolated){
   const race=await Promise.all([users[2].placeBid(),users[3].placeBid()])
   assert.equal(race.filter(v=>v.success).length,1,JSON.stringify(race))
   await sync(u=>u.currentBids.length===1,"atomic race")
   assert.ok((await users[1].placeBid()).success)
   await sync(u=>u.currentBids.length===2,"second bid")
   admin().finalizePlayer(true)
   await sync(u=>u.rtmState?.stage==="prompt_rtm","start RTM")
   sockets[8].online=false
   assert.equal(await users[0].respondRtm("exercise"),"")
   await sync(u=>u.role==="admin"||u.rtmState?.stage==="awaiting_raise","exercise while host offline")
   assert.equal(await users[1].respondRtm("hold"),"")
   await sync(u=>u.role==="admin"||u.rtmState?.stage==="rtm_decision","hold while host offline")
   await db.exec("update hd_rooms set state=jsonb_set(state,'{rtmState,expiresAt}','1'); select hd_tick()")
   await relay()
   await sync(u=>u.role==="admin"||u.announcementOverlay?.type==="sold","offline host")
   sockets[8].online=true
   await admin().refreshAuction()
   await sync(u=>u.currentPlayer?.soldToFranchiseId===clubs[1].id,"resync sold")
   await db.exec("update hd_rooms set state=jsonb_set(state,'{announcementOverlay,expiresAt}','1'); select hd_tick()")
   await relay()
   await sync(u=>!u.currentPlayer && !u.isTimerRunning && u.settings.customQueue[0]===two.id,"hold after sale")
   admin().openRun([two.id])
   await sync(u=>u.currentPlayer?.id===two.id && u.isTimerRunning,"manual restart")
   console.log("PASS 10 clients on isolated room SQL, simultaneous bids, RTM, host offline and reconnect")
   return
 }
 users[0].toggleWatchlist(clubs[0].id,one.id)
 await until(()=>users[0].watchlists.length===1,"add wishlist")
 assert.equal(await users[0].editTarget({...users[0].watchlists[0],notes:"private test",maxIntendedBid:7000000}),true)
 await until(()=>users[0].watchlists[0]?.notes==="private test","edit target")
 await users[0].refreshAuction(true)
 assert.ok(users.slice(1).every(u=>!u.watchlists.length))
 assert.ok(!JSON.stringify(await read()).includes("private test"))
 assert.equal(await viewers().sendMessage("owners","Pause requested"),false)
 const request="Pause requested · "+state.settings.id
 assert.ok(await users[0].sendMessage("owners",request))
 await until(()=>admin().messages.some(m=>m.text===request && m.franchiseId===clubs[0].id),"admin gets pause request")
 users[0].pauseAuction()
 assert.equal(admin().auctionStatus,"Live")
 assert.ok(!viewers().messages.some(m=>m.text===request))
 const msg=admin().messages.find(m=>m.text===request)
 assert.ok(await admin().sendMessage("owners","Pause declined · "+state.settings.id+" · "+msg.id))
 await until(()=>users[0].messages.some(m=>m.text.endsWith(msg.id)),"decline acknowledgement")
 console.log("PASS private target, tab refresh, pause request, admin response, spectator isolation")
 assert.equal((await viewers().placeBid(clubs[0].id)).success,false)
 const race=await Promise.all([users[2].placeBid(),users[3].placeBid()])
 assert.equal(race.filter(r=>r.success).length,1,JSON.stringify(race))
 await sync(u=>u.currentBids.length===1,"race")
 sockets[7].online=false
 users[1].skipCurrentPlayer()
 await until(()=>admin().franchiseStatuses[clubs[1].id]==="skipped","skip received")
 assert.notEqual(users[7].franchiseStatuses[clubs[1].id],"skipped")
 await users[7].refreshAuction()
 sockets[7].online=true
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
 assert.match(await admin().respondRtm("exercise"),/Only the acting/)
 assert.match(await users[1].respondRtm("decline"),/Only the acting/)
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
 // Shorten just the fixture deadline and drop one subscribed owner's sale update.
 admin().openRun([one.id])
 await sync(u=>u.currentPlayer?.id===one.id,"open timeout lot")
 assert.ok((await users[1].placeBid()).success)
 await sync(u=>u.highestBid,"timeout lot bid")
 const before=admin().franchises[1].remainingPurse
 admin().finalizePlayer(true)
 await sync(u=>u.rtmState?.stage==="prompt_rtm","RTM timeout")
 await db.query("update psl_auction_rooms set state=jsonb_set(state,'{rtmState,expiresAt}',to_jsonb($1::bigint))",[Date.now()+550])
 await relay()
 sockets[0].online=false
 await sync(u=>!u.rtmState && u.currentPlayer?.status==="sold" &&
    u.announcementOverlay?.type==="sold" && u.announcementOverlay.franchise.id===clubs[1].id,"timeout sale")
 sockets[0].online=true
 assert.equal(admin().franchises[1].remainingPurse,before-one.basePrice)
 assert.ok(admin().undoLastAuctionResult().success)
 await sync(u=>!u.currentPlayer && u.franchises[1].remainingPurse===before,"timeout undo")
 console.log("PASS RTM expiry sells once to the leader and a missed update recovers the sold card")
 admin().updateSettings({defaultTimerSeconds:5,autoCloseBidding:true})
 const audio=require("../src/lib/audio").soundEngine
 const closing=[]
 const speak=audio.speakAnnouncement
 audio.speakAnnouncement=function(text,replace){
   if(/^Going (once|twice)/.test(text))closing.push(text)
   return speak.call(this,text,replace)
 }
 await sync(u=>u.settings.defaultTimerSeconds===5,"timer settings")
 admin().openRun([two.id,three.id])
 await sync(u=>u.currentPlayer?.id===two.id,"manual open")
 await until(()=>users.every(u=>u.currentPlayer?.status==="unsold"),"auto unsold",7500)
 await sync(u=>u.currentPlayer?.id===three.id,"next")
 assert.deepEqual(closing,[],"No calls without a bid")
 assert.ok((await users[3].placeBid()).success)
 await sync(u=>u.highestBid,"final bid")
 await until(()=>users.every(u=>u.currentPlayer?.status==="sold"),"auto sold",7500)
 audio.speakAnnouncement=speak
 assert.deepEqual(closing,["Going once.","Going twice."])
 console.log("PASS closing calls only on the active bid before automatic sale")
 admin().pauseAuction()
 await sync(u=>u.auctionStatus==="Paused","pause during sale")
 admin().resumeAuction()
 await sync(u=>u.auctionStatus==="Live" && !u.isTimerRunning,"no restart after sale")
 await sync(u=>!u.currentPlayer,"no automatic opening")
 admin().updateSettings({autoOpenNext:false,playTeamAnthem:true})
 await sync(u=>u.settings.autoOpenNext===false,"manual advance")
 const held=state.players[4].id
 admin().openRun([one.id,held,held])
 await sync(u=>u.currentPlayer?.id===one.id,"explicitly reopen")
 assert.ok((await users[0].placeBid()).success)
 await sync(u=>u.highestBid,"last bid")
 const sales=[]
 audio.announceSale=(...args)=>sales.push(args)
 admin().finalizePlayer(true)
 await sync(u=>u.announcementOverlay?.anthemClip?.startsWith("iu-"),"shared anthem")
 const result=admin().announcementOverlay
 assert.equal(result.expiresAt-result.startedAt,6000)
 assert.ok(users.every(u=>u.announcementOverlay.anthemClip===result.anthemClip))
 assert.equal(sales.length,0)
 await until(()=>users.every(u=>!u.currentPlayer),"end of queue",8500)
 assert.ok(users.every(u=>u.settings.customQueue[0]===held && !u.isTimerRunning))
 console.log("PASS manual sale, music instead of speech, shared 6s celebration, auto-open off preserves queue")
 admin().finishAuction()
 await sync(u=>u.auctionStatus==="Completed","finish")
 console.log("PASS unsold, next player, sold, manual reopen, completion and spectator synchronization")
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.message,e.stack?.split("\n")[1]);console.log(users.map(u=>[u.role,u.auctionStatus,u.currentPlayer?.status,u.rtmState?.stage,u.roomIssue,u.authIssue]));process.exit(1)})
