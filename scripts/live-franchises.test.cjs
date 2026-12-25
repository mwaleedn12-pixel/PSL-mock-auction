// Isolated owner accounts in an in-memory Postgres instance. Optional network mode
// sends only random test IDs and bid counters to an ephemeral Realtime channel.
const { PGlite } = require("@electric-sql/pglite");
const { createClient } = require("@supabase/supabase-js");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  ts = require("typescript");
function load(file) {
  const mod = new (require("module"))(file);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return mod.exports;
}
const { ownerMove, afterUndo } = load("src/lib/bidding.ts");
const { INITIAL_FRANCHISES: clubs } = load("src/data/initialFranchises.ts");
const { soundEngine } = load("src/lib/audio.ts");
const live = process.argv.includes("--realtime");
const clients = [],
  rooms = [],
  seen = new Map();
const topic = "hd-test-" + crypto.randomUUID();
const delay = (n) => new Promise((r) => setTimeout(r, n));
async function connect(team) {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  clients.push(db);
  const room = db.channel(topic, {
    config: { broadcast: { self: true, ack: true } },
  });
  rooms.push(room);
  await new Promise((ok, bad) => {
    const timeout = setTimeout(
      () => bad(Error("Could not join test channel")),
      18000,
    );
    room
      .on("broadcast", { event: "bid" }, ({ payload }) =>
        seen.set(team.id, payload.n),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          ok();
        }
      });
  });
}
async function main() {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key,email text unique);
 create table psl_user_roles(user_id uuid primary key,role text,franchise_id text,display_name text);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function psl_my_role() returns text language sql as $$select role from psl_user_roles where user_id=auth.uid()$$;
 create table psl_auction_rooms(room_id text primary key,state jsonb);`);
    const sql = fs.readFileSync("supabase/role_security.sql", "utf8");
    const pos = sql.indexOf(
      "CREATE OR REPLACE FUNCTION public.psl_save_auction_state",
    );
    await db.exec(sql.slice(pos, sql.indexOf("$$;", pos) + 3));
    await db.exec(fs.readFileSync("supabase/rtm.sql", "utf8"));
    const ids = clubs.map(() => crypto.randomUUID());
    const login = (i) =>
      db.query("select set_config('test.uid',$1,false)", [ids[i]]);
    assert.equal(clubs.length, 8);
    for (const [i, c] of clubs.entries()) {
      await db.query("insert into auth.users values($1,$2)", [
        ids[i],
        c.id + "@example.invalid",
      ]);
      await db.query(
        "insert into psl_user_roles values($1,'team_owner',$2,$3)",
        [ids[i], c.id, c.name],
      );
    }
    if (live) await Promise.all(clubs.map(connect));
    const state = {
      settings: { id: "test", defaultTimerSeconds: 30, openedAt: 123 },
      auctionStatus: "Live",
      franchises: clubs,
      currentPlayerIndex: 0,
      players: [
        { id: "p", name: "Test", status: "upcoming", basePrice: 6000000 },
      ],
      currentBids: [],
      timer: 9,
      timerExpiresAt: Date.now() + 9000,
      isTimerRunning: true,
      eventLogs: [],
    };
    await db.query("insert into psl_auction_rooms values('psl12-main',$1)", [
      JSON.stringify(state),
    ]);
    const read = async () =>
      (await db.query("select state from psl_auction_rooms")).rows[0].state;
    const save = (s) =>
      db.query("select psl_save_auction_state('psl12-main',$1)", [
        JSON.stringify(s),
      ]);
    const make = (s, i) =>
      ownerMove(s, {
        type: "bid",
        team: clubs[i].id,
        player: "p",
        lot: 123,
        previousBid: s.currentBids.at(-1)?.id,
        bid: {
          id: crypto.randomUUID(),
          franchiseId: clubs[i].id,
          franchiseName: clubs[i].name,
          playerId: "p",
          timestamp: Date.now(),
          amount: 6000000 + s.currentBids.length * 250000,
        },
      });
    for (const [n, i] of [0, 1, 0, 1, 2, 3, 4, 5, 6, 7].entries()) {
      await login(i);
      const old = await read();
      if (n === 1) await assert.rejects(save(make(state, i)), /history/);
      if (n === 0) await assert.rejects(save(make(old, 1)), /assigned/);
      const before = Date.now();
      await save(make(old, i));
      const updated = await read();
      assert.equal(updated.timer, 30);
      assert.ok(updated.timerExpiresAt >= before + 29950);
      assert.equal(updated.currentBids.length, n + 1);
      assert.equal(updated.currentBids.at(-1).franchiseId, clubs[i].id);
      if (live) {
        assert.equal(
          await rooms[i].send({
            type: "broadcast",
            event: "bid",
            payload: { n },
          }),
          "ok",
        );
        for (
          let step = 0;
          step < 100 && !clubs.every((c) => seen.get(c.id) === n);
          step++
        )
          await delay(50);
        assert.ok(clubs.every((c) => seen.get(c.id) === n));
      }
      if (n === 3)
        console.log(
          "PASS two competing owners, no stale bid, timer fully reset on all 4 bids",
        );
    }
    console.log(
      "PASS",
      clubs.length,
      "isolated accounts, 10 bids",
      live ? "with live Supabase Realtime delivery to 8 clients" : "offline",
    );
    if(process.argv.includes("--stress")){
      assert.ok(!live,"Stress fixtures must stay local");
      const started=Date.now();
      for(let round=0;round<50;round++){
        await db.query("update psl_auction_rooms set state=$1 where room_id='psl12-main'",
          [JSON.stringify({...state,timerExpiresAt:Date.now()+30000})]);
        let snapshot=await read();
        for(let step=0;step<10;step++){
          const winner=(step+round)%clubs.length;
          await login(winner);
          const candidate=make(snapshot,winner);
          await save(candidate);
          if(step===0 || step===5){
            const challenger=(winner+1)%clubs.length;
            await login(challenger);
            await assert.rejects(save(make(snapshot,challenger)),/history|cannot be changed/);
          }
          snapshot=await read();
          assert.equal(snapshot.currentBids.length,step+1);
          assert.equal(snapshot.currentBids.at(-1).franchiseId,clubs[winner].id);
          assert.equal(snapshot.timer,30);
        }
      }
      console.log("PASS 500 local accepted bids, 100 stale bids rejected in",Date.now()-started,"ms");
    }
    const rtm = {
      stage: "prompt_rtm",
      active: true,
      playerId: "p",
      originalFranchiseId: clubs[0].id,
      highestBidderFranchiseId: clubs[1].id,
      expiresAt: Date.now() + 30000,
    };
    for (const [stage, action, i] of [
      ["prompt_rtm", "exercise", 0],
      ["awaiting_raise", "hold", 1],
      ["rtm_decision", "match", 0],
    ]) {
      await db.query(
        "update psl_auction_rooms set state=jsonb_set(state,'{rtmState}',$1)",
        [JSON.stringify({ ...rtm, stage })],
      );
      const decide = () =>
        db.query("select psl_rtm_choice($1,null,$2,'p','test')", [
          action,
          rtm.expiresAt,
        ]);
      await login(7);
      await assert.rejects(decide(), /Invalid/);
      await login(i);
      await decide();
      assert.equal((await read()).rtmState.answer.choice, action);
      await assert.rejects(decide(), /closed/);
    }
    const undone = afterUndo(
      { openingQueue: ["p", "q"], customQueue: ["q", "p"] },
      "p",
      null,
    );
    assert.deepEqual(undone.openingQueue, []);
    assert.deepEqual(undone.customQueue, ["q", "p"]);
    const spoken = [];
    soundEngine.speakAnnouncement = (s) => spoken.push(s);
    for (let i = 0; i < 8; i++)
      soundEngine.announceBid("Player", "Team", 10000000);
    assert.equal(new Set(spoken).size, 8);
    console.log(
      "PASS RTM roles, duplicate decisions, undo queue and announcer rotation",
    );
  } finally {
    await db.close();
    await Promise.all(
      clients.map(async (c) => {
        await c.removeAllChannels();
        c.realtime.disconnect();
      }),
    );
  }
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message, e.stack?.split("\n")[1]);
    process.exit(1);
  });
