import type { AuctionSettings, Franchise, Player } from "@/types/auction";
import { currency } from "@/data/ipl";
import { leagueMoney, acquired, code, cost, money, palette, teamName } from "./model";

// Render at export resolution even on systems without colour emoji fonts.
function symbol(c:CanvasRenderingContext2D,x:number,y:number,role:Player["primaryRole"]){
  c.save();
  c.translate(x,y);
  const bat=()=>{
    c.rotate(.68);c.fillStyle="#fcac59";c.fillRect(-5,-4,10,19);
    c.fillStyle="#a5d9ff";c.fillRect(-2,-15,4,12);
  };
  if(role==="Wicketkeeper"){
    c.fillStyle="#8bc9ed";
    for(const dx of [-13,2]){
      c.fillRect(dx,-3,10,13);
      for(let i=0;i<4;i++)c.fillRect(dx+i*3,-10+Math.abs(i-2),2,10);
    }
  }else {
    if(role!=="Bowler"){c.save();bat();c.restore()}
    if(role!=="Batter"){
      if(role==="All-Rounder"){c.translate(9,6);c.scale(.64,.64)}
      c.rotate(.5);c.fillStyle="#e84a46";c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.fill();
      c.strokeStyle="#ffdfb3";c.lineWidth=2;c.beginPath();c.moveTo(0,-12);c.quadraticCurveTo(8,0,0,12);c.stroke();
    }
  }
  c.restore();
}
function country(c:CanvasRenderingContext2D,x:number,y:number,name:string){
  c.save();c.translate(x,y-12);
  const box=(color:string,x=0,y=0,w=36,h=24)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const dot=(color:string,x:number,y:number,r:number)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
  const poly=(color:string,points:number[])=>{
    c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.fillStyle=color;c.fill();
  };
  switch(name.toLowerCase()){
    case "pak":case "pakistan":
      box("#075733");box("#fff",0,0,9);dot("white",22,12,8);dot("#075733",25,10,7);
      poly("white",[26,4,27,7,30,7,28,9,29,12,26,10,23,12,24,9,22,7,25,7]);break;
    case "england":box("white");box("#d92538",15,0,5);box("#d92538",0,10,36,5);break;
    case "australia":case "new zealand":
      box("#123779");box("white",0,4,18,3);box("white",7,0,3,12);
      box("#ed4541",0,5,18,1);box("#ed4541",8,0,1,12);
      for(const [x,y] of [[24,8],[27,4],[32,10],[27,19]])dot(name==="Australia"?"white":"#ff675e",x,y,1.6);
      if(name==="Australia")dot("white",9,18,2.3);break;
    case "south africa":
      box("#e24036");box("#1f3784",0,12,36,12);
      poly("white",[0,0,8,0,20,7,36,7,36,17,20,17,8,24,0,24]);
      poly("#057a53",[0,0,5,0,19,9,36,9,36,15,19,15,5,24,0,24]);
      poly("#ffbc23",[0,3,14,12,0,21]);poly("#151515",[0,5,11,12,0,19]);break;
    case "afghanistan":box("#141414");box("#ce3831",12,0,12);box("#1b9960",24,0,12);dot("white",18,12,4);break;
    case "zimbabwe":
      box("#319746");box("#fbd239",0,4,36,16);box("#ec3731",0,7,36,10);box("black",0,10,36,4);
      poly("white",[0,0,15,12,0,24]);dot("#e14025",5,12,2.5);break;
    case "bangladesh":box("#087354");dot("#f3424d",16,12,8);break;
    default:
      box("#553148");c.fillStyle="white";c.font='600 15px "HD Sans"';c.textAlign="center";
      c.fillText(name==="West Indies"?"WI":name.slice(0,3).toUpperCase(),18,12,33);
  }
  c.restore();
}
const captain=(p:Player,t:Franchise)=>p.id===t.captainId?"C":p.id===t.viceCaptainId?"VC":"";
async function loadPhoto(url:string){
  if(!url || !(url.startsWith("/") && !url.startsWith("//") || url.startsWith("data:image/")))return null;
  const image=new Image();
  image.src=url;
  try{await image.decode();return image}catch{return null}
}

