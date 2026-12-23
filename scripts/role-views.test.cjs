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
assert.doesNotMatch(signing(), /Add signing/);
assert.match(render(Trades), /Lock trades/);
assert.doesNotMatch(render(Trades), /Record a trade/);
assert.match(render(Pool), /Delete player catalogue/);
assert.match(
  render(PoolDialog, { popup: { kind: "clearPool" } }),
  /Delete catalogue/,
);
assert.equal(render(RosterDialog, { popup: { kind: "trade" } }), "");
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
assert.match(html,/Export to Excel \(309\)/);
assert.equal((html.match(/<article/g)||[]).length,36);
assert.match(html,/273 remaining/);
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
assert.ok(screen.indexOf("bid-panel") < screen.indexOf("Test tabs"));
assert.match(screen,/Change theme/);
app.role="team_owner";
app.activeFranchise=room.franchises[0];
app.isTimerRunning=true;
app.bidPending=true;
assert.match(render(Room),/Confirming/);
app.bidPending=false;
app.franchiseStatuses={[app.activeFranchise.id]:"skipped"};
assert.match(render(Room),/Skipped/);
assert.match(render(Room),/Bid PKR/);
app.activeFranchise=undefined;
app.role="spectator";
assert.doesNotMatch(render(Room),/Change the queue|Finish auction|Build queue/);
app.players=[{...first,status:"sold",soldPrice:5e6,soldToFranchiseId:room.franchises[6].id}];
const table = render(Standings);
assert.ok(table.indexOf("Hyderabad Kingsmen") < table.indexOf("Islamabad United"));
console.log("PASS opening order, stale queue entries, bidding, spectator controls and squad rankings");
