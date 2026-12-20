const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("src/lib/profile.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const { readProfile } = new Function("exports", "require", code + ";return exports")({}, require);
const html =
  "<title>Test Player (Pakistan)</title><h1>Test Player</h1><table><tr><th>Format</th><th>Matches</th><th>BF</th><th>Runs</th></tr><tr><td>T20I</td><td>3</td><td>7</td><td>8</td></tr><tr><td>T20</td><td>22</td><td>207</td><td>302</td></tr></table>";
assert.equal(readProfile(html, "Test Player", "Pakistan").stats.runs, 302);
assert.equal(readProfile(html, "Test Player", "England"), null);
assert.equal(readProfile(html, "Other", "Pakistan"), null);
assert.equal(readProfile(html.replace(">T20<", ">IPL<"), "Test Player", "Pakistan"), null);
if (process.argv[2])
  console.log(readProfile(fs.readFileSync(process.argv[2], "utf8"), "Babar Azam", "Pakistan"));
