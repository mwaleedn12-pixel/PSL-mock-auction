export const iplClubs = [
  ["CSK", "Chennai Super Kings", "#ffdb35", "#128cff"],
  ["DC", "Delhi Capitals", "#3483ee", "#ef3540"],
  ["GT", "Gujarat Titans", "#193e74", "#f4bc6a"],
  ["KKR", "Kolkata Knight Riders", "#7745cf", "#efbf57"],
  ["LSG", "Lucknow Super Giants", "#2abef1", "#ff842c"],
  ["MI", "Mumbai Indians", "#2086e6", "#dfb047"],
  ["PBKS", "Punjab Kings", "#f33345", "#cdd3e0"],
  ["RR", "Rajasthan Royals", "#ff69af", "#3656cf"],
  ["RCB", "Royal Challengers Bengaluru", "#f0243b", "#18294c"],
  ["SRH", "Sunrisers Hyderabad", "#ff7735", "#161628"],
] as const;
export const iplPalette: Record<string, [string, string]> = Object.fromEntries(
  iplClubs.map(([id, , a, b]) => [id.toLowerCase(), [a, b]]),
);
