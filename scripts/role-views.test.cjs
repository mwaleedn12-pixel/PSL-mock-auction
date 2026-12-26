// Render the real dashboard components against isolated role and auction fixtures.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const ts = require("typescript"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server");
const Module = require("module"),
  resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...args) {
  return resolve.call(
    this,
    id.startsWith("@/") ? path.resolve("src", id.slice(2)) : id,
    ...args,
  );
};
require.extensions[".tsx"] = require.extensions[".ts"] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      fileName: file,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
let app;
const ctx = require.resolve("../src/context/AuctionContext");
require.cache[ctx] = { exports: { useAuction: () => app } };
const { DeskContext, newDraft } = require("../src/app/admin/model");
const { Rosters, Trades, RosterDialog, signingPool } = require("../src/app/admin/Rosters");
const { Pool, PoolDialog } = require("../src/app/admin/Players");
const { Rules } = require("../src/app/admin/Rules");
const { INITIAL_PLAYERS } = require("../src/data/initialPlayers");
const room = newDraft({}, "Test", "");
room.players = INITIAL_PLAYERS.slice(0, 4).map((p) => ({
  ...p,
  status: "upcoming",
}));
let saved;
const desk = { room, locked: false, save: (v) => (saved = v), invites: {} };
const render = (Component, props = {}) =>
  renderToStaticMarkup(
    React.createElement(
      DeskContext.Provider,
      { value: desk },
      React.createElement(Component, props),
    ),
  );
const signing = () => render(Rosters, { tab: "Pre-auction signings" });
app = { role: "admin", auctionStatus: "Ready" };
assert.match(signing(), /Lock signings/);
assert.equal(signing().match(/Add signing/g).length,room.franchises.length);
assert.match(render(Trades), /Lock trades/);
assert.match(render(Trades), /Record a trade/);
{
  const { draftRosterChange } = require("../src/app/admin/draftRoster");
  const { rebalance } = require("../src/app/admin/model");
  const [a,b] = room.franchises;
  const player = {...room.players[0],previousFranchiseId:a.id};
  const draft = {...room,players:[player],settings:{...room.settings,allowTradesBeforeAuction:true}};
  const update = (before, command) => rebalance(before, {...before,...draftRosterChange(before,command)});
  const sign = {op:"sign",kind:"retained",player:player.id,actingTeam:a.id,price:1000000};
  assert.throws(()=>update(draft,{...sign,actingTeam:b.id}),/previous squad/);
  const signed = update(draft,sign);
  assert.equal(signed.franchises[0].remainingPurse,a.remainingPurse-sign.price);
  assert.equal(update(signed,{...sign,op:"remove"}).franchises[0].remainingPurse,a.remainingPurse);
  const transfer = {op:"offer",actingTeam:a.id,team:b.id,giveIds:[player.id],takeIds:[],requestedCash:250000};
  const traded = update(signed,transfer);
  assert.equal(traded.players[0].soldToFranchiseId,b.id);
  assert.equal(traded.franchises[0].remainingPurse,a.remainingPurse+transfer.requestedCash);
  assert.equal(traded.franchises[1].remainingPurse,b.remainingPurse-sign.price-transfer.requestedCash);
  assert.deepEqual(rebalance(traded,traded).franchises,traded.franchises);
  assert.throws(()=>update({...signed,settings:{...signed.settings,allowTradesBeforeAuction:false}},transfer),/trade partner/);
}
assert.match(render(Pool), /Delete player catalogue/);
assert.match(
  render(PoolDialog, { popup: { kind: "clearPool" } }),
  /Delete catalogue/,
);
assert.match(render(RosterDialog, { popup: { kind: "trade" } }), /Record trade/);
app = {
  role: "team_owner",
  activeFranchise: room.franchises[0],
  authenticatedFranchiseId: room.franchises[0].id,
};
assert.equal(signing().match(/Add signing/g).length, 1);
assert.doesNotMatch(render(Rules), />Edit<|Add base price/);
assert.match(render(Trades), /Record a trade/);
assert.match(
  render(RosterDialog, { popup: { kind: "trade" } }),
  /Player for cash/,
);
room.settings.signingsLocked = true;
room.settings.allowTradesBeforeAuction = false;
assert.doesNotMatch(signing(), /Add signing/);
assert.doesNotMatch(render(Trades), /Record a trade/);
app = { role: "spectator" };
assert.doesNotMatch(
  render(Trades) + signing(),
  /Add signing|Lock trades|Record a trade|Lock signings/,
);
console.log(
  "PASS role-specific controls, locks, rules, catalogue and trade dialog",
);


