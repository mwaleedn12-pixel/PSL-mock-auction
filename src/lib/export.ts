import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Franchise, Player, AuctionEventLog } from "@/types/auction";
import { formatPKR } from "./rules";

export function exportAuctionToExcel(
  franchises: Franchise[],
  players: Player[],
  eventLogs: AuctionEventLog[],
  auctionTitle: string = "PSL 12 Mock Auction Final Report"
) {
  const wb = XLSX.utils.book_new();

  // 1. Franchise Summary Sheet
  const franchiseData = franchises.map((f) => {
    const squad = players.filter((p) => p.soldToFranchiseId === f.id);
    const overseas = squad.filter((p) => p.isOverseas).length;
    const spent = f.initialPurse - f.remainingPurse;
    return {
      "Franchise": f.name,
      "Short Code": f.shortName,
      "Owner": f.ownerName,
      "Initial Purse (PKR)": f.initialPurse,
      "Remaining Purse (PKR)": f.remainingPurse,
      "Total Spent (PKR)": spent,
      "Squad Count": squad.length,
      "Overseas Count": overseas,
      "Remaining Purse (Formatted)": formatPKR(f.remainingPurse),
      "Total Spent (Formatted)": formatPKR(spent),
    };
  });
  const wsFranchises = XLSX.utils.json_to_sheet(franchiseData);
  XLSX.utils.book_append_sheet(wb, wsFranchises, "Franchise Summary");

  // 2. All Players Sheet
  const playerData = players.map((p) => {
    const franchise = franchises.find((f) => f.id === p.soldToFranchiseId);
    return {
      "Player ID": p.id,
      "Player Name": p.name,
      "Category": p.category,
      "Role": p.primaryRole,
      "Nationality": p.nationality,
      "Overseas": p.isOverseas ? "Yes" : "No",
      "Base Price (PKR)": p.basePrice,
      "Sold Price (PKR)": p.soldPrice || 0,
      "Status": p.status.toUpperCase(),
      "Sold To": franchise ? franchise.name : "N/A",
      "Base Price (Formatted)": formatPKR(p.basePrice),
      "Sold Price (Formatted)": p.soldPrice ? formatPKR(p.soldPrice) : "N/A",
    };
  });
  const wsPlayers = XLSX.utils.json_to_sheet(playerData);
  XLSX.utils.book_append_sheet(wb, wsPlayers, "All Players");

  // 3. Squads by Franchise Sheet
  const squadRows: Array<Record<string, string | number>> = [];
  franchises.forEach((f) => {
    const squad = players.filter((p) => p.soldToFranchiseId === f.id);
    squad.forEach((p, idx) => {
      squadRows.push({
        "Franchise": f.name,
        "No.": idx + 1,
        "Player Name": p.name,
        "Role": p.primaryRole,
        "Category": p.category,
        "Nationality": p.nationality,
        "Overseas": p.isOverseas ? "Yes" : "No",
        "Purchase Price": formatPKR(p.soldPrice || p.basePrice),
        "Is Retained/Direct": p.isRetained ? "Retained" : p.isDirectSigning ? "Direct Signing" : "Auction Buy"
      });
    });
  });
  const wsSquads = XLSX.utils.json_to_sheet(squadRows);
  XLSX.utils.book_append_sheet(wb, wsSquads, "Team Squads");

  // 4. Audit Log Sheet
  const logRows = eventLogs.map((log) => ({
    "Time": new Date(log.timestamp).toLocaleTimeString(),
    "Type": log.type.toUpperCase(),
    "Franchise": log.franchiseName || "-",
    "Player": log.playerName || "-",
    "Amount": log.amount ? formatPKR(log.amount) : "-",
    "Description": log.description,
  }));
  const wsLogs = XLSX.utils.json_to_sheet(logRows);
  XLSX.utils.book_append_sheet(wb, wsLogs, "Audit Log");

  // Write and trigger download
  XLSX.writeFile(wb, `${auctionTitle.replace(/\s+/g, "_")}.xlsx`);
}

