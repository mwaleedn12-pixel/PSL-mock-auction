import { parse } from "node-html-parser";
import type { PlayerStats } from "@/types/auction";

export function readProfile(html: string, name: string, country: string) {
  const doc = parse(html);
  const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  if (
    !country ||
    clean(doc.querySelector("h1")?.text ?? "") !== clean(name) ||
    !clean(doc.querySelector("title")?.text ?? "").startsWith(clean(name + " (" + country + ")"))
  )
    return null;

  const rows = doc.querySelectorAll("table").flatMap((table) => {
    const [header, ...body] = table
      .querySelectorAll("tr")
      .map((row) => row.querySelectorAll("th,td").map((cell) => cell.text.trim()));
    if (header?.[0] !== "Format" || header[1] !== "Matches") return [];
    // A separate T20I row is international only and must never be substituted.
    const row = body.find((cells) => cells[0] === "T20");
    if (!row || header.length !== row.length) return [];
    return [
      Object.fromEntries(
        header.map((key, i) => {
          const value = row[i].replace(/,/g, "");
          return [key, /^\d+(\.\d+)?$/.test(value) ? Number(value) : undefined];
        }),
      ) as Record<string, number | undefined>,
    ];
  });
  const batting = rows.find((row) => "BF" in row);
  const bowling = rows.find((row) => "Wkts" in row);
  if (batting && bowling && batting.Matches !== bowling.Matches) return null;
  const matches = batting?.Matches ?? bowling?.Matches;
  const stats: PlayerStats | undefined = matches
    ? {
        matches,
        runs: batting?.Runs,
        battingAverage: batting?.Avg,
        strikeRate: batting?.SR,
        hundreds: batting?.["100s"],
        fifties: batting?.["50s"],
        wickets: bowling?.Wkts,
        economyRate: bowling?.Econ,
        bowlingAverage: bowling?.Avg,
      }
    : undefined;
  const photo = doc
    .querySelectorAll("img.player-img")
    .find((img) => clean(img.getAttribute("alt") ?? "") === clean(name));
  const src = photo?.getAttribute("src") || photo?.getAttribute("data-src") || "";
  const photoUrl = /^https:\/\/img\.ipl\.com\/upload\/\d+\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(src)
    ? src
    : "";
  return stats || photoUrl ? { stats, photoUrl, statsType: "T20" } : null;
}