const {applyHistory,linkHistory} = require("../src/app/admin/History");
const {FULL_CATALOGUE} = require("../src/data/initialPlayers");
const {PSL_11_SQUADS} = require("../src/data/psl11Squads");
const order=["iu","kk","lq","ms","pz","qg","hhk","raw"];
assert.deepEqual(order.map(k=>PSL_11_SQUADS[k].length),[24,22,25,21,24,25,22,25]);
const starter=applyHistory(INITIAL_PLAYERS,room.settings);
assert.equal(starter.filter(p=>p.previousFranchiseId).length,182);
assert.equal(starter.find(p=>p.name==="Faheem Ashraf").lastPSLPrice,85000000);
assert.equal(starter.find(p=>p.name==="Aamer Jamal").basePrice,11000000);
assert.equal(applyHistory(starter,{lastSeason:[]}).filter(p=>p.previousFranchiseId).length,0);
assert.equal(FULL_CATALOGUE.length,322);
const nameLink={team:"kk",name:"Test alternate spelling",price:34567890,playerId:starter[0].id};
assert.equal(applyHistory(starter,{lastSeason:[nameLink]})[0].lastPSLPrice,nameLink.price);
assert.equal(linkHistory(starter,[{...nameLink,playerId:undefined}]).size,0);
app={role:"admin",auctionStatus:"Ready"};
room.players=starter;
const html=render(Pool);
assert.match(html,/188 players · 8 teams/);
assert.match(html,/6 unmatched/);
assert.match(html,/Link player names/);
const publicCount=starter.filter(p=>!!p.photoUrl).length;
assert.ok(publicCount<starter.length);
assert.ok(html.includes("Export to Excel ("+publicCount+")"));
assert.doesNotMatch(html,/Hidden players/);
assert.equal((html.match(/<article/g)||[]).length,36);
assert.ok(html.includes((publicCount-36)+" remaining"));
const prev=render(PoolDialog,{popup:{kind:"history",team:room.franchises[0]}});
assert.match(prev,/Last price/);
assert.equal((prev.match(/<article/g)||[]).length,24);
console.log("PASS historical squad counts, linking, removal, full grid and per-team price cards");

