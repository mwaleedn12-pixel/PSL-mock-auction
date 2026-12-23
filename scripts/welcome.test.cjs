// Exercise the real server route with a local Supabase fixture and an in-memory outbox.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const account = {
  id: "new-user",
  created_at: new Date().toISOString(),
  email_confirmed_at: new Date().toISOString(),
  email: "owner@example.test",
  user_metadata: { account_type: "team_owner" },
};
const sent = [];
const services = {
  "@supabase/supabase-js": {
    createClient: () => ({ auth: { getUser: async token => ({
      data: { user: token === "new" ? account : null },
      error: token === "new" ? null : "invalid",
    }) } }),
  },
  nodemailer: {
    createTransport: () => ({ sendMail: async mail => sent.push(mail) }),
  },
};
const source = fs.readFileSync("src/app/api/welcome/route.ts", "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});
const route = {};
require("node:vm").runInNewContext(outputText, {
  exports: route, require: id => services[id], Response,
  process: { env: { NEXT_PUBLIC_SUPABASE_URL: "fixture", NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture",
    HAMMERDOWN_MAIL_USER: "sender@example.test", HAMMERDOWN_MAIL_PASSWORD: "fixture" } },
});

const post = async token => (await route.POST(new Request("http://localhost/api/welcome", {
  method: "POST", headers: token ? { authorization: "Bearer " + token } : {},
  body: JSON.stringify({ email: "ignored@example.test" }),
}))).status;

(async () => {
  assert.equal(await post(), 401);
  assert.equal(await post("bad"), 401);
  assert.equal(sent.length, 0);
  await Promise.all([post("new"), post("new")]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to.address, account.email);
  assert.match(sent[0].html, /Playing XI/);
  account.id = "another-user";
  account.user_metadata.account_type = "auctioneer";
  assert.equal(await post("new"), 204);
  assert.match(sent[1].text, /creating an auction/);
  account.id = "old-user";
  account.created_at = "2020-01-01T00:00:00Z";
  assert.equal(await post("new"), 403);
  assert.equal(sent.length, 2);
  console.log("PASS welcome recipient, role copy, duplicate suppression and unauthorized requests");
})().catch(error => { console.error(error); process.exitCode = 1; });
