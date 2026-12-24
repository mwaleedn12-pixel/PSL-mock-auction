import type { CSSProperties } from "react";
import { palette } from "@/data/initialFranchises";
import { iplPalette } from "@/data/iplColors";
import type { Player } from "@/types/auction";

// Cricket sides use their own flags, including England and Scotland.
const nations: Record<string, [string, string, string, string?]> = {
  "belgium": ["be","#171926","#ffe154","#ef3340"],
  "italy": ["it","#008c54","#ffffff","#e53744"],
  "malawi": ["mw","#161916","#e72d3b","#00a747"],
  "rwanda": ["rw","#00a1de","#fad201","#20603d"],
  "malaysia": ["my", "#153d88", "#e62636", "#ffce25"],
  "pakistan": ["pk", "#05965a", "#ffffff"],
  "australia": ["au", "#2354ba", "#ee304a", "#ffffff"],
  "england": ["gb-eng", "#e52a42", "#ffffff"],
  "united states": ["us", "#e23c53", "#304882", "#ffffff"],
  "west indies": ["wi", "#ae254d", "#ffce46", "#77c9ef"],
  "sri lanka": ["lk", "#b3214b", "#ffbf2d", "#008669"],
  "netherlands": ["nl", "#eb3346", "#224b9f", "#ffffff"],
  "new zealand": ["nz", "#194d9f", "#e8314a", "#ffffff"],
  "zimbabwe": ["zw", "#079849", "#ed303d", "#ffcd2e"],
  "south africa": ["za", "#09965b", "#255db4", "#ffbd25"],
  "nepal": ["np", "#dc143c", "#2048a5", "#ffffff"],
  "afghanistan": ["af", "#14954d", "#de313c", "#101614"],
  "scotland": ["gb-sct", "#1477ce", "#ffffff"],
  "united arab emirates": ["ae", "#07965a", "#ef3340", "#ffffff"],
  "bangladesh": ["bd", "#008565", "#ff3049"],
  "ireland": ["ie", "#009966", "#ff892e", "#ffffff"],
  "oman": ["om", "#e83038", "#128b46", "#ffffff"],
  "namibia": ["na", "#1357b1", "#eb3140", "#f7c932"],
  "canada": ["ca", "#eb1d30", "#ffffff"],
  "india": ["in", "#ff922f", "#169452", "#ffffff"],
  "kenya": ["ke", "#bb1833", "#118842", "#161916"],
  "uganda": ["ug", "#ffcc17", "#ea3432", "#161916"],
  "hong kong": ["hk", "#e73134", "#ffffff"],
};
const aliases: Record<string, string> = {
  usa: "united states", uae: "united arab emirates", pak: "pakistan",
  nz: "new zealand", wi: "west indies", sa: "south africa", eng: "england",
};
function country(name: string) {
  const key = name.trim().toLowerCase();
  return nations[aliases[key] || key];
}

export function CountryFlag({ player }: { player: Player }) {
  const nation = country(player.nationality);
  if (!nation) return null;
  return <span className="country-flag" data-flag={nation[0]} role="img"
    title={player.nationality} aria-label={player.nationality} />;
}

export function playerColors(player: Player): CSSProperties {
  const nation = country(player.nationality);
  const team = player.soldToFranchiseId && (palette[player.soldToFranchiseId] || iplPalette[player.soldToFranchiseId]);
  const [tone, second, middle] = team || (player.isUncapped && !player.isOverseas
    ? ["#82db41", "#ffffff"]
    : nation ? nation.slice(1) : ["#80b3eb", "#ffffff"]);
  return {
    "--tone": tone,
    "--role": tone,
    "--second": second,
    "--middle": middle || second,
  } as CSSProperties;
}
