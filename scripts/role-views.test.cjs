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
const { Rosters, Trades, RosterDialog } = require("../src/app/admin/Rosters");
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
assert.equal((html.match(/<article/g)||[]).length,309);
const prev=render(PoolDialog,{popup:{kind:"history",team:room.franchises[0]}});
assert.match(prev,/Last price/);
assert.equal((prev.match(/<article/g)||[]).length,24);
console.log("PASS historical squad counts, linking, removal, full grid and per-team price cards");
