// Validate local assets and generate an optional one-time migration for an untouched starter room.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript"),
  path = require("path");
require.extensions[".ts"] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const {
  INITIAL_PLAYERS: rows,
  FULL_CATALOGUE,
} = require("../src/data/initialPlayers");
const { PSL_11_SQUADS } = require("../src/data/psl11Squads");
assert.equal(rows.length, 309);
assert.equal(FULL_CATALOGUE.length, 322);
assert.equal(Object.values(PSL_11_SQUADS).flat().length, 188);
assert.equal(rows.filter((p) => p.previousFranchiseId).length, 182);
assert.deepEqual(
  ["Batter", "Bowler", "All-Rounder", "Wicketkeeper"].map(
    (r) => rows.filter((p) => p.primaryRole === r).length,
  ),
  [87, 108, 81, 33],
);
for (const k of ["id", "name"])
  assert.equal(new Set(rows.map((p) => p[k])).size, rows.length);
assert.deepEqual(
  [6e6, 11e6, 22e6, 42e6].map(
    (t) => rows.filter((p) => p.basePrice === t).length,
  ),
  [119, 82, 51, 57],
);
assert.equal(rows.filter((p) => p.isUncapped).length, 34);
assert.equal(rows.filter((p) => p.isOverseas).length, 148);
assert.equal(rows.filter((p) => p.photoUrl).length, 305);
for (const r of FULL_CATALOGUE) {
  assert.ok(
    r.name &&
      r.nationality &&
      r.category &&
      r.status === "upcoming" &&
      r.currentPrice === r.basePrice,
  );
  if (r.photoUrl) {
    const image = fs.readFileSync(path.join("public", r.photoUrl));
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
    assert.equal(image.readUInt32LE(4) + 8, image.length);
  }
}
console.error(
  "PASS 309 of 322 players, 305 photos, four price tiers, 148 overseas, 34 uncapped.",
  Object.values(PSL_11_SQUADS).flat().length,
  "historical records,",
  rows.filter((p) => p.lastPSLPrice).length,
  "matched.",
);
if (process.argv.includes("--sql")) {
  // A row lock and checks prevent replacing custom catalogues or overwriting a live bid.
  const sql = `do $catalogue$
 declare room jsonb; pool jsonb := $players$${JSON.stringify(rows)}$players$::jsonb;
 begin
 select state into room from public.psl_auction_rooms where room_id='psl12-main' for update;
 if room is null or room#>>'{settings,id}' is distinct from 'psl-12-default'
 or room->>'auctionStatus' is distinct from 'Ready' or jsonb_array_length(room->'players') is distinct from 322
 or exists(select from jsonb_array_elements(room->'players') with ordinality a(p,i) where p->>'id' is distinct from 'psl12-'||lpad(i::text,3,'0') or p->>'status' is distinct from 'upcoming' or p->>'soldToFranchiseId' is not null)
 or jsonb_array_length(coalesce(room#>'{settings,openingQueue}','[]'))<>0
 or room#>>'{settings,maxRetentions}' is distinct from '4' or room#>>'{settings,maxDirectForeignSignings}' is distinct from '1'
 or jsonb_array_length(coalesce(room->'tradeOffers','[]'))<>0 or jsonb_array_length(coalesce(room->'currentBids','[]'))<>0
 then raise exception 'The room changed. No players replaced.';end if;
 update public.psl_auction_rooms set state=jsonb_set(room||jsonb_build_object('players',pool,'currentPlayerIndex',0),'{settings}', (room->'settings')||'{"maxRetentions":7,"maxDirectForeignSignings":3,"maxAdditionalSignings":2}'::jsonb) where room_id='psl12-main';
 end $catalogue$;`;
  process.stdout.write(sql);
}
