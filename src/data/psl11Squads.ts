export interface Psl11SquadPlayer {
  id: string;
  name: string;
  role: "Batter" | "Bowler" | "All-Rounder" | "Wicketkeeper";
  category: "Platinum" | "Diamond" | "Gold" | "Silver" | "Emerging" | "Supplementary";
  isOverseas: boolean;
  nationality: string;
  acquisitionType: "Retention" | "Auction Buy" | "Direct Overseas Signing" | "Player development";
  pricePKR: number;
  isOfficialCoreRetention: boolean;
  age: number;
  battingStyle: string;
  bowlingStyle: string;
  cricinfoUrl?: string;
  photoUrl?: string;
}

// PCB auction-day contracts. The Multan franchise was renamed in March.
export const ROSTER_SOURCE = "https://www.pcb.com.pk/press-release-detail/hbl-psl-makes-history-with-first-ever-player-auction-as-eight-franchise-rosters-completed.html";
// Maaz Sadaqat's amount was omitted in the release. See the Emerging retention at this source.
export const RETENTION_SOURCE = "https://trueleven.io/auction/2026/";
type Contract = [string, number, "R" | "B" | "D" | "P", Psl11SquadPlayer["role"], string?];
const contracts: Record<string, Contract[]> = {
  hhk: [
    ["Marnus Labuschagne", 58800000, "D", "Batter", "Australia"],
    ["Saim Ayub", 126000000, "R", "Batter"],
    ["Akif Javed", 19600000, "R", "Bowler"],
    ["Maaz Sadaqat", 35000000, "R", "Batter"],
    ["Usman Khan", 46200000, "R", "Wicketkeeper"],
    ["Mohammad Ali", 21500000, "B", "Bowler"],
    ["Kusal Perera", 31000000, "B", "Wicketkeeper", "Sri Lanka"],
    ["Muhammad Irfan Khan", 29000000, "B", "Batter"],
    ["Hassan Khan", 18500000, "B", "All-Rounder"],
    ["Shayan Jahangir", 6000000, "B", "Wicketkeeper", "United States"],
    ["Ottniel Baartman", 11000000, "B", "Bowler", "South Africa"],
    ["Hammad Azam", 6000000, "B", "All-Rounder", "United States"],
    ["Riley Meredith", 42000000, "B", "Bowler", "Australia"],
    ["Sharjeel Khan", 6000000, "B", "Batter"],
    ["Asif Mehmood", 6000000, "B", "Bowler"],
    ["Hunain Shah", 6000000, "B", "Bowler"],
    ["Rizwan Mehmood", 6000000, "B", "Batter"],
    ["Saad Ali", 6000000, "B", "Batter"],
    ["Tayyab Arif", 6000000, "B", "Batter"],
  ],
  iu: [
    ["Devon Conway", 63000000, "D", "Wicketkeeper", "New Zealand"],
    ["Shadab Khan", 70000000, "R", "All-Rounder"],
    ["Salman Irshad", 12000000, "R", "Bowler"],
    ["Andries Gous", 14000000, "R", "Wicketkeeper", "United States"],
    ["Faheem Ashraf", 85000000, "B", "All-Rounder"],
    ["Mehran Mumtaz", 12000000, "B", "Bowler"],
    ["Max Bryant", 19000000, "B", "Batter", "Australia"],
    ["Mark Chapman", 70000000, "B", "Batter", "New Zealand"],
    ["Mohammad Wasim Jnr", 41000000, "B", "Bowler"],
    ["Mir Hamza Sajjad", 7000000, "B", "Bowler"],
    ["Sameen Gul", 6000000, "B", "Bowler"],
    ["Sameer Minhas", 19000000, "B", "Batter"],
    ["Shamar Joseph", 11000000, "B", "Bowler", "West Indies"],
    ["Imad Wasim", 22000000, "B", "All-Rounder"],
    ["Richard Gleeson", 12000000, "B", "Bowler", "England"],
    ["Haider Ali", 15000000, "B", "Batter"],
    ["Mohammad Hasnain", 7750000, "B", "Bowler"],
    ["Dipendra Singh Airee", 6000000, "B", "All-Rounder", "Nepal"],
  ],
  kk: [
    ["Moeen Ali", 64400000, "D", "All-Rounder", "England"],
    ["Hasan Ali", 47600000, "R", "Bowler"],
    ["Mohammad Abbas Afridi", 30800000, "R", "Bowler"],
    ["Khushdil Shah", 33600000, "R", "All-Rounder"],
    ["Saad Baig", 6000000, "R", "Wicketkeeper"],
    ["David Warner", 79000000, "B", "Batter", "Australia"],
    ["Azam Khan", 32500000, "B", "Wicketkeeper"],
    ["Salman Ali Agha", 58500000, "B", "All-Rounder"],
    ["Shahid Aziz", 9250000, "B", "Bowler"],
    ["Mir Hamza", 24000000, "B", "Bowler"],
    ["Adam Zampa", 45000000, "B", "Bowler", "Australia"],
    ["Hamza Sohail", 6000000, "B", "Batter"],
    ["Aqib Ilyas", 6000000, "B", "All-Rounder", "Oman"],
    ["Khuzaima Bin Tanveer", 6000000, "B", "Bowler", "United Arab Emirates"],
    ["Johnson Charles", 20000000, "B", "Wicketkeeper", "West Indies"],
    ["Muhammad Waseem", 11000000, "B", "Batter", "United Arab Emirates"],
    ["Ihsanullah", 10500000, "B", "Bowler"],
    ["Rizwanullah", 6000000, "B", "Bowler"],
  ],
  lq: [
    ["Mustafizur Rahman", 64400000, "D", "Bowler", "Bangladesh"],
    ["Shaheen Shah Afridi", 70000000, "R", "Bowler"],
    ["Abdullah Shafique", 22000000, "R", "Batter"],
    ["Sikandar Raza", 28000000, "R", "All-Rounder", "Zimbabwe"],
    ["Mohammad Naeem", 7000000, "R", "Batter"],
    ["Haris Rauf", 76000000, "B", "Bowler"],
    ["Usama Mir", 35000000, "B", "Bowler"],
    ["Fakhar Zaman", 79500000, "B", "Batter"],
    ["Ubaid Shah", 27000000, "B", "Bowler"],
    ["Haseebullah", 11000000, "B", "Wicketkeeper"],
    ["Mohammad Farooq", 6000000, "B", "Bowler"],
    ["Dasun Shanaka", 7500000, "B", "All-Rounder", "Sri Lanka"],
    ["Parvez Hussain Emon", 6000000, "B", "Wicketkeeper", "Bangladesh"],
    ["Asif Ali", 6000000, "B", "Batter"],
    ["Hussain Talat", 7750000, "B", "All-Rounder"],
    ["Tayyab Tahir", 6000000, "B", "Batter"],
    ["Gudakesh Motie", 11000000, "B", "Bowler", "West Indies"],
  ],
  raw: [
    ["Mohammad Rizwan", 56000000, "R", "Wicketkeeper"],
    ["Sam Billings", 30800000, "R", "Wicketkeeper", "England"],
    ["Zaman Khan", 11200000, "R", "Bowler"],
    ["Yasir Khan", 6000000, "R", "Batter"],
    ["Naseem Shah", 86500000, "B", "Bowler"],
    ["Rishad Hossain", 30000000, "B", "Bowler", "Bangladesh"],
    ["Daryl Mitchell", 80500000, "B", "All-Rounder", "New Zealand"],
    ["Mohammad Amir", 54000000, "B", "Bowler"],
    ["Abdullah Fazal", 6750000, "B", "Batter"],
    ["Amad Butt", 8000000, "B", "All-Rounder"],
    ["Dian Forrestor", 6000000, "B", "All-Rounder", "South Africa"],
    ["Laurie Evans", 11000000, "B", "Batter", "England"],
    ["Asif Afridi", 24000000, "B", "Bowler"],
    ["Kamran Ghulam", 6500000, "B", "Batter"],
    ["Fawad Ali", 6000000, "B", "Bowler"],
    ["Mohammad Amir Khan", 6000000, "B", "Bowler"],
    ["Shahzaib Khan", 6000000, "B", "Batter"],
  ],
  pz: [
    ["Aaron Hardie", 63000000, "D", "All-Rounder", "Australia"],
    ["Babar Azam", 70000000, "R", "Batter"],
    ["Sufyan Moqim", 44800000, "R", "Bowler"],
    ["Abdul Samad", 28000000, "R", "Batter"],
    ["Ali Raza", 19600000, "R", "Bowler"],
    ["Aamir Jamal", 19000000, "B", "All-Rounder"],
    ["Khuram Shahzad", 27000000, "B", "Bowler"],
    ["Mohammad Haris", 22000000, "B", "Wicketkeeper"],
    ["Khalid Usman", 6000000, "B", "All-Rounder"],
    ["Abdul Subhan", 6250000, "B", "Bowler"],
    ["James Vince", 30000000, "B", "Batter", "England"],
    ["Michael Bracewell", 42000000, "B", "All-Rounder", "New Zealand"],
    ["Kusal Mendis", 42000000, "B", "Wicketkeeper", "Sri Lanka"],
    ["Iftikhar Ahmed", 18000000, "B", "All-Rounder"],
    ["Nahid Rana", 6000000, "B", "Bowler", "Bangladesh"],
    ["Mirza Tahir Baig", 6000000, "B", "Batter"],
    ["Kashif Ali", 6000000, "P", "Bowler"],
  ],
  qg: [
    ["Spencer Johnson", 56000000, "D", "Bowler", "Australia"],
    ["Abrar Ahmed", 70000000, "R", "Bowler"],
    ["Usman Tariq", 56000000, "R", "Bowler"],
    ["Hasan Nawaz", 39200000, "R", "Batter"],
    ["Shamyl Hussain", 8400000, "R", "Batter"],
    ["Rilee Rossouw", 55500000, "B", "Batter", "South Africa"],
    ["Faisal Akram", 12500000, "B", "Bowler"],
    ["Arafat Minhas", 11000000, "B", "All-Rounder"],
    ["Jahandad Khan", 25000000, "B", "All-Rounder"],
    ["Khawaja Mohammad Nafay", 65000000, "B", "Wicketkeeper"],
    ["Wasim Akram Jnr", 7750000, "B", "Bowler"],
    ["Khan Zaib", 6000000, "B", "Bowler"],
    ["Bismillah Khan", 6000000, "B", "Wicketkeeper"],
    ["Saqib Khan", 6000000, "B", "Bowler"],
    ["Brett Hampton", 6000000, "B", "All-Rounder", "New Zealand"],
    ["Sam Harper", 6000000, "B", "Wicketkeeper", "Australia"],
    ["Bevon Jacobs", 6000000, "B", "Batter", "New Zealand"],
    ["Saud Shakeel", 6500000, "B", "Batter"],
    ["Ben McDermott", 11000000, "B", "Wicketkeeper", "Australia"],
    ["Tom Curran", 42000000, "B", "All-Rounder", "England"],
  ],
  ms: [
    ["Steve Smith", 140000000, "D", "Batter", "Australia"],
    ["Mohammad Nawaz", 61600000, "R", "All-Rounder"],
    ["Mohammad Salman Mirza", 39200000, "R", "Bowler"],
    ["Ahmed Daniyal", 22400000, "R", "Bowler"],
    ["Saad Masood", 8400000, "R", "All-Rounder"],
    ["Jahanzaib Sultan", 6000000, "B", "Batter"],
    ["Sahibzada Farhan", 57000000, "B", "Wicketkeeper"],
    ["Ashton Turner", 42000000, "B", "All-Rounder", "Australia"],
    ["Peter Siddle", 25000000, "B", "Bowler", "Australia"],
    ["Tabraiz Shamsi", 22000000, "B", "Bowler", "South Africa"],
    ["Lachlan Shaw", 6000000, "B", "Wicketkeeper", "Australia"],
    ["Delano Potgieter", 6000000, "B", "All-Rounder", "South Africa"],
    ["Josh Phillippe", 23000000, "B", "Wicketkeeper", "Australia"],
    ["Shan Masood", 6500000, "B", "Batter"],
    ["Momin Qamar", 10750000, "B", "Bowler"],
    ["Muhammad Awais Zafar", 6000000, "B", "All-Rounder"],
  ],
};

// Categories and opening bids are mock settings, independent of historical contracts.
export const PSL_11_SQUADS: Record<string, Psl11SquadPlayer[]> = Object.fromEntries(
  Object.entries(contracts).map(([team, rows]) => [team, rows.map(([name, pricePKR, type, role, nationality = "Pakistan"], i) => ({
    id: "psl11-" + team + "-" + i, name, pricePKR, role, nationality,
    isOverseas: nationality !== "Pakistan", isOfficialCoreRetention: type === "R",
    acquisitionType: type === "R" ? "Retention" : type === "D" ? "Direct Overseas Signing" : type === "P" ? "Player development" : "Auction Buy",
    category: name === "Maaz Sadaqat" ? "Emerging" : "Supplementary",
    age: 0, battingStyle: "", bowlingStyle: "",
  } as Psl11SquadPlayer))])
);