const { playerColors } = require("../src/components/PlayerIdentity");
const { stadiumSurface } = require("../src/lib/stadiumSurface");
const { palette } = require("../src/data/initialFranchises");
assert.equal((html.match(/class="country-flag"/g) || []).length, 36);
assert.equal(new Set([...html.matchAll(/data-flag="([^"]+)"/g)].map(m => m[1])).size > 1, true);
const domestic = starter.find(p => !p.isOverseas && !p.isUncapped);
const emerging = starter.find(p => !p.isOverseas && p.isUncapped);
assert.notEqual(playerColors(domestic)["--tone"], playerColors(emerging)["--tone"]);
assert.equal(playerColors(domestic)["--second"], "#ffffff");
assert.equal(playerColors(emerging)["--second"], "#ffffff");
const league = stadiumSurface().backgroundImage;
assert.equal(room.franchises.length, 8);
for (const team of room.franchises) {
  const sold = playerColors({ ...emerging, soldToFranchiseId: team.id });
  assert.deepEqual([sold["--tone"], sold["--second"]], palette[team.id]);
  const owner = stadiumSurface(team).backgroundImage;
  assert.notEqual(owner, league);
  for (const color of palette[team.id]) {
    assert.ok(owner.includes(color));
    assert.ok(league.includes(color));
  }
}
console.log("PASS flags, uncapped palette, sold players, owner and league backgrounds");

room.settings.signingsLocked = false;
assert.equal((render(Rules).match(/ad-rule hd-sweep/g) || []).length, 4);
for (const team of room.franchises) {
  app = { role: "team_owner", activeFranchise: team };
  const markup = render(RosterDialog, { popup: { kind: "sign", team } });
  const own = signingPool(starter, team.id, true);
  assert.ok(own.length > 0);
  assert.match(markup,/Choose a signing type/);
  const {signingPrice,tradePool} = require("../src/app/admin/DealPlayers");
  const pool = tradePool(starter,team,room.settings,new Set());
  assert.equal(pool.length,PSL_11_SQUADS[team.id].length);
  assert.deepEqual(pool.filter(c=>!c.reason).map(c=>c.p.id),own.map(p=>p.id));
  for(const p of own){
    assert.equal(signingPrice(p,0),p.lastPSLPrice);
    assert.equal(signingPrice(p,1),p.basePrice);
  }
  const other = starter.find(p => p.previousFranchiseId && p.previousFranchiseId !== team.id);
  const edit = render(RosterDialog, { popup: {kind:"sign", team,
    player: { ...other, status:"direct_signing", soldToFranchiseId:team.id } } });
  assert.match(edit, /hd-choice" aria-pressed="false" disabled=""/);
  assert.ok(own.every(p => p.previousFranchiseId === team.id));
  assert.equal(signingPool(starter, team.id, false).length, starter.length);
  const removed = applyHistory(starter, {lastSeason: []});
  assert.deepEqual(signingPool(removed, team.id, true), []);
  assert.deepEqual(signingPool([{...own[0], status:"sold"}], team.id, true), []);
}
console.log("PASS previous-season dropdown for all franchises, direct signings and removed history");

const referenceSquads = [704543696,1557293087,927186433,1893896072,1187261612,241152713,3863242402,3145767379];
// Compare every name and exact PKR amount with the supplied roster view, by team.
const squadChecks = order.map(id=>PSL_11_SQUADS[id].map(p=>p.name+"="+p.pricePKR)
  .sort().join("|").split("").reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0));
assert.deepEqual(squadChecks, referenceSquads);
console.log("PASS 188 historical names and prices from the reference auction");
const {leagueMoney}=require("../src/app/admin/model");
const ipl=newDraft(room.settings,"IPL","2027-01-01T00:00:00Z",true);
assert.equal(ipl.franchises.length,10);
assert.equal(ipl.settings.lastSeason.length,77);
assert.equal(ipl.players.length,369);
assert.ok(ipl.players.every(p=>p.primaryRole && p.nationality && p.isOverseas===(p.nationality!=="India") && ipl.settings.basePrices.some(t=>t.price===p.basePrice)));
assert.ok(ipl.franchises.every(t=>t.remainingPurse===125e7 && fs.existsSync("public"+t.logo)));
assert.equal(leagueMoney(ipl.settings)(125e7),"INR 125 Cr");
assert.equal(applyHistory(ipl.players,ipl.settings).filter(p=>p.previousFranchiseId).length,77);
desk.room=ipl;
app={role:"admin",auctionStatus:"Ready"};
const iplView=render(Pool);
assert.match(iplView,/INR 2 Cr/);
assert.match(iplView,/77 players · 10 teams/);
assert.doesNotMatch(iplView,/PKR|Pakistani/);
console.log("PASS IPL catalogue, purchase history, crests and currency");

const { Room, PlayerList, lineup } = require("../src/app/auction/Room");
const { Standings } = require("../src/app/auction/Standings");
desk.room=room;
const [first, second]=starter;
room.settings.customQueue=[second.id,first.id];
app={...room,role:"admin",auctionStatus:"Live",eventLogs:[],currentBids:[],watchlists:[],timer:30};
assert.deepEqual(lineup(starter,[second.id,"stale-id",second.id,first.id]),[second,first]);
assert.match(render(Room),/Open .*?player/);
assert.match(render(Room),new RegExp("Open "+second.name));
assert.match(render(PlayerList,{mode:"Manage player openings"}),/Custom queue/);
assert.match(render(PlayerList,{mode:"Change the queue"}),/Move up/);
app.currentPlayer=first;
app.settings.openedAt=Date.now();
assert.match(render(Room),/Opened 0s ago/);
const screen=render(Room,{navigation:React.createElement("nav",null,"Test tabs")});
assert.ok(screen.indexOf("hd-scorebar")>=0 && screen.indexOf("hd-scorebar") < screen.indexOf("bid-panel"));
assert.ok(screen.indexOf("hd-scorebar") < screen.indexOf("Test tabs") && screen.indexOf("Test tabs") < screen.indexOf("bid-panel"));
assert.match(screen,/Change theme/);
app.role="team_owner";
app.activeFranchise=room.franchises[0];
app.isTimerRunning=true;
app.bidPending=true;
assert.match(render(Room),/Request pause/);
const {pauseInbox,pauseText,declineText}=require("../src/components/PauseRequests");
const request={id:"request",timestamp:100,channel:"owners",franchiseId:app.activeFranchise.id,senderRole:"team_owner",text:pauseText("A")};
const fake={...request,text:declineText("A",request.id)};
assert.equal(pauseInbox([request],"B",0,101).requests.size,0);
assert.equal(pauseInbox([request],"A",0,120100).requests.size,0);
assert.equal(pauseInbox([request],"A",101,102).requests.size,0);
assert.equal(pauseInbox([request,fake],"A",0,101).declined.size,0);
assert.equal(pauseInbox([request,{...fake,senderRole:"admin"}],"A",0,101).declined.size,1);
app.watchlists=[{franchiseId:app.activeFranchise.id,playerId:app.currentPlayer.id}];
assert.match(render(Room),/Wishlist · .* is open for bids/);
app.currentBids=[{franchiseId:app.activeFranchise.id},{franchiseId:"other",franchiseName:"Rivals",amount:7000000}];
assert.match(render(Room),/Outbid on/);
app.currentBids=[];app.watchlists=[];
app.timer=5;
assert.match(render(Room),/data-urgent="true"/);
app.timer=30;
console.log("PASS pause request scope, expiry, authority, wishlist, outbid and urgent countdown");
assert.match(render(Room),/Confirming/);
app.bidPending=false;
app.franchiseStatuses={[app.activeFranchise.id]:"skipped"};
assert.match(render(Room),/Skipped/);
assert.match(render(Room),/Bid PKR/);
app.franchiseStatuses={};
const originalTeam = app.activeFranchise;
app.activeFranchise = {...originalTeam, remainingPurse: 0};
const blocked = render(Room);
assert.match(blocked, /Insufficient purse/);
assert.match(blocked, /disabled=""[^>]*>Bid PKR/);
assert.doesNotMatch(blocked, /Balance after bid|disabled=""[^>]*>Skip/);
app.activeFranchise = originalTeam;
app.auctionStatus="Completed";
assert.doesNotMatch(render(Room),/LIVE LOT|Bid PKR/);
app.auctionStatus="Live";
console.log("PASS closed auction and insufficient purse controls");
app.activeFranchise=undefined;
app.role="spectator";
assert.match(render(Room),/Follow a team/);
assert.doesNotMatch(render(Room),/Change the queue|Finish auction|Build queue|Request pause/);
app.players=[{...first,status:"sold",soldPrice:5e6,soldToFranchiseId:room.franchises[6].id}];
const table = render(Standings);
assert.doesNotMatch(table,/Download PDF/);
app.auctionStatus="Completed";
assert.match(render(Standings),/Download PDF/);
assert.match(render(Standings),/Download Excel/);
app.auctionStatus="Live";
assert.ok(table.indexOf("Hyderabad Kingsmen") < table.indexOf("Islamabad United"));
console.log("PASS opening order, stale queue entries, bidding, spectator controls and squad rankings");

const { RtmModal } = require("../src/components/RtmModal");
const { AuctionAnnouncementOverlay } = require("../src/components/AuctionAnnouncementOverlay");
assert.equal(room.franchises.length, 8);
for (const [i, previous] of room.franchises.entries()) {
  const leader = room.franchises[(i+1) % room.franchises.length];
  app = { ...app, role: "team_owner", activeFranchise: previous,
    authenticatedFranchiseId: previous.id, players: [first],
    rtmState: { active: true, stage: "prompt_rtm", playerId: first.id,
      originalFranchiseId: previous.id, originalFranchiseName: previous.name,
      highestBidderFranchiseId: leader.id, highestBidderFranchiseName: leader.name,
      initialBidAmount: 6000000, expiresAt: Date.now()+30000 } };
  const card = render(RtmModal);
  assert.ok(card.includes("--club:"+previous.primaryColor));
  assert.ok(card.includes("--trim:"+previous.secondaryColor));
  assert.ok(card.includes(previous.logo));
  assert.match(card,/Use RTM/);
  app.role="admin";
  assert.equal(render(RtmModal),"");
  assert.doesNotMatch(render(Room),/rtm-sheet|Cancel RTM|Use RTM/);
  app.role="team_owner";
  app.activeFranchise = leader;
  assert.equal(render(RtmModal),"");
  app.rtmState.stage = "awaiting_raise";
  assert.match(render(RtmModal), /Raise bid/);
  app.rtmState.expiresAt=Date.now()-1;
  assert.equal(render(RtmModal),"");
  app.rtmState.expiresAt=Date.now()+30000;
  app.role = "spectator";
  assert.doesNotMatch(render(RtmModal), /Raise bid|Cancel RTM/);
  app.announcementOverlay = { id: "sale", type: "sold", franchise: previous, player: first, amount: 6000000 };
  app.authenticatedFranchiseId = undefined;
  const sale = render(AuctionAnnouncementOverlay);
  assert.match(sale,/Sold!/);
  assert.doesNotMatch(sale, /iframe|youtube|<video/);
}
console.log("PASS 8 previous-team RTM themes, owner-only decisions, audio-only sale cards");

{
  const renderer = require("react-test-renderer");
  const {PlayerGrid} = require("../src/app/admin/PlayerGrid");
  const players = [first, second, {...starter[2], status:"sold",soldPrice:73500000,soldToFranchiseId:room.franchises[0].id},
    {...starter[3],status:"unsold"}];
  // Isolate the test renderer from the server renderer's provider above.
  const model = require("../src/app/admin/model");
  const originalDesk = model.useDesk;
  model.useDesk = () => desk;
  let tree;
  renderer.act(() => {
    tree = renderer.create(React.createElement(PlayerGrid, {players, watched:new Set([second.id]), liveId:first.id}));
  });
  const cards=()=>tree.root.findAllByType("article");
  const press=label=>renderer.act(()=>{
    const button = tree.root.findAllByType("button").find(b=>b.children.some(text=>typeof text==="string" && text.includes(label)));
    assert.ok(button, label);
    button.props.onClick();
  });
  assert.equal(cards().length,4);
  for(const label of ["Available","Sold","Unsold","Live"]){
    press(label);
    assert.equal(cards().length,1);
    if(label==="Sold") assert.match(JSON.stringify(tree.toJSON()),/PKR 7.35 Cr/);
    if(label==="Available") assert.equal(cards()[0].findByType("strong").children[0], second.name);
    press("Clear all");
    assert.equal(cards().length,4);
  }
  press("Wishlist");
  assert.equal(tree.root.findByProps({role:"tab","aria-selected":true}).children.includes("Wishlist"),true);
  assert.equal(cards().length,1);
  assert.equal(cards()[0].findByType("strong").children[0],second.name);
  press("Available");
  press("Clear all");
  assert.equal(cards().length,1);
  press("All players");
  assert.equal(cards().length,4);
  renderer.act(()=>tree.unmount());
  model.useDesk = originalDesk;
  console.log("PASS live lot, sold prices, availability, wishlist and reset filters");
}

{
  const {viewerLink,matchesViewerLink,matchesViewerInvite}=require("../src/lib/viewer");
  const origin="https://hammerdown.test", link=viewerLink(room.settings,origin);
  assert.equal(matchesViewerInvite("  "+room.settings.roomCode.toLowerCase()+" ",room.settings,origin),true);
  assert.equal(matchesViewerLink(link+"#room",room.settings,origin),true);
  for(const input of ["",origin+"/auction?role=spectator",link.replace("spectator","team_owner"),
    link.replace("hammerdown.test","outside.test"),link+"1","WRONG"]){
    assert.equal(matchesViewerInvite(input,room.settings,origin),false);
  }
  assert.equal(matchesViewerInvite(link,{...room.settings,deleted:true},origin),false);
  const {baseline,ruleDefaults,platformCatalogue,validateDefaults}=require("../src/lib/platform");
  const {addedPlayers,catalogue}=require("../src/data/expandedPlayers");
  const {FULL_CATALOGUE}=require("../src/data/initialPlayers");
  assert.equal(validateDefaults(baseline),"");
  assert.equal(catalogue.length,FULL_CATALOGUE.length+addedPlayers.length);
  for(const p of FULL_CATALOGUE)assert.ok(catalogue.includes(p));
  for(const p of addedPlayers)if(p.photoUrl){
    assert.ok(p.photoUrl.startsWith("/psl-additions/"));
    assert.ok(fs.existsSync("public"+p.photoUrl));
  }
  assert.ok(validateDefaults({...baseline,players:[FULL_CATALOGUE[0]]}));
  assert.ok(validateDefaults({...baseline,seconds:0}));
  assert.ok(validateDefaults({...baseline,minimum:24,maximum:20}));
  const {catalogueGroups}=require("../src/lib/platform");
  const {visible,hidden}=catalogueGroups(baseline);
  assert.equal(visible.length+hidden.length,catalogue.length);
  assert.ok(visible.every(p=>p.photoUrl));
  assert.ok(hidden.every(p=>!p.photoUrl));
  assert.equal(platformCatalogue({...baseline,hidden:[visible[0].id]}).length,visible.length-1);
  for(const p of [hidden.find(p=>p.id.startsWith("psl12-")),hidden.find(p=>p.id.startsWith("psl-list-"))]){
    const restored={...baseline,players:[{...p,photoUrl:"data:image/webp;base64,AAAA"}]};
    assert.equal(validateDefaults(restored),"");
    assert.equal(platformCatalogue(restored).length,visible.length+1);
    assert.equal(platformCatalogue({...restored,hidden:[p.id]}).length,visible.length);
  }
  assert.equal(ruleDefaults({...baseline,seconds:20}).timerResetSeconds,20);
  const {hasCompleteSquad}=require("../src/app/admin/model");
  const trial=newDraft({},"XI visibility","");
  const {rebalance}=require("../src/app/admin/model");
  const balanced=rebalance({...trial,franchises:[]},{...trial,settings:{...trial.settings,...ruleDefaults({...baseline,rtm:4,purse:52})}});
  assert.ok(balanced.franchises.every(t=>t.rtmCardsLeft===4 && t.initialRtmCards===4 && t.remainingPurse===52e7));
  trial.players=INITIAL_PLAYERS.slice(0,trial.settings.minSquadSize).map(p=>({...p,soldToFranchiseId:trial.franchises[0].id,status:"sold"}));
  assert.ok(hasCompleteSquad(trial));
  trial.players.pop();
  assert.ok(!hasCompleteSquad(trial));
  console.log("PASS invitation checks, XI threshold, platform defaults and catalogue integrity");
}

{
  const {catalogue}=require("../src/data/expandedPlayers");
  const {applyLocalCaps}=require("../src/data/localCaps");
  const {Photo}=require("../src/app/admin/ui");
  const local=name=>catalogue.find(p=>p.name===name && p.nationality==="Pakistan");
  assert.ok(local("Abdul Qadir").isUncapped);
  assert.ok(local("Abdul Subhan").isUncapped);
  for(const name of ["Babar Azam","Rumman Raees","Abdullah Fazal","Mohammad Taha","Saad Baig","Maaz Sadaqat"])
    assert.equal(local(name).isUncapped,false,name);
  const old={...local("Abdul Subhan"),isUncapped:false};
  assert.equal(applyLocalCaps(old).isUncapped,true);
  assert.equal(applyLocalCaps({...old,capStatusEdited:true}).isUncapped,false);
  assert.equal(applyLocalCaps({...old,isOverseas:true}).isUncapped,false);
  assert.equal(applyLocalCaps({...old,name:"Custom name"}).isUncapped,false);
  assert.match(render(Photo,{p:{...old,photoUrl:""}}),/illustrated cricket kit/);
  assert.match(render(Photo,{p:old}),/<img/);
  assert.doesNotMatch(render(Photo,{p:old}),/illustrated cricket kit/);
  const imported=catalogue.filter(p=>p.id.startsWith("psl-list-") && p.photoUrl);
  assert.ok(imported.length);
  for(const player of imported){
    const saved={...player,photoUrl:""};
    assert.ok(render(Photo,{p:saved}).includes(player.photoUrl),player.name);
    assert.match(render(Photo,{p:{...saved,photoUrl:"/my-kit.webp"}}),/my-kit\.webp/);
    assert.match(render(Photo,{p:{...saved,nationality:"Other"}}),/illustrated cricket kit/);
    assert.match(render(Photo,{p:{...saved,name:"Custom name"}}),/illustrated cricket kit/);
  }
  console.log("PASS local cap status, player overrides and missing portrait fallback");
}

async function testOverview(){
  const db = require("../src/lib/supabase");
  const original = db.getSupabase;
  const renderer = require("react-test-renderer");
  const {Overview}=require("../src/app/admin/Overview");
  const requests=[];
  db.getSupabase=()=>({rpc:async(fn,args)=>{
    requests.push([fn,args.page_index]);
    return {data:{users:11,confirmed:9,owners:7,hosts:2,auctions:6,live:1,average:4.5,ratings:7,
      reviews:[{name:"Owner",rating:4,role:"Owner",body:"Review page "+args.page_index,
        submitted_at:"2026-11-01",featured:true}]}};
  }});
  let tree;
  try{
    await renderer.act(async()=>{tree=renderer.create(React.createElement(Overview))});
    assert.match(JSON.stringify(tree.toJSON()),/Review page 0/);
    const next=tree.root.findAllByType("button").find(b=>b.children.includes("Next "));
    await renderer.act(async()=>{next.props.onClick()});
    assert.match(JSON.stringify(tree.toJSON()),/Review page 1/);
    assert.deepEqual(requests,[["psl_platform_overview",0],["psl_platform_overview",1]]);
    console.log("PASS Super Admin metrics, review content and pagination");
  }finally{tree?.unmount();db.getSupabase=original}
}
async function testControls(){
  const renderer=require("react-test-renderer");
  const {TabRefresh}=require("../src/components/TabRefresh");
  const {PauseRequests}=require("../src/components/PauseRequests");
  let tree,calls=0;
  const click=async(name)=>renderer.act(async()=>{
    const button=tree.root.findAllByType("button").find(b=>b.children.includes(name)||b.findAllByType("span").some(s=>s.children.includes(name)));
    assert.ok(button&&!button.props.disabled,name);
    await button.props.onClick();
  });
  try{
    const reload=async()=>{if(++calls===1)throw Error("Connection lost")};
    await renderer.act(async()=>{tree=renderer.create(React.createElement(TabRefresh,{label:"Players",reload}))});
    await click("Refresh");
    assert.match(JSON.stringify(tree.toJSON()),/Connection lost/);
    await click("Retry");
    assert.match(JSON.stringify(tree.toJSON()),/Players refreshed/);
    await renderer.act(async()=>tree.update(React.createElement(TabRefresh,{label:"Rules",reload})));
    assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Players refreshed/);
    const team=room.franchises[0],messages=[];
    let paused=0;
    app={...room,auctionStatus:"Live",role:"team_owner",activeFranchise:team,messages,
      sendMessage:async(channel,text)=>{messages.push({channel,text,timestamp:Date.now(),id:"msg",senderRole:app.role,franchiseId:team.id});return true},
      pauseAuction:()=>paused++};
    await renderer.act(async()=>tree.update(React.createElement(PauseRequests)));
    await click("Request pause");
    assert.equal(messages.length,1);
    assert.equal(paused,0);
    app={...app,messages:[...messages],role:"admin",activeFranchise:undefined};
    await renderer.act(async()=>tree.update(React.createElement(PauseRequests)));
    await click("Pause auction");
    assert.equal(paused,1);
    await click("Decline");
    assert.equal(messages[1].text,declineText(room.settings.id,"msg"));
    console.log("PASS scoped refresh, error recovery, owner request and host controls");
  }finally{renderer.act(()=>tree?.unmount())}
}
testOverview().then(testControls).catch(e=>{console.error(e);process.exitCode=1});
