// Run against the local demo build only, in an isolated Chromium profile.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const url = "http://127.0.0.1:" + (process.env.PORT || "3000");
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
const click = (page, name) => button(page, name).click();
async function checkWidth(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(width <= 1, "Horizontal overflow " + width + " on " + page.url());
}
async function capture(page, name) {
  await checkWidth(page);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
}
async function run(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 910 } });
  ctx.setDefaultTimeout(5000);
  const errors = [];
  async function open(path, mobile = true) {
    const page = await ctx.newPage();
    page.on("pageerror", (err) => errors.push(err.message));
    if (mobile) await page.setViewportSize({ width: 375, height: 820 });
    await page.goto(url + path);
    return page;
  }
  const admin = await open("/", false);
  await admin.getByText("Local demo", { exact: true }).waitFor();
  await capture(admin, "home");
  const mobile = await open("/");
  await capture(mobile, "phone");
  await click(mobile, "Light theme");
  await capture(mobile, "light");
  await click(mobile, "Dark theme");
  await link(admin, "Admin login").first().click();
  const login = async (password) => {
    await field(admin, "Admin email").fill("demo@example.invalid");
    await field(admin, "Password").fill(password);
  };
  await button(admin, "Create account").waitFor();
  await login("local-test-123");
  await click(admin, "Create account");
  await button(admin, "1. Rules").waitFor();
  await click(admin, "Sign out");
  await link(admin, "Admin login").first().click();
  await button(admin, "Sign in").waitFor();
  await login("incorrect-demo");
  await click(admin, "Sign in");
  await admin.getByText("Incorrect email or password.").waitFor();
  await login("local-test-123");
  await click(admin, "Sign in");
  await button(admin, "1. Rules").waitFor();
  await field(admin, "Viewer code").fill("TEST42");
  await field(admin, "Seconds per player").fill("60");
  await capture(admin, "rules");
  await click(admin, /Save & continue/);
  await click(admin, /Next · Retentions/);
  await admin.getByText("PSL 11 contracts for PSL 12").waitFor();
  await click(admin, /Next · Invitations/);
  await click(admin, "Create link for Islamabad United");
  const invite = await field(admin, "Private link").inputValue();
  const view = await field(admin, "Viewer link").inputValue();
  assert.ok(view.includes("TEST42"));
  assert.ok(
    decodeURIComponent(await link(admin, "Email invite").first().getAttribute("href")).includes(invite),
  );
  await capture(admin, "invites");
  await admin.setViewportSize({ width: 360, height: 800 });
  await capture(admin, "mobile-invite");
  await admin.setViewportSize({ width: 1360, height: 910 });
  console.log("Admin signup, login, rules, roster, retentions and link generation passed");
  const owner = await open(invite.slice(url.length));
  await field(owner, "Your name").fill("Test owner");
  assert.equal(await owner.locator('input[type="password"],input[type="email"]').count(), 0);
  await capture(owner, "owner");
  await click(owner, "Join franchise");
  await owner.getByText(/Islamabad United.*Ready/).waitFor();
  await capture(owner, "owner-room");
  await admin.getByText("Joined · Test owner").waitFor();
  const replay = await open(invite.slice(url.length));
  await replay.getByText(/already joined/).waitFor();
  assert(await button(replay, "Join franchise").isDisabled());
  await replay.close();
  await click(admin, /Create link for Hyderabad/);
  const secondInvite = await field(admin, "Private link").inputValue();
  const second = await open("/join");
  await second.getByRole("combobox").selectOption("hhk");
  await field(second, "Your name").fill("Second owner");
  await field(second, "Private code").fill(secondInvite.split("#invite=")[1]);
  await click(second, "Join franchise");
  await second.getByText(/Hyderabad.*Ready/).waitFor();
  const guard = await open("/auction");
  await field(guard, "Viewer code").waitFor();
  const viewer = await open(view.slice(url.length));
  await viewer.getByText(/Viewer · Read only/).waitFor();
  await link(mobile, "Join as viewer").first().click();
  await field(mobile, "Viewer code").fill("wrong");
  await click(mobile, "Watch auction");
  await mobile.getByText(/Incorrect viewer code/).waitFor();
  await field(mobile, "Viewer code").fill("test42");
  await click(mobile, "Watch auction");
  await mobile.getByText(/Viewer · Read only/).waitFor();
  await guard.goto(url + "/auction?role=spectator&room=WRONG");
  await guard.getByText(/viewer link is invalid/).waitFor();
  await guard.close();
  console.log("Owner link, replay rejection, viewer link, viewer code and direct-route guard passed");
  await click(admin, "5. Go live");
  await click(admin, "Start now");
  await link(admin, "Auction").click();
  await button(owner, /Bid PKR/).waitFor();
  const all = [admin, owner, viewer, mobile, second];
  const player = async (p) => p.locator("section.darkpanel h2").first().innerText();
  const first = await player(owner);
  for (const page of all) assert.equal(await player(page), first);
  for (const page of [viewer, mobile]) {
    assert.equal(await button(page, /Bid PKR|Wishlist|Close bidding|Start now|Pause/).count(), 0);
    assert.equal(await link(page, "Trades").count(), 0);
  }
  await owner.locator("section.darkpanel button[title=Wishlist]").click();
  await click(owner, /Bid PKR/);
  for (const page of all) await page.getByText("Highest bid", { exact: true }).waitFor();
  await capture(viewer, "viewer");
  await capture(owner, "bid");
  await capture(admin, "admin-live");
  await click(admin, "Close bidding");
  await click(second, /Exercise RTM/i);
  const revised = field(owner, "Final offer in PKR");
  await revised.fill("6000000");
  await click(owner, /Submit Revised Final Bid/i);
  assert(await revised.evaluate((i) => !i.validity.valid));
  await revised.fill("7500000");
  await click(owner, /Submit Revised Final Bid/i);
  await click(second, /Match & Sign/i);
  await second.getByText("PKR 44.25 Cr").first().waitFor();
  console.log("RTM, rejection of equal price, revised final price and purse deduction passed");
  for (const page of all) {
    await page.locator("section.darkpanel h2").filter({ hasNotText: first }).waitFor();
    await page
      .getByText(/Islamabad United/)
      .first()
      .waitFor();
  }
  assert.equal(new Set(await Promise.all(all.map(player))).size, 1);
  await click(admin, "Pause");
  await viewer.getByText("Paused", { exact: true }).waitFor();
  await click(admin, "Resume");
  await button(owner, /Bid PKR/).waitFor();
  await click(admin, "Pause");
  await click(admin, "Resume");
  await click(owner, /Bid PKR/);
  await admin.getByText("Highest bid", { exact: true }).waitFor();
  await click(admin, "Close bidding");
  await click(second, /Exercise RTM/i);
  await revised.fill("8000000");
  await click(owner, /Submit revised final bid/i);
  await click(second, /Decline · Sell to/i);
  await owner.getByText("PKR 44.2 Cr").first().waitFor();
  await admin.locator("section.darkpanel h2").filter({ hasNotText: "Saim Ayub" }).waitFor();
  await click(admin, "Pause");
  console.log("Declined RTM settled to the bidder at the revised amount");
  await owner.reload();
  await owner.getByText(/Islamabad United.*Paused/).waitFor();
  assert.equal((await owner.locator("button[aria-pressed=true][title=Wishlist]").count()) > 0, true);
  console.log(
    "All roles saw the same player, bid, settlement, next player and pause. Owner state survived reload.",
  );
  for (const name of ["Players", "Squads", "Teams", "Analytics", "Reports"]) {
    await link(viewer, name).click();
    await viewer.locator("main").waitFor();
    await viewer.waitForURL("**/" + (name === "Teams" ? "franchise" : name.toLowerCase()));
    await capture(viewer, name);
    assert.equal(await button(viewer, /Save|Edit|Wishlist|Add players|Propose/).count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log("Read-only role and mobile layouts passed");
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
