const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
(async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('tests.uid'),'')::uuid $$;
create table auth.users(id uuid primary key, email text);
create table psl_user_roles(user_id uuid,role text,franchise_id text,display_name text);
create table psl_franchise_invites(used_at timestamptz,expires_at timestamptz);
create table psl_auction_rooms(room_id text,state jsonb);
create table psl_private_team_state(id int);create table psl_auction_owner_messages(id int);`);
  await db.exec(fs.readFileSync("supabase/owner_actions.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/account.sql", "utf8"));
  const login = (i) =>
    db.exec("set tests.uid='00000000-0000-0000-0000-00000000000" + i + "'");
  for (let i = 1; i <= 3; i++) {
    await login(i);
    await db.query("insert into auth.users values(auth.uid(),$1)", [
      "test" + i + "@example.invalid",
    ]);
    await db.query(
      "insert into psl_user_roles values(auth.uid(),$1,$2,'Test')",
      [i === 3 ? "admin" : "team_owner", "t" + i],
    );
  }
  const room = {
    auctionStatus: "Ready",
    settings: {
      id: "r",
      maxRetentions: 4,
      maxDirectForeignSignings: 2,
      maxSquadSize: 20,
      minSquadSize: 1,
      totalPursePerTeam: 450000000,
    },
    players: ["p1", "p2"].map((id) => ({
      id,
      previousFranchiseId: id === "p1" ? "t1" : "t2",
      status: "upcoming",
      basePrice: 100,
    })),
    franchises: ["t1", "t2"].map((id) => ({ id, remainingPurse: 450000000 })),
  };
  await db.query("insert into psl_auction_rooms values('psl12-main',$1)", [
    JSON.stringify(room),
  ]);
  const blank = {
    settings: { id: "empty", deleted: true },
    players: [],
    tradeOffers: [],
  };
  const remove = () =>
    db.query("select psl_delete_auction('r',$1)", [JSON.stringify(blank)]);
  const run = async (cmd) =>
    (
      await db.query("select psl_owner_action($1) as state", [
        JSON.stringify({ ...cmd, room: "r" }),
      ])
    ).rows[0].state;
  const assert = require("assert/strict");
  const sign = { op: "sign", player: "p1", kind: "retained", price: 100 };
  await assert.rejects(run(sign), /Join the current/);
  await db.exec("begin");
  assert.equal((await run({...sign,actingTeam:"t1"})).players[0].status,"retained");
  assert.equal((await run({...sign,actingTeam:"t2",player:"p2"})).players[1].status,"retained");
  const record={op:"offer",actingTeam:"t1",team:"t2",giveIds:["p1"],takeIds:["p2"]};
  const traded=await run(record);
  assert.equal(traded.tradeOffers[0].status,"approved_by_admin");
  assert.equal(traded.players[0].soldToFranchiseId,"t2");
  await db.exec("rollback");
  await assert.rejects(run({...sign,actingTeam:"t2"}),/previous squad/);
  await login(1);
  await assert.rejects(run({...sign,actingTeam:"t2",player:"p2"}),/previous squad/);
  await assert.rejects(remove(), /Auctioneer required/);
  const historic = room.players.map((p,i)=>({...p,lastPSLPrice:i?4250000:19000000}));
  historic.push({...historic[0],id:"p3",lastPSLPrice:1500000});
  const setPool = players=>db.query("update psl_auction_rooms set state=jsonb_set(state,'{players}',$1::jsonb)",[JSON.stringify(players)]);
  await setPool(historic);
  const swap = {op:"offer",team:"t2",giveIds:["p1","p3"],takeIds:["p2"]};
  await assert.rejects(run({...swap,giveIds:["p1","p1"]}), /Check players/);
  await assert.rejects(run({...swap,giveIds:["p2"],takeIds:["p1"]}), /Check players/);
  await db.exec("begin");
  const pending = (await run(swap)).tradeOffers[0];
  await db.exec("commit");
  await assert.rejects(run({...sign,player:"p3"}),/pending trade/);
  await assert.rejects(run({...swap,giveIds:["p3"]}),/pending trade/);
  await login(2);
  await db.exec("begin");
  const result = await run({op:"accept",id:pending.id});
  assert.deepEqual(result.franchises.map(t=>t.remainingPurse),[445750000,429500000]);
  assert.deepEqual(result.players.map(p=>p.soldToFranchiseId),["t2","t1","t2"]);
  assert.ok(result.players.every(p=>p.tradedIn && p.isRetained && p.status==="retained" && p.soldPrice===p.lastPSLPrice));
  const slots=Array(11).fill("");
  slots[10]="p3"; slots[3]="p1";
  const lineup=(await run({op:"lineup",slots,captain:"p3",vice:"p1"})).franchises[1];
  assert.deepEqual(lineup.playingXI,["p1","p3"]);
  assert.deepEqual(lineup.xiSlots,slots);
  await db.exec("rollback");
  await assert.rejects(run({op:"lineup",slots}),/distinct players/);
  await login(1);
  await run({op:"cancel",id:pending.id});
  await db.query("update psl_auction_rooms set state=$1",[JSON.stringify(room)]);
  console.log("PASS previous-season multi-player trade, price, holds, slots and purse");
  const complete={...room,auctionStatus:"Completed",players:room.players.map((p,i)=>({...p,status:"sold",soldPrice:100,soldToFranchiseId:i?"t2":"t1"}))};
  const seed=async data=>db.query("update psl_auction_rooms set state=$1",[JSON.stringify(data)]);
  await seed(complete);
  await assert.rejects(run(record),/locked/);
  complete.settings={...complete.settings,allowTradesAfterAuction:true,allowTradesBeforeAuction:false};
  await seed(complete);
  await assert.rejects(run(sign),/already started/);
  const post=(await run(record)).tradeOffers[0];
  await login(2);
  assert.equal((await run({op:"accept",id:post.id})).players[0].soldToFranchiseId,"t2");
  await login(1);
  await seed(room);
  console.log("PASS host signings, atomic trades, owner boundaries and post-auction windows");
  await db.exec(
    "select psl_update_name('Test Owner');select psl_submit_review(4,'Great');select psl_submit_review(5,'Excellent')",
  );
  assert.equal(
    (
      await db.query(
        "select state->'franchises'->0->>'ownerName' as n from psl_auction_rooms",
      )
    ).rows[0].n,
    "Test Owner",
  );
  assert.equal((await db.query("select * from psl_reviews")).rows.length, 1);
  await assert.rejects(db.exec("select psl_submit_review(6,'')"), /constraint/);
  const published = async () => (await db.query("select * from psl_featured_reviews()")).rows;
  assert.deepEqual(await published(), [{name:"Test", rating:5, body:"Excellent"}]);
  await login(3);
  await db.exec("set role authenticated; select psl_submit_review(4,'Admin review'); reset role;");
  await db.exec("set tests.uid=''; set role anon;");
  const viewer = (rating, body) => db.query(
    "select psl_submit_viewer_review('01234567-89ab-cdef-0123-456789abcdef',$1,$2)", [rating,body]);
  await viewer(4, "First");
  await viewer(5, "  Viewer review  ");
  assert.equal((await published()).length, 3);
  assert.deepEqual((await published())[0], {name:"Viewer",rating:5,body:"Viewer review"});
  await assert.rejects(viewer(0,""), /constraint/);
  await assert.rejects(viewer(4,"a".repeat(501)), /constraint/);
  await assert.rejects(db.query("select * from psl_viewer_reviews"), /permission denied/);
  await assert.rejects(db.query("select * from psl_reviews"), /permission denied/);
  await assert.rejects(db.query("select psl_submit_review(3,'')"), /permission denied/);
  await db.exec("reset role;");
  await login(1);
  await assert.rejects(run({...sign,player:"p2"}), /previous squad/);
  await run({...sign,player:"p2",kind:"direct"});
  await assert.rejects(run({...sign,player:"p2"}), /previous squad/);
  await run({op:"remove",player:"p2"});
  console.log("PASS public reviews for owners, admins and viewers, private storage, retention eligibility");
  await run(sign);
  await run({ op: "remove", player: "p1" });
  await run(sign);
  await login(2);
  await assert.rejects(run(sign), /unavailable/);
  await run({ ...sign, player: "p2" });
  const sell = { op: "offer", team: "t1", give: "p2", requestedCash: 25 };
  await assert.rejects(run({ ...sell, cash: 1 }), /one side/);
  await assert.rejects(run({ ...sell, requestedCash: -2 }), /one side/);
  await db.exec("begin");
  const proposed = await run(sell);
  await login(1);
  const bought = await run({ op: "accept", id: proposed.tradeOffers[0].id });
  assert.equal(
    bought.players.find((p) => p.id === "p2").soldToFranchiseId,
    "t1",
  );
  assert.equal(
    bought.franchises.find((f) => f.id === "t2").remainingPurse,
    450000025,
  );
  await db.exec("rollback");
  await login(2);
  let t = await run({
    op: "offer",
    team: "t1",
    give: "p2",
    take: "p1",
    cash: 10,
  });
  const edit = {
    op: "offer",
    team: "t1",
    replace: t.tradeOffers[0].id,
    give: "p2",
    take: "p1",
    cash: 10,
  };
  await login(1);
  await assert.rejects(run(edit), /sender/);
  await login(2);
  t = await run(edit);
  assert.equal(t.tradeOffers.length, 1);
  let accept = { op: "accept", id: t.tradeOffers[0].id };
  await assert.rejects(run(accept), /relevant owner/);
  await login(1);
  t = await run(accept);
  assert.equal(t.players[1].soldToFranchiseId, "t1");
  assert.equal(t.franchises[0].remainingPurse, 449999910);
  await assert.rejects(run(accept), /relevant owner/);
  t = await run({ op: "offer", team: "t2", take: "p1", cash: 500 });
  await login(2);
  t = await run({ op: "reject", id: t.tradeOffers[0].id });
  assert.equal(t.tradeOffers[0].status, "rejected");
  await login(3);
  await assert.rejects(
    db.exec(
      "update psl_auction_rooms set state=jsonb_set(state,'{tradeOffers}','[]')",
    ),
    /Only owners/,
  );
  await db.exec(
    "update psl_auction_rooms set state=jsonb_set(jsonb_set(state,'{settings,signingsLocked}','true'),'{settings,allowTradesBeforeAuction}','false')",
  );
  await login(2);
  await assert.rejects(run(sign), /locked/);
  await assert.rejects(run(accept), /locked/);
  await login(3);
  await db.exec(
    "update psl_auction_rooms set state=jsonb_set(state,'{auctionStatus}','\"Live\"')",
  );
  await assert.rejects(
    db.exec(
      "update psl_auction_rooms set state=jsonb_set(state,'{settings,signingsLocked}','false')",
    ),
    /after the start/,
  );
  await login(2);
  await assert.rejects(run(sign), /already started/);
  console.log(
    "PASS admin denied / sign / remove / wrong team denied / offer / self-approval denied / transfer / purse / both locks",
  );
  await login(3);
  await assert.rejects(remove(), /in progress/);
  await db.exec(
    "update psl_auction_rooms set state=jsonb_set(state,'{auctionStatus}','\"Completed\"')",
  );
  await remove();
  assert.equal(
    (await db.query("select state from psl_auction_rooms")).rows[0].state
      .settings.deleted,
    true,
  );
  console.log(
    "PASS two isolated owner accounts, rename, review, rating validation, active deletion protection, completed deletion",
  );
  await login(1);
  await db.exec(`alter table psl_auction_rooms add primary key(room_id);
    create or replace function psl_my_role() returns text language sql as
    $$ select role from psl_user_roles where user_id=auth.uid() $$;`);
  const security = fs.readFileSync("supabase/role_security.sql","utf8");
  const start = security.indexOf("CREATE OR REPLACE FUNCTION public.psl_save_auction_state");
  await db.exec(security.slice(start,security.indexOf("$$;", start)+3));
  const state = {
    auctionStatus:"Live",currentPlayerIndex:0,players:[{id:"a",status:"upcoming",basePrice:1000000}],
    franchises:[{id:"t1",name:"One",remainingPurse:20000000}],
    currentBids:[],timer:30,isTimerRunning:true,timerExpiresAt:Date.now()+30000
  };
  const reset = () => db.query("update psl_auction_rooms set state=$1",[JSON.stringify(state)]);
  const submit = data => db.query("select psl_save_auction_state('psl12-main',$1)",[JSON.stringify({...state,...data})]);
  const bid = {currentBids:[{franchiseId:"t1",franchiseName:"One",playerId:"a",amount:1000000}]};
  await reset();
  await submit({timer:22,franchiseStatuses:{t1:"skipped"}});
  assert.equal((await db.query("select state from psl_auction_rooms")).rows[0].state.timer,30);
  await reset();
  await assert.rejects(submit({...bid,timerExpiresAt:Date.now()+65000}),/extension/);
  await submit(bid);
  state.timerExpiresAt=Date.now()-2000;
  await reset();
  await assert.rejects(submit(bid),/closed/);
  console.log("PASS 30-second bidding, skip, excessive extension and expired bid checks");
  // Run the client move builder against the real RPC with an existing audit log.
  const ts = require("typescript");
  const mod = new (require("module"))("bidding");
  mod._compile(ts.transpileModule(fs.readFileSync("src/lib/bidding.ts","utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText, "bidding.js");
  const { ownerMove } = mod.exports;
  state.settings={id:"room",openedAt:123};
  state.timerExpiresAt=Date.now()+30000;
  state.franchises.push({id:"t2",name:"Two",remainingPurse:20000000});
  state.eventLogs=[{id:"start",type:"start"}];
  await reset();
  const read=async()=> (await db.query("select state from psl_auction_rooms")).rows[0].state;
  const move={player:"a",lot:123,team:"t1"};
  const opening=ownerMove(state,{...move,type:"bid",bid:{...bid.currentBids[0],id:"b1"}});
  await submit(opening);
  const accepted=await read();
  assert.equal(accepted.eventLogs[0].id,"start");
  assert.equal(accepted.eventLogs[1].type,"bid");
  assert.throws(()=>ownerMove(accepted,{...move,previousBid:"b1",type:"skip"}),/already leads/);
  await login(2);
  const second={...move,team:"t2",previousBid:"b1"};
  const raise={...second,type:"bid",bid:{franchiseId:"t2",franchiseName:"Two",id:"b2",amount:1250000,playerId:"a"}};
  await assert.rejects(submit(ownerMove(state,{...raise,previousBid:undefined})),/history/);
  await submit(ownerMove(accepted,{...second,type:"skip"}));
  await submit(ownerMove(await read(),raise));
  const led=await read();
  assert.equal(led.franchiseStatuses.t2,"active");
  assert.equal(led.currentBids.length,2);
  await login(1);
  await submit(ownerMove(led,{...move,type:"out",previousBid:"b2"}));
  const ended=await read();
  assert.throws(()=>ownerMove(ended,{...move,type:"skip",previousBid:"b2"}),/out/);
  assert.throws(()=>ownerMove(ended,{...move,type:"skip",lot:321}),/closed/);
  console.log("PASS two-owner bidding, existing audit history, stale bid, skip, re-entry and out");
  await db.close();
})().catch((e) => {
  console.error(e.message, e.position, e.where);
  process.exitCode = 1;
});
