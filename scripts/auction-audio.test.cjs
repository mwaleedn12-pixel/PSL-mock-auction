// No real audio files, speech, browser permissions or network requests.
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText, f);
process.env.NEXT_PUBLIC_SALE_CLIPS = "iu,kk,pz-01,pz-02,pz-03,ms-01,ms-02";
const { soundEngine: voice } = require("../src/lib/audio");
const { saleDuration, playHook, chooseSaleClip, clipCountFor } = require("../src/lib/anthem");
const calls = [];
global.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
global.window = { speechSynthesis: { speak: u => calls.push(u), cancel() {} } };
voice.announcePlayer({name:"Shadab Khan", primaryRole:"All-Rounder", basePrice:42000000});
assert.match(calls[0].text, /All-Rounder, Shadab Khan.*4 crore and 20 lakh/);
for (let i=0;i<16;i++) {
  voice.announceBid("Player", "Islamabad United", 11250000);
  calls[i].onend();
  assert.equal(calls.length,i+2);
  assert.match(calls.at(-1).text,/1 crore and 12.5 lakh/);
  assert.notEqual(calls.at(-1).text,calls[i].text);
}
assert.equal(new Set(calls.slice(1,9).map(u=>u.text)).size,8);
voice.announceSale("Player","Islamabad United","",11250000);
voice.setVoiceEnabled(false);
voice.announceUnsold("Muted");
assert.equal(calls.length,18);
voice.setVoiceEnabled(true);
voice.callBid("one",6,30);
voice.callBid("one",5,30);
voice.callBid("one",4,30);
assert.equal(calls.length,19);
assert.equal(calls.at(-1).text,"Going once.");
voice.announceBid("Player","Lahore",5000000);
assert.match(calls.at(-1).text,/Lahore/);
voice.callBid("two",5,30);
voice.callBid("two",2,30);
voice.callBid("two",1,30);
assert.deepEqual(calls.slice(-2).map(c=>c.text),["Going once.","Going twice."]);
assert.equal(calls.length,22);
voice.stopCall();
voice.callBid("three",5,5);
voice.callBid("three",3,5);
voice.callBid("three",1,5);
voice.callBid("three",0,5);
voice.setVoiceEnabled(false);
voice.callBid("four",5,30);
assert.equal(calls.length,24);
voice.setVoiceEnabled(true);
voice.silenceForAnthem(Date.now()+6000);
voice.announceSale("Test","United","",6000000);
voice.announceBid("Test","United",6000000);
voice.speakAnnouncement("Voice announcer active");
voice.callBid("test",2,30);
assert.equal(calls.length,24);
voice.silenceForAnthem(0);
voice.speakAnnouncement("Next player");
assert.equal(calls.length,25);
console.log("PASS anthem blocks sale, bid, mic and closing speech until playback ends");
console.log("PASS once/twice timing, bid reset, short auctions, cancellation and voice mute");
console.log("PASS speech text, fractional prices, interrupted bids, rotation, voice mute");
const saved=new Map();
window.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
assert.equal(clipCountFor("pz"),3);
assert.equal(chooseSaleClip("iu","A"),"iu");
assert.equal(chooseSaleClip("raw","A"),undefined);
for (const [team,count] of [["pz",3],["ms",2]]) {
  let last;
  for(let cycle=0;cycle<20;cycle++){
    const picks=new Set();
    for(let i=0;i<count;i++){
      const clip=chooseSaleClip(team,"A");
      assert.ok(clip.startsWith(team+"-"));
      assert.notEqual(clip,last);
      picks.add(clip);
      last=clip;
    }
    assert.equal(picks.size,count);
  }
}
console.log("PASS independent franchise rotations without repeats across cycles");
assert.equal(saleDuration("iu",true,2),6000);
assert.equal(saleDuration("iu",false,2),2000);
assert.equal(saleDuration("raw",true,5),5000);
assert.equal(saleDuration("kk",true,10),10000);
const starts=[],urls=[],stops=[];
global.fetch=async url=>{urls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}};
const ctx={
 state:"running",currentTime:1,
 decodeAudioData:async()=>({duration:20}),
 createBufferSource:()=>({connect(){},disconnect(){},start(...args){starts.push(args)},stop(){stops.push(1)}}),
 createGain:()=>({connect(){},disconnect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){}}})
};
const close=playHook(ctx,"iu",Date.now()+6000,true);
playHook(ctx,"kk",Date.now()+6000,true)();
playHook(ctx,"raw",Date.now()+6000,true);
playHook(ctx,"iu",Date.now()-1,true);
setImmediate(async()=>{
 assert.deepEqual(urls,["/anthems/iu.mp3","/anthems/kk.mp3"]);
 assert.deepEqual(starts,[[1,0,5.5]]);
 close();
 assert.equal(stops.length,1);
 const wait=()=>new Promise(resolve=>setImmediate(resolve));
 const sale=chooseSaleClip("pz","B");
 for(let listener=0;listener<3;listener++)playHook(ctx,"pz",Date.now()+6000,true,sale);
 await wait();
 assert.equal(urls.at(-1),"/anthems/"+sale+".mp3");
 assert.equal(starts.length,4);
 assert.equal(urls.length,3);
 global.fetch=async url=>{urls.push(url);return {ok:!url.endsWith("ms-01.mp3"),arrayBuffer:async()=>new ArrayBuffer(0)}};
 playHook(ctx,"ms",Date.now()+6000,false,"../iu");
 await wait();
 assert.deepEqual(urls.slice(-2),["/anthems/ms-01.mp3","/anthems/ms-02.mp3"]);
 assert.equal(starts.length,5);
 playHook(ctx,"ms",Date.now()+6000,false,"ms-02",Date.now()-7000);
 await wait();
 assert.equal(starts.length,5);
 console.log("PASS shared song, same-team fallback, cached requests and late listeners");
 console.log("PASS team selection, 5.5 s playback scheduling, missing file, expiration and undo cancellation");
});
