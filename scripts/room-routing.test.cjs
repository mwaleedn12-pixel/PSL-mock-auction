// Exercise both generations of links without contacting a real project.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const origin="https://hammerdown.test";
const id=crypto.randomUUID();
const storage=new Map();
const sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
function load(file,path,flag="true") {
  const location=new URL(path,origin);
  const bindings={exports:{},require,window:{location},location,sessionStorage,URL,URLSearchParams,
    process:{env:{NEXT_PUBLIC_ISOLATED_ROOMS:flag}}};
  const {outputText}=ts.transpileModule(fs.readFileSync("src/lib/"+file+".ts","utf8"),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  vm.runInNewContext(outputText,bindings);
  return bindings.exports;
}
const room=(path,flag)=>load("supabase",path,flag).DEFAULT_ROOM_ID;
const legacy="psl12-main";
const {viewerLink,matchesViewerLink}=load("viewer","/");
assert.equal(room("/admin"),legacy);
assert.equal(room("/join?auction="+id+"#team=iu&invite=code"),id);
assert.equal(room("/auction#squad"),id);
assert.equal(room(viewerLink({id},origin)),legacy);
const url=viewerLink({id},origin,true);
assert.equal(room(url),id);
assert.equal(room(url,"false"),legacy);
assert.ok(matchesViewerLink(url,{id},origin));
assert.equal(room("/auction?role=spectator"),legacy);
assert.equal(room("/admin"),id);
assert.equal(room("/admin?legacy=1"),legacy);
assert.equal(room("/auction?auction=not-a-room"),legacy);
assert.equal(room("/join?auction="+id),id);
assert.equal(room("/join#team=kk&invite=code"),legacy);
assert.equal(room("/auction#squad"),legacy);
console.log("PASS original and isolated owner, admin, spectator links and feature rollback");
