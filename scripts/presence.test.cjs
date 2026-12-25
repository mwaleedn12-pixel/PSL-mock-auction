// Run with node --env-file=.env.local scripts/presence.test.cjs.
// This test uses a unique channel. It never joins the real lobby or edits a room.
const { createClient } = require("@supabase/supabase-js");
const assert = require("node:assert/strict");
const topic = "hd-lobby:test-" + crypto.randomUUID();
const clients = [];
function connect(team) {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const channel = db.channel(topic);
  clients.push(db);
  return new Promise((resolve, reject) => {
    channel
      .on("presence", { event: "sync" }, () => {})
      .subscribe(async (status, error) => {
        if (status === "SUBSCRIBED") {
          try {
            if (team) assert.equal(await channel.track({ team }), "ok");
            resolve(channel);
          } catch (e) {
            reject(e);
          }
        } else if (error) reject(error);
      });
  });
}
(async () => {
  const end = setTimeout(() => {
    console.error("Timed out waiting for Supabase presence");
    process.exit(1);
  }, 45000);
  try {
    const viewer = await connect();
    const count = async (expected) => {
      const until = Date.now() + 7000;
      let ids = [];
      do {
        const entries = Object.values(viewer.presenceState()).flat();
        ids = Array.from(new Set(entries.map((p) => p.team))).sort();
        if (ids.join() === expected.join()) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      } while (Date.now() < until);
      assert.deepEqual(ids, expected);
    };
    const a = await connect("iu");
    await count(["iu"]);
    const b = await connect("kk");
    await count(["iu", "kk"]);
    async function checkReady(ready) {
      assert.equal(await b.track({team:"kk",ready}),"ok");
      const until=Date.now()+7000;
      do {
        const rows=Object.values(viewer.presenceState()).flat();
        if(rows.some(r=>r.team==="kk" && r.ready===ready))return;
        await new Promise(resolve=>setTimeout(resolve,100));
      } while(Date.now()<until);
      throw Error("Readiness change did not reach the room");
    }
    await checkReady(true);
    await checkReady(false);
    console.log("PASS owner ready and undo across Supabase clients");
    const second = await connect("iu");
    await a.untrack();
    await count(["iu", "kk"]);
    await b.untrack();
    await count(["iu"]);
    await second.untrack();
    await count([]);
    console.log(
      "PASS Supabase presence, two owners, duplicate tab, viewer, leave and dim",
    );
  } finally {
    clearTimeout(end);
    for (const db of clients) {
      await db.removeAllChannels();
      db.realtime.disconnect();
    }
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