export async function downloadTeam(format:string,section:string,s:AuctionSettings,t:Franchise,players:Player[]){
  const money=leagueMoney(s);
  const file=code(t)+"-"+section.toLowerCase().replaceAll(" ","-");
  if(format!=="Picture"){
    const x=await import("xlsx");
    const safe=(value:string)=>/^[\s]*[=+@-]/.test(value)?"'"+value:value;
    const rows=[["Team","Owner","Auction","Player","Role","Country","Overseas","Uncapped","Signing","Price "+currency(s),"Leadership","Purse left "+currency(s)],
      ...players.map(p=>[teamName(t),safe(t.isClaimed?t.ownerName:""),safe(s.name),safe(p.name),p.primaryRole,safe(p.nationality),!!p.isOverseas,!!p.isUncapped,acquired(p),cost(p),captain(p,t),t.remainingPurse])];
    const book=x.utils.book_new();
    const sheet=x.utils.aoa_to_sheet(rows);
    sheet["!cols"]=rows[0].map(()=>({wch:23}));
    x.utils.book_append_sheet(book,sheet,section);
    x.writeFile(book,file+(format==="Excel"?".xlsx":".csv"));
    return;
  }

  const squad=section==="Squad";
  const xi=section==="Playing XI";
  const groups=squad?(["Batter","Wicketkeeper","All-Rounder","Bowler"] as const).map(role=>({
    title:role==="Wicketkeeper"?"KEEPERS":role.toUpperCase()+"S",rows:players.filter(p=>p.primaryRole===role)
  })).filter(g=>g.rows.length):[{title:"",rows:players}];
  const images=await Promise.all([loadPhoto(t.logo),...players.map(p=>loadPhoto(p.photoUrl))]);
  await Promise.all([document.fonts.load('700 64px "HD Barlow"'),document.fonts.load('600 28px "HD Sans"')]);
  const canvas=document.createElement("canvas");
  const step=squad?70:100;
  const height=Math.max(600,420+groups.filter(g=>g.title).length*62+players.length*step);
  canvas.width=1080;canvas.height=height;
  const ctx=canvas.getContext("2d")!;
  const [a,b]=palette[t.id]??[t.primaryColor,t.secondaryColor];
  const txt=(value:string,x:number,y:number,size:number,color="#fff",width=920,bold=false,right=false)=>{
    ctx.fillStyle=color;ctx.textAlign=right?"right":"left";ctx.textBaseline="middle";
    ctx.font=bold?'700 '+size+'px "HD Barlow",sans-serif':'600 '+size+'px "HD Sans",sans-serif';
    ctx.fillText(value,x,y,width);
  };
  const tile=(x:number,y:number,w:number,h:number,color:string,r=12)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  };
  const image=(img:HTMLImageElement|null,x:number,y:number,w:number,r:number)=>{
    tile(x-2,y-2,w+4,w+4,a,r+2);
    tile(x,y,w,w,"#0c1225dc",r);
    if(!img)return;
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,w,r);ctx.clip();
    const size=Math.min(w/img.width,w/img.height)*(r > w*.4 ? .76 : 1);
    ctx.drawImage(img,x+(w-size*img.width)/2,y+(w-size*img.height)/2,img.width*size,img.height*size);ctx.restore();
  };
  tile(0,0,1080,height,"#080b15",0);
  for(const [x,y,r,color] of [[80,150,760,a],[1080,height,690,b]] as const){
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color+"ae");gradient.addColorStop(1,color+"00");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,height);
  }
  ctx.fillStyle=a+"19";ctx.beginPath();ctx.moveTo(640,0);ctx.lineTo(860,0);ctx.lineTo(860-height*.31,height);ctx.lineTo(640-height*.31,height);ctx.fill();
  tile(0,0,690,14,a,0);tile(690,0,390,14,b,0);
  txt("HAMMERDOWN   /   MOCK AUCTION",1008,55,25,"#dce4fa",345,true,true);
  image(images[0],70,78,182,91);
  txt(section.toUpperCase(),280,105,30,"#ecffca",430,true);
  txt(teamName(t).toUpperCase(),280,162,74,"white",squad?730:535,true);
  txt(s.name+" · HBL PSL 2027",280,221,24,"#d5dff3",710);
  txt("OWNER    "+(t.isClaimed?t.ownerName:"Unassigned"),280,263,21,"#ecffdd",700);
  if(!squad){txt("REMAINING PURSE",1008,95,17,"#b9c6d9",190,false,true);txt(money(t.remainingPurse),1008,128,32,"#deff98",185,true,true)}
  let y=300;
  for(const group of groups){
    if(group.title){symbol(ctx,87,y+27,group.rows[0].primaryRole);txt(group.title+"    "+group.rows.length,116,y+27,28,"#f0e9fd",215,true);tile(340,y+27,662,1,a+"70",0);y+=62}
    for(const p of group.rows){
      const index=players.indexOf(p);
      const h=step-10;
      tile(72,y,936,h,"#ffffff10");
      if(squad)tile(76,y+10,4,h-20,a,2);
      image(images[index+1],88,y+9,h-18,12);
      const mid=y+h/2;
      const name=(xi?(index+1)+". ":"")+p.name+(p.isOverseas?" (OS)":"")+(p.isUncapped?" (U)":"");
      if(!squad)symbol(ctx,104+h,mid,p.primaryRole);
      country(ctx,(squad?90:126)+h,mid,p.nationality);
      txt(name,(squad?138:176)+h,mid,28,"white",squad?415:355);
      const tag=xi?captain(p,t)||p.primaryRole:acquired(p);
      tile(645,mid-17,156,34,a+"28",17);
      txt(tag,657,mid,19,"#f4ffd8",130);
      txt(p.additionalSigning?"DS":money(cost(p)),987,mid,30,"#e3ffac",170,true,true);
      y+=step;
    }
  }
  if(!players.length)txt("No players yet",72,360,25);
  tile(72,height-90,936,1,"#ffffff30",0);
  txt(players.length+" players · "+players.filter(p=>p.isOverseas).length+" overseas · "+players.filter(p=>p.isUncapped).length+" uncapped · "+money(players.reduce((n,p)=>n+cost(p),0)),72,height-50,20,"#bfcee4",640);
  txt("Made with Hammerdown",1008,height-50,21,"#eef3ff",260,false,true);
  const aLink=document.createElement("a");
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw Error("Could not render the team sheet.");
  const url=URL.createObjectURL(blob);
  aLink.download=file+".png";
  aLink.href=url;
  document.body.appendChild(aLink);
  aLink.click();
  aLink.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export async function downloadTrade(a:Franchise,b:Franchise,t:import("@/types/auction").TradeOffer,give:Player[],take:Player[],settings:AuctionSettings){
  const money=leagueMoney(settings);
  const canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=1080;
  const c=canvas.getContext("2d")!;
  c.fillStyle="#09101d";c.fillRect(0,0,1080,1080);
  c.textAlign="center";c.fillStyle="#ffd76c";c.font="italic bold 78px Arial";
  c.fillText("TRADE CONFIRMED",540,160);
  for(const i of [0,1]){
    const team=i?b:a;
    const x=288+i*504, items=i?give:take, player=items[0];
    const tone=palette[team.id]?.[0]||team.primaryColor;
    const fill=c.createLinearGradient(0,230,0,900);
    fill.addColorStop(0,tone);fill.addColorStop(1,"#101827");
    c.fillStyle=fill;c.beginPath();c.roundRect(x-230,230,460,650,32);c.fill();
    const badge=await loadPhoto(team.logo);if(badge)c.drawImage(badge,x-70,255,140,140);
    c.fillStyle="white";c.font="bold 36px Arial";
    if(items.length>1){
      const step=346/items.length;
      c.font="bold "+Math.min(36,step*.8)+"px Arial";
      items.forEach((p,j)=>c.fillText(p.name,x,440+j*step,410));
    } else {
      const image=player&&await loadPhoto(player.photoUrl);if(image)c.drawImage(image,x-148,404,296,296);
      c.fillText(player?.name||"Cash",x,750,410);
    }
    c.font="26px Arial";c.fillText(teamName(team),x,810,410)
  }
  c.fillText(t.offeredCash?money(t.offeredCash)+" to "+b.name:t.requestedCash?money(t.requestedCash)+" to "+a.name:"Player for player",540,952);
  c.fillText("Hammerdown",540,1020);
  const link=document.createElement("a");link.href=canvas.toDataURL();link.download="trade-"+t.id+".png";link.click();
}
