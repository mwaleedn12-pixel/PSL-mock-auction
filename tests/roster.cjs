const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("src/data/psl11Squads.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const { PSL_11_SQUADS: squads } = new Function("exports", code + ";return exports")({});
const contracts = Object.values(squads).flat();
assert.equal(Object.keys(squads).length, 8);
assert.equal(contracts.length, 142);
assert.equal(new Set(contracts.map((p) => p.name)).size, 142);
assert.equal(contracts.filter((p) => p.acquisitionType === "Auction Buy").length, 103);
assert.equal(contracts.filter((p) => p.isOfficialCoreRetention).length, 31);
assert.equal(contracts.filter((p) => p.acquisitionType === "Player development").length, 1);
assert.equal(squads.raw.find((p) => p.name === "Naseem Shah").pricePKR, 86500000);
assert.equal(squads.ms.find((p) => p.name === "Steve Smith").pricePKR, 140000000);
assert.equal(squads.hhk.find((p) => p.name === "Maaz Sadaqat").pricePKR, 35000000);
assert.ok(contracts.every((p) => Number.isSafeInteger(p.pricePKR) && p.pricePKR > 0));
