// Exercise the mounted owner page using an isolated room and hash navigation.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const Module = require("node:module");
const React = require("react");
const ts = require("typescript");
const renderer = require("react-test-renderer");
const original = Module._resolveFilename;
Module._resolveFilename = function(id,...args){
  return original.call(this,id.startsWith("@/")?path.resolve("src",id.slice(2)):id,...args);
};
require.extensions[".tsx"]=require.extensions[".ts"]=(mod,file)=>mod._compile(
  ts.transpileModule(fs.readFileSync(file,"utf8"),{fileName:file,compilerOptions:{
    jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true
  }}).outputText,file);
// On Windows Room.tsx and room.css have the same stem.
require.extensions[".css"]=()=>{};
const stub=(name,exports)=>{require.cache[require.resolve(name)]={exports}};
stub("@/components/AccountBar",{AccountBar:({children})=>children});
stub("@/components/SurfaceMotion",{SurfaceMotion:()=>null});
stub("@/components/HammerdownFrame",{usePreference:()=>[false,()=>{}],useMotionPreference:()=>({moving:false})});
stub("@/components/AudioToggle",{AudioToggle:()=>null});
stub("@/lib/supabase",{getSupabase:()=>null,DEFAULT_ROOM_ID:"psl12-main",multiRoomEnabled:false,scoped:false});
const {newDraft}=require("@/app/admin/model");
const room=newDraft({},"Test auction","");
const [mine,other]=room.franchises;
room.players=require("@/data/initialPlayers").INITIAL_PLAYERS.slice(0,5).map((p,i)=>({
  ...p,status:i<2?"sold":"upcoming",soldToFranchiseId:i<2?mine.id:undefined
}));
mine.xiSlots=[room.players[0].id,room.players[1].id];
const held=require("@/data/expandedPlayers").addedPlayers.find(p=>!p.photoUrl);
room.players.push(held);
const refreshed=[];
let lineup;
const app={...room,role:"team_owner",activeFranchise:mine,authReady:true,auctionStatus:"Live",
  currentBids:[],eventLogs:[],messages:[],currentPlayer:null,timer:30,
  watchlists:[{playerId:room.players[2].id,franchiseId:mine.id,priority:"High",maxIntendedBid:5000000},
    {playerId:held.id,franchiseId:mine.id,priority:"High"}],
  refreshAuction:async lists=>{refreshed.push(lists)},
  ownerAction:async command=>{lineup=command;return ""},
  tradeOffers:[
    {id:"a",fromFranchiseId:mine.id,toFranchiseId:other.id,status:"pending",offeredCash:500000},
    {id:"b",fromFranchiseId:other.id,toFranchiseId:mine.id,status:"pending",offeredCash:900000}
  ]
};
stub("@/context/AuctionContext",{useAuction:()=>app});
const Auction=require("@/app/auction/page").default;
const handlers={};
global.location={hash:"#room"};
global.window={location,scrollTo(){},addEventListener(k,fn){handlers[k]=fn},removeEventListener(){}};
let tree;
const buttons=()=>tree.root.findAllByType("button");
const click=async text=>{
  const button=buttons().find(b=>b.children.some(c=>typeof c==="string" && c.trim()===text)||b.props["aria-label"]===text);
  assert.ok(button&&!button.props.disabled,"Missing or disabled: "+text);
  await renderer.act(async()=>{await button.props.onClick()});
};
const visit=async tab=>renderer.act(async()=>{location.hash="#"+tab;handlers.hashchange()});
async function main(){
  await renderer.act(async()=>{tree=renderer.create(React.createElement(Auction))});
  const links = href => tree.root.findAllByType("a").filter(a=>a.props.href===href);
  for(const status of ["Paused","Live"]){
    app.auctionStatus=status;
    assert.equal(links("#dashboard").length,1);
    await visit("dashboard");
    assert.ok(tree.root.findByProps({"aria-label":"Owner dashboard"}));
    assert.ok(links("#room").some(a=>a.props.className.includes("hd-membership")));
    assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Create auction|Auction settings|Super admin/);
    await click("My teams");
    assert.equal(links("#squad").length,1);
    await click("Refresh Owner dashboard");
    await visit("squad");
    assert.equal(links("#dashboard").length,1);
    await visit("room");
  }
  console.log("PASS live and paused owner dashboard, teams, refresh and return to room");
  const db=require("@/lib/supabase");
  const old={...db};
  const second="12345678-1234-1234-1234-123456789abc";
  const filters=[];
  Object.assign(db,{multiRoomEnabled:true,DEFAULT_ROOM_ID:"psl12-main",getSupabase:()=>({
    auth:{getSession:async()=>({data:{session:{user:{id:"owner"}}}})},
    from(table){
      return {
        select(){return this;},
        eq(key,value){filters.push([key,value]);return this;},
        order:async()=>({data:[
          {room_id:second,franchise_id:other.id},
          {room_id:"archived",franchise_id:other.id}
        ]}),
        in:async()=>({data:[
          {room_id:second,name:"Second auction",status:"Live"},
          {room_id:"archived",name:"Old auction",deleted:"true"},
          {room_id:"unrelated",name:"Private auction"}
        ]})
      };
    }
  })});
  await visit("dashboard");
  assert.deepEqual(filters,[["user_id","owner"],["role","team_owner"]]);
  assert.equal(links("/auction?auction="+second+"#room").length,1);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Old auction|Private auction/);
  await click("My teams");
  assert.equal(links("/auction?auction="+second+"#squad").length,1);
  Object.assign(db,old);
  await visit("room");
  console.log("PASS owner memberships, room and squad links, deleted and unrelated auctions excluded");
  for(const [tab,title] of Object.entries({room:"Auction room",squad:"My squad",players:"All players",
      rules:"Rules",signings:"Pre-auction signings",trades:"Trades",teams:"My teams",results:"Standings so far",xi:"Playing XI"})){
    await visit(tab);
    assert.equal(links("#dashboard").length,1,tab);
    const nav=tree.root.findByProps({"aria-label":"Auction room tabs"});
    if(tab==="room")assert.doesNotMatch(JSON.stringify(tree.toJSON()),/undefined s|NaN s/);
    const navButtons=nav.findAllByType("button");
    assert.equal(navButtons[0].props.className,"hd-room-tab",tab);
    assert.equal(navButtons.length,9,tab);
    assert.equal(navButtons[0].props["aria-pressed"],tab==="room");
    assert.equal(nav.findAllByProps({className:"ad-btn hd-tab-refresh"}).length,0);
    assert.equal(buttons().filter(b=>b.children.includes("Request pause")).length,Number(tab==="room"),tab);
    const before=refreshed.length;
    await click("Refresh "+title);
    assert.equal(refreshed.length,before+1,tab);
    if(tab==="players"){
      await click("Wishlist");
      await click("Refresh Wishlist");
      assert.ok(refreshed.at(-1));
      assert.match(tree.root.findByProps({className:"hd-saved-price"}).children.join(""),/High priority/);
      assert.ok(!buttons().some(b=>b.children.includes("Hidden players")));
      const panel=()=>JSON.stringify(tree.root.findByProps({role:"tabpanel"}).findAllByType("strong").map(n=>n.children[0]));
      assert.ok(!panel().includes(held.name));
      await click("All players");
      assert.ok(!panel().includes(held.name));
    }
    if(tab==="trades"){
      await click("Incoming");
      assert.equal(tree.root.findAllByProps({className:"ad-sign ad-inset hd-trade"}).length,1);
      await click("Outgoing");
      assert.equal(tree.root.findAllByProps({className:"ad-sign ad-inset hd-trade"}).length,1);
    }
  }
  console.log("PASS all nine tab refresh actions, room-only pause, Wishlist and trade inbox");
  await click("Ground view");
  assert.equal(tree.root.findAllByProps({className:"hd-field-marker"}).length,11);
  const slot=i=>buttons().find(b=>b.props["aria-label"]?.startsWith("Position "+i+" ·"));
  await click(slot(1).props["aria-label"]);
  await click("Captain");
  await click(slot(11).props["aria-label"]);
  const before=refreshed.length;
  await click("Refresh Playing XI");
  assert.equal(refreshed.length,before);
  assert.match(JSON.stringify(tree.toJSON()),/Save your XI before refreshing/);
  await click("Save XI");
  assert.equal(lineup.slots[10],room.players[0].id);
  assert.equal(lineup.captain,room.players[0].id);
  assert.equal(lineup.slots[0],"");
  await click(slot(2).props["aria-label"]);
  await click("Vice-captain");
  await click("Remove");
  await click(slot(11).props["aria-label"]);
  await click("Replace #11");
  await click("Save XI");
  assert.equal(lineup.slots[10],room.players[1].id);
  assert.equal(lineup.slots[1],"");
  assert.equal(lineup.captain,undefined);
  assert.equal(lineup.vice,undefined);
  const roomButton=tree.root.findByProps({className:"hd-room-tab"});
  await renderer.act(async()=>{roomButton.props.onClick()});
  assert.equal(location.hash,"room");
  console.log("PASS ground move, replace, remove, captaincy, unsaved protection, save and return to room");
  const {DeskContext}=require("@/app/admin/model");
  const {Pool}=require("@/app/admin/Players");
  const {Platform}=require("@/app/admin/Platform");
  const {baseline,catalogueGroups}=require("@/lib/platform");
  const {hidden,visible}=catalogueGroups(baseline);
  const mount=async(component,props={})=>{
    await renderer.act(async()=>tree.update(React.createElement(DeskContext.Provider,
      {value:{room,locked:false,defaults:baseline}},React.createElement(component,props))));
  };
  await mount(Pool);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Hidden players|Awaiting photo/);
  assert.ok(!tree.root.findAllByType("strong").some(n=>n.children.includes(held.name)));
  await mount(Platform,{data:{config:baseline,elevated:true,storage:"local"},update(){}});
  await click("Player catalogue");
  const cards=()=>tree.root.findAllByType("article");
  assert.ok(cards().every(c=>!c.props["data-hidden"]));
  await click("Hidden players");
  assert.ok(cards().length>0 && cards().every(c=>c.props["data-hidden"]));
  await click("Available");
  await click("Hide");
  await click("Hidden players");
  const search=tree.root.findByProps({"aria-label":"Find a player"});
  await renderer.act(async()=>search.props.onChange({target:{value:visible[0].name}}));
  await click("Restore");
  assert.equal(buttons().filter(b=>b.children.includes("Restore")).length,0);
  console.log("PASS only Super Admin has hidden player access, search, hide and restore",hidden.length);
  const {PlayerList}=require("@/app/auction/Room");
  const group=["A","B","C","D"].map((id,i)=>({...room.players[0],id,name:"Test "+id,status:"upcoming",soldToFranchiseId:undefined,
    primaryRole:i===2?"Bowler":"Batter",basePrice:i===3?6000000:11000000}));
  let picked;
  Object.assign(app,{role:"admin",players:group,activeFranchise:undefined,openRun:ids=>picked=ids});
  await mount(PlayerList,{mode:"Browse"});
  const choose=async(name,value)=>renderer.act(async()=>tree.root.findByProps({"aria-label":name}).props.onChange({target:{value}}));
  await choose("Role","Batter");
  await choose("Price","PKR 1.1 Cr");
  await click("Open");
  assert.deepEqual(picked,["A","B"]);
  await click("Start group");
  assert.deepEqual(picked.slice().sort(),["A","B"]);
  const {RoomSettings}=require("@/app/auction/RoomPanels");
  const {Room}=require("@/app/auction/Room");
  let saved;
  app.updateSettings=patch=>{saved=patch;};
  app.settings={...app.settings,allowTradesAfterAuction:false,autoOpenNext:true,openingQueue:["B"]};
  await mount(RoomSettings,{close(){}});
  const post=()=>tree.root.findByProps({"aria-label":"Post-auction trades"});
  assert.deepEqual(post().children,["No"]);
  await click("Post-auction trades");
  assert.deepEqual(post().children,["Yes"]);
  await click("Save");
  assert.equal(saved.allowTradesAfterAuction,true);
  assert.ok(!("allowTradesBeforeAuction" in saved));
  app.currentPlayer=group[0];
  await mount(Room);
  const stopButtons=()=>buttons().filter(b=>b.children.includes("Stop auto"));
  assert.equal(stopButtons().length,1);
  app.settings={...app.settings,autoOpenNext:false};
  await mount(Room);
  assert.equal(stopButtons().length,0);
  app.currentPlayer=null;
  console.log("PASS live admin Stop auto visibility and post-auction Yes/No save");
  await mount(PlayerList,{mode:"Browse"});
  await click("Open");
  assert.deepEqual(picked,["A"]);
  app.role="spectator";
  await mount(PlayerList,{mode:"Browse"});
  assert.ok(!buttons().some(b=>b.children.includes("Open")));
  console.log("PASS filtered player opening by role and price, manual mode and spectator permissions");
  const {downloadResults}=require("@/app/auction/resultsReport");
  const dir=fs.mkdtempSync(path.join(require("os").tmpdir(),"hammer-report-"));
  const originalDir=process.cwd();
  const results=[{team:mine,squad:room.players.slice(0,2).map(p=>({...p,soldPrice:7350000})),spent:14700000}];
  try{
    process.chdir(dir);
    await downloadResults("PDF",room.settings,results);
    await downloadResults("Excel",room.settings,results);
    const output=fs.readdirSync(dir);
    const pdf=fs.readFileSync(output.find(f=>f.endsWith(".pdf")));
    assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
    const workbook=require("xlsx").readFile(output.find(f=>f.endsWith(".xlsx")));
    assert.equal(workbook.Sheets.Standings.E2.v,14700000);
    assert.equal(workbook.Sheets.Squads.F3.v,7350000);
    console.log("PASS generated PDF and Excel with franchise totals and individual prices");
  }finally{
    process.chdir(originalDir);
    for(const name of fs.readdirSync(dir))if(/^Hammerdown-.*\.(pdf|xlsx)$/.test(name))fs.unlinkSync(path.join(dir,name));
    fs.rmdirSync(dir);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>tree?.unmount());