export function exportAuctionToCSV(players: Player[], filename: string = "PSL12_Auction_Players.csv") {
  const headers = ["Player ID", "Name", "Category", "Role", "Nationality", "Overseas", "Base Price", "Sold Price", "Status", "Sold To"];
  const rows = players.map((p) => [
    p.id,
    `"${p.name}"`,
    p.category,
    p.primaryRole,
    p.nationality,
    p.isOverseas ? "Yes" : "No",
    p.basePrice,
    p.soldPrice || 0,
    p.status,
    `"${p.soldToFranchiseId || 'Unsold'}"`,
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function generateAuctionPDF(
  franchises: Franchise[],
  players: Player[],
  auctionTitle: string = "PSL 12 Automated Mock Auction Final Report"
) {
  const doc = new jsPDF();

  // Title
  doc.setFontSize(20);
  doc.setTextColor(16, 185, 129); // emerald green
  doc.text("PAKISTAN SUPER LEAGUE 12", 14, 20);

  doc.setFontSize(14);
  doc.setTextColor(40, 40, 40);
  doc.text("Official Mock Auction Summary & Final Squads", 14, 28);

  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 34);

  // Franchise Summary Table
  const franchiseRows = franchises.map((f) => {
    const squad = players.filter((p) => p.soldToFranchiseId === f.id);
    const spent = f.initialPurse - f.remainingPurse;
    return [
      f.name,
      f.ownerName,
      `${squad.length} (${squad.filter((p) => p.isOverseas).length} OS)`,
      formatPKR(spent),
      formatPKR(f.remainingPurse),
    ];
  });

  autoTable(doc, {
    startY: 40,
    head: [["Franchise", "Owner", "Squad (Overseas)", "Purse Spent", "Remaining Purse"]],
    body: franchiseRows,
    theme: "striped",
    headStyles: { fillColor: [16, 185, 129] },
  });

  // Top Buys Table
  const topBuys = [...players]
    .filter((p) => p.status === "sold" && p.soldPrice)
    .sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0))
    .slice(0, 8);

  const topBuyRows = topBuys.map((p, i) => {
    const team = franchises.find((f) => f.id === p.soldToFranchiseId)?.name || "Unknown";
    return [
      `#${i + 1} ${p.name}`,
      p.category,
      p.primaryRole,
      p.nationality,
      team,
      formatPKR(p.soldPrice || 0),
    ];
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100;

  doc.setFontSize(14);
  doc.setTextColor(40, 40, 40);
  doc.text("Top Auction Buys (Highest Value Players)", 14, finalY + 12);

  autoTable(doc, {
    startY: finalY + 16,
    head: [["Player", "Category", "Role", "Nationality", "Winning Franchise", "Final Price"]],
    body: topBuyRows,
    theme: "grid",
    headStyles: { fillColor: [245, 158, 11] }, // Gold
  });

  doc.save(`${auctionTitle.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Generate 1-Click WhatsApp Share Link for a Sold Player
 */
export function getWhatsAppShareUrl(
  playerName: string,
  franchiseName: string,
  soldPrice: number,
  category: string,
  rtmUsed?: boolean
): string {
  const priceFormatted = formatPKR(soldPrice);
  const text = encodeURIComponent(
    `🏏 *HBL PSL 12 Live Player Auction Announcement*\n\n` +
    `⭐ *${playerName}* (${category}) has been *SOLD* to *${franchiseName}*!\n` +
    `💰 Winning Bid: *${priceFormatted}*\n` +
    `⚡ Right to Match (RTM) Used: *${rtmUsed ? "YES" : "NO"}*\n\n` +
    `🔴 View live auction room: ${typeof window !== "undefined" ? window.location.origin + "/auction?role=spectator" : "https://psl-mock-auction.vercel.app/auction"}`
  );
  return `https://api.whatsapp.com/send?text=${text}`;
}

/**
 * Export all players with base price & sold price to CSV
 */
export function exportPlayersToCsv(players: Player[], franchises: Franchise[]) {
  const headers = ["Player ID", "Name", "Category", "Role", "Nationality", "Overseas", "Base Price", "Sold Price", "Status", "Team Sold To", "RTM Used"];
  const rows = players.map((p) => {
    const f = franchises.find((t) => t.id === p.soldToFranchiseId);
    return [
      p.id,
      `"${p.name.replace(/"/g, '""')}"`,
      p.category,
      p.primaryRole,
      p.nationality,
      p.isOverseas ? "Yes" : "No",
      p.basePrice,
      p.soldPrice || 0,
      p.status.toUpperCase(),
      `"${(f ? f.name : "N/A").replace(/"/g, '""')}"`,
      p.wasRtmUsed ? "Yes" : "No",
    ];
  });

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `PSL_12_Players_List_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Export the currently visible player pool to an Excel workbook.
 */
export function exportPlayersToExcel(players: Player[], franchises: Franchise[]) {
  const rows = players.map((player) => {
    const franchise = franchises.find((team) => team.id === player.soldToFranchiseId);
    return {
      "Player ID": player.id,
      Name: player.name,
      Role: player.primaryRole,
      Category: player.category,
      Nationality: player.nationality,
      Overseas: player.isOverseas ? "Yes" : "No",
      Uncapped: player.isUncapped ? "Yes" : "No",
      Age: player.age,
      "Batting Style": player.battingStyle || "",
      "Bowling Style": player.bowlingStyle || "",
      "Base Price (PKR)": player.basePrice,
      Status: player.status.toUpperCase(),
      Franchise: franchise?.name || "N/A",
      "Signed Price (PKR)": player.soldPrice || 0,
      "RTM Used": player.wasRtmUsed ? "Yes" : "No",
    };
  });
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Players");
  XLSX.writeFile(workbook, `PSL_12_Player_Pool_${Date.now()}.xlsx`);
}

/**
 * Export all team squads to CSV
 */
export function exportSquadsToCsv(franchises: Franchise[], players: Player[]) {
  const headers = ["Franchise", "Owner", "Remaining Purse", "Player No", "Player Name", "Category", "Role", "Nationality", "Overseas", "Price Paid", "Acquisition"];
  const rows: string[] = [];

  franchises.forEach((f) => {
    const squad = players.filter((p) => p.soldToFranchiseId === f.id);
    if (squad.length === 0) {
      rows.push([
        `"${f.name}"`,
        `"${f.ownerName || "Unassigned"}"`,
        f.remainingPurse,
        0,
        "No players acquired yet",
        "-",
        "-",
        "-",
        "-",
        0,
        "-",
      ].join(","));
    } else {
      squad.forEach((p, idx) => {
        rows.push([
          `"${f.name}"`,
          `"${f.ownerName || "Unassigned"}"`,
          f.remainingPurse,
          idx + 1,
          `"${p.name.replace(/"/g, '""')}"`,
          p.category,
          p.primaryRole,
          p.nationality,
          p.isOverseas ? "Yes" : "No",
          p.soldPrice || p.basePrice,
          p.isRetained ? "Retained" : p.isDirectSigning ? "Direct Signing" : "Auction Buy",
        ].join(","));
      });
    }
  });

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `PSL_12_Team_Squads_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Export a single franchise's grouped squad and confirmed Playing XI as a PDF. */
export async function exportFranchiseTeamSheetPDF(franchise: Franchise, players: Player[]) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const rgb = (value: string): [number, number, number] => {
    const normalized = value.replace("#", "");
    return [0, 2, 4].map((offset) => parseInt(normalized.slice(offset, offset + 2), 16)) as [number, number, number];
  };
  const primary = rgb(franchise.primaryColor);
  const secondary = rgb(franchise.secondaryColor);
  const squad = players.filter((player) => player.soldToFranchiseId === franchise.id);
  const xi = squad.filter((player) => franchise.playingXI?.includes(player.id));
  const overseas = squad.filter((player) => player.isOverseas).length;
  const spent = franchise.initialPurse - franchise.remainingPurse;

  doc.setFillColor(...primary);
  doc.rect(0, 0, 210, 48, "F");

  try {
    const logo = new window.Image();
    logo.src = franchise.logo?.endsWith(".png") ? franchise.logo : `/team-logos/${franchise.id}.png`;
    await logo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = logo.naturalWidth;
    canvas.height = logo.naturalHeight;
    const context = canvas.getContext("2d");
    context?.drawImage(logo, 0, 0);
    if (context) doc.addImage(canvas.toDataURL("image/png"), "PNG", 15, 10, 26, 26);
  } catch {
    // Keep the sheet readable if a logo asset is unavailable.
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("PSL MOCK AUCTION  |  OFFICIAL TEAM SHEET", 48, 15);
  doc.setFontSize(20);
  doc.text(franchise.name.toUpperCase(), 48, 25);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Owner: ${franchise.ownerName || "Unassigned"}`, 48, 32);
  doc.setFontSize(8);
  doc.text(`Squad ${squad.length}/${franchise.maxSquadSize}   •   Overseas ${overseas}/${franchise.maxOverseas}   •   Playing XI ${xi.length}/11`, 48, 40);

  const groups = [
    { role: "Batter", label: "BATTERS" },
    { role: "Wicketkeeper", label: "WICKETKEEPERS" },
    { role: "All-Rounder", label: "ALL-ROUNDERS" },
    { role: "Bowler", label: "BOWLERS" },
  ];
  const columnY = [54, 54];
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    const roster = squad.filter((player) => player.primaryRole === group.role);
    if (!roster.length) continue;
    const column = index % 2;
    const left = column === 0 ? 15 : 108;
    const body = roster.map((player) => {
      const tags = [
        player.isOverseas ? "OS" : "Local",
        player.isUnder23 && player.isUncapped ? "U23" : "",
        franchise.captainId === player.id ? "C" : "",
        franchise.viceCaptainId === player.id ? "VC" : "",
        franchise.playingXI?.includes(player.id) ? "XI" : "",
      ].filter(Boolean).join(" · ");
      return [`${player.name}\n${tags}`, formatPKR(player.soldPrice || player.basePrice)];
    });
    autoTable(doc, {
      startY: columnY[column],
      margin: { left, right: 15, bottom: 22 },
      tableWidth: 87,
      head: [[group.label, "PRICE"]],
      body,
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59], lineColor: [226, 232, 240], valign: "middle" },
      headStyles: { fillColor: primary, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
      columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 25, halign: "right" } },
    });
    columnY[column] = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || columnY[column] + 18;
    columnY[column] += 6;
  }

  if (!squad.length) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(10);
    doc.text("No players acquired yet", 15, 62);
  }

  const xiNames = xi.map((player, index) => {
    const roleMark = franchise.captainId === player.id ? " (C)" : franchise.viceCaptainId === player.id ? " (VC)" : "";
    return `${index + 1}. ${player.name}${roleMark}`;
  });
  let xiY = Math.max(...columnY) + 2;
  if (xiY > 255) {
    doc.addPage();
    xiY = 20;
  }
  doc.setTextColor(...primary);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("PLAYING XI", 15, xiY);
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const xiLines = doc.splitTextToSize(xiNames.length ? xiNames.join("    •    ") : "Playing XI not selected yet", 180);
  doc.text(xiLines, 15, xiY + 6);
  const statsY = Math.min(278, xiY + 8 + xiLines.length * 5);
  doc.setDrawColor(...secondary);
  doc.line(15, statsY, 195, statsY);
  doc.setFontSize(8);
  doc.text(`Purse spent: ${formatPKR(spent)}     |     Purse remaining: ${formatPKR(franchise.remainingPurse)}     |     Overseas in squad: ${overseas}`, 15, statsY + 6);
  doc.save(`${franchise.shortName}_Team_Sheet.pdf`);
}


