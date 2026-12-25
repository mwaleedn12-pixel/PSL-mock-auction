import { currency } from "@/data/ipl";
import type { AuctionSettings, Franchise, Player } from "@/types/auction";
import { acquired, cost, teamName } from "../admin/model";

type Result = {team:Franchise; squad:Player[]; spent:number};

export function reportTables(settings:AuctionSettings,teams:Result[]){
  const unit=currency(settings);
  const ranking=teams.map(({team,squad,spent},index)=>[
    index+1,teamName(team),squad.length,squad.filter(p=>p.isOverseas).length,spent,team.remainingPurse,
  ]);
  const squads=teams.flatMap(({team,squad})=>squad.map(p=>[
    teamName(team),p.name,p.primaryRole,p.nationality,acquired(p),cost(p),
  ]));
  return [
    {name:"Standings",columns:["Rank","Franchise","Players","Overseas","Auction spend ("+unit+")","Purse left ("+unit+")"],rows:ranking},
    {name:"Squads",columns:["Franchise","Player","Role","Country","Signing","Price ("+unit+")"],rows:squads},
  ];
}

export async function downloadResults(format:"PDF"|"Excel",settings:AuctionSettings,teams:Result[]){
  const tables=reportTables(settings,teams);
  const filename="Hammerdown-"+settings.name.replace(/[^a-z0-9_-]+/gi,"-").slice(0,60);
  if(format==="Excel"){
    const x=await import("xlsx");
    const workbook=x.utils.book_new();
    for(const table of tables){
      const sheet=x.utils.aoa_to_sheet([table.columns,...table.rows]);
      sheet["!cols"]=table.columns.map((c,i)=>({wch:Math.min(46,Math.max(c.length,...table.rows.map(row=>String(row[i]).length))+3)}));
      x.utils.book_append_sheet(workbook,sheet,table.name);
    }
    x.writeFile(workbook,filename+".xlsx");
    return;
  }
  const [{jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);
  const pdf=new jsPDF({orientation:"landscape"});
  tables.forEach((table,index)=>{
    if(index)pdf.addPage();
    autoTable(pdf,{
      head:[table.columns],
      body:table.rows.map(row=>row.map(value=>typeof value==="number"?value.toLocaleString("en-US"):value)),
      margin:{top:31,bottom:18},theme:"striped",headStyles:{fillColor:[24,65,87]},
      styles:{fontSize:10,cellPadding:3},
      willDrawPage:()=>{
        pdf.setTextColor(26,48,82).setFontSize(17);
        pdf.text(settings.name+"  /  "+table.name,14,18,{maxWidth:265});
      },
      didDrawPage:()=>{
        pdf.setFontSize(9).setTextColor(77,94,121);
        pdf.text("Hammerdown   /   Final results                                      "+pdf.getNumberOfPages(),14,202);
      }
    });
  });
  pdf.save(filename+".pdf");
}
