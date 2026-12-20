// Browser-only practice room. These values never authorize shared database actions.
const hostKey = "psl.demo.host";
const inviteKey = (team: string) => "psl.demo.invite." + team;
const hex = (data: Uint8Array) => Array.from(data, (byte) => byte.toString(16).padStart(2, "0")).join("");
const randomCode = () => hex(crypto.getRandomValues(new Uint8Array(18))).toUpperCase();

export function hasDemoHost() {
  return Boolean(localStorage.getItem(hostKey));
}
export async function demoLogin(email: string, password: string, signup: boolean) {
  const stored = localStorage.getItem(hostKey);
  if (signup && stored) return "An admin already exists in this browser. Use Admin login.";
  if (!signup && !stored) return "Create a demo admin first.";
  const profile = stored ? JSON.parse(stored) : { email: email.trim().toLowerCase(), salt: randomCode() };
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const digest = hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(profile.salt), iterations: 600000 },
        key,
        256,
      ),
    ),
  );
  if (signup) {
    if (hasDemoHost()) return "An admin already exists in this browser.";
    localStorage.setItem(hostKey, JSON.stringify({ ...profile, digest }));
  } else if (profile.email !== email.trim().toLowerCase() || profile.digest !== digest)
    return "Incorrect email or password.";
  return "";
}
export function makeDemoInvite(team: string) {
  const code = randomCode();
  localStorage.setItem(inviteKey(team), JSON.stringify({ code, expires: Date.now() + 72 * 3600000 }));
  return code;
}
export function redeemDemoInvite(team: string, code: string) {
  const key = inviteKey(team);
  const invite = JSON.parse(localStorage.getItem(key) || "null");
  if (!invite || invite.expires <= Date.now() || invite.code !== code) return false;
  localStorage.removeItem(key);
  return true;
}
