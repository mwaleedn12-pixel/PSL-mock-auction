// Exercise the real presence hook with deterministic Supabase sync snapshots.
const React=require("react"), renderer=require("react-test-renderer");
const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
let socket, view, removed=0;
const db={
  channel(topic){
    return socket={topic,rows:[],on(_,filter,fn){this.sync=fn;return this},
      subscribe(fn){this.status=fn;fn("SUBSCRIBED");return this},
      async track(payload){this.sent=payload;return "ok"},
      presenceState(){return {test:this.rows}}};
  },
  removeChannel(){removed++}
};
const exportsHook={};
const code=ts.transpileModule(fs.readFileSync("src/app/auction/useRoomPresence.ts","utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("require","exports",code)(name=>name==="react"?React:{getSupabase:()=>db},exportsHook);
global.window={addEventListener(){},removeEventListener(){}};
const cache=new Map();
global.localStorage={getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)};
function Probe({room,team,host}){
  view=exportsHook.useRoomPresence(room,team,host);
  return null;
}
const sync=(...rows)=>renderer.act(()=>{socket.rows=rows;socket.sync()});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
  let instance;
  await renderer.act(async()=>{instance=renderer.create(React.createElement(Probe,{room:"A",host:true}))});
  const admin=socket.sent,iu={team:"iu"},viewer={team:""};
  assert.equal(admin.host,true);
  sync(admin,viewer);
  sync(admin,viewer,iu);
  assert.equal(view.spectators,1);
  sync(admin,iu,{...iu,ready:true});
  assert.equal(view.spectators,0);
  assert.equal(view.people,2,"a second tab on one franchise is still one owner");
  assert.ok(view.ready.has("iu"));
  sync(admin,iu);
  assert.equal(view.visits.length,2);
  sync(viewer);
  sync(admin,iu);
  await renderer.act(async()=>await sleep(1560));
  assert.equal(view.visits.length,2,"transient reconnect");
  sync(viewer);
  assert.equal(view.present.size,0);
  await renderer.act(async()=>await sleep(1560));
  assert.deepEqual(view.visits.map(v=>[v.team,v.entered]),[["iu",false],["",false],["iu",true],["",true]]);
  const old=socket;
  await renderer.act(async()=>instance.update(React.createElement(Probe,{room:"B",team:"kk"})));
  old.sync();
  assert.equal(view.visits.length,0);
  assert.equal(socket.sent.team,"kk");
  await renderer.act(async()=>view.toggleReady());
  assert.equal(socket.sent.ready,true);
  assert.equal(socket.sent.host,false);
  const seats=Array.from({length:8},(_,i)=>({team:"team-"+i,ready:i%2===0}));
  const audience=Array.from({length:20},()=>({team:""}));
  sync(admin,...seats,...audience);
  assert.equal(view.people,29);
  assert.equal(view.present.size,8);
  assert.equal(view.ready.size,4);
  for(let i=0;i<20;i++){
    sync(admin,...audience);
    sync(admin,...seats,...audience);
  }
  assert.equal(view.visits.length,9);
  sync(admin,...audience);
  await renderer.act(async()=>instance.unmount());
  assert.equal(removed,2);
  await renderer.act(async()=>{instance=renderer.create(React.createElement(Probe,{room:"A",host:true}))});
  assert.equal(view.present.size,0);
  assert.equal(view.visits.length,4);
  await renderer.act(async()=>instance.unmount());
  console.log("PASS room history restored without restoring stale attendance lights");
  console.log("PASS simulated 1 host, 8 owners, 20 spectators and 20 transient reconnects");
  console.log("PASS owner and auctioneer arrivals/departures, deduplication, ready changes, spectator exclusion, reconnect, cleanup and room isolation");
})().catch(err=>{console.error(err);process.exitCode=1});
