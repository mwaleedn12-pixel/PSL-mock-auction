const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
(async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$ select current_setting('tests.uid')::uuid $$;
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
  await login(1);
  await assert.rejects(remove(), /Auctioneer required/);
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
  assert.equal(
    (await db.query("select * from psl_featured_reviews()")).rows.length,
    0,
  );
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
  await db.close();
})().catch((e) => {
  console.error(e.message, e.position, e.where);
  process.exitCode = 1;
});
