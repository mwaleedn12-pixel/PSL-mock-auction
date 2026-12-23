import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

export const runtime = "nodejs";

const signupWindow = 10 * 60 * 1000;
const deliveries = new Map<string, number>();
const status = (code: number) => new Response(null, { status: code });

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return status(401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const user = process.env.HAMMERDOWN_MAIL_USER;
  const pass = process.env.HAMMERDOWN_MAIL_PASSWORD;
  if (!url || !key || !user || !pass) return status(503);

  // Accept neither a recipient nor message content from the browser.
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user: account }, error } = await client.auth.getUser(token);
  if (error || !account?.email || !account.email_confirmed_at) return status(401);
  const expires = Date.parse(account.created_at) + signupWindow;
  if (!(expires > Date.now())) return status(403);
  for (const [id, deadline] of Array.from(deliveries)) {
    if (deadline <= Date.now()) deliveries.delete(id);
  }
  if (deliveries.has(account.id)) return status(204);
  deliveries.set(account.id, expires);

  const intro = account.user_metadata.account_type === "team_owner"
    ? "Open your franchise invitation to claim your team. Scout the player pool, build your wishlist and pick your Playing XI."
    : "Start by creating an auction. Set the purse, choose your players and invite your franchise owners to the room.";
  const mailer = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 10000, socketTimeout: 15000,
  });
  try {
    await mailer.sendMail({
      from: { name: "Hammerdown", address: user },
      to: { name: "", address: account.email },
      subject: "Welcome to Hammerdown — your auction starts here",
      text: "Welcome to Hammerdown! Your account is ready. " + intro + "\n\nQuestions? Reply to this email.\nTeam Hammerdown",
      html: `<div style="background:#edf2fa;padding:24px;font:16px/1.6 Arial,sans-serif;color:#17263f">
        <div style="max-width:480px;margin:auto;background:white;border-radius:18px;overflow:hidden">
        <div style="padding:24px 28px;background:#132443;color:#c4deff;font-weight:bold;letter-spacing:2px">HAMMERDOWN
          <h1 style="color:white;font-size:26px;line-height:1.25;letter-spacing:0;margin-bottom:0">Welcome to the pavilion!</h1>
        </div>
        <div style="height:5px;background:#7adeae;background-image:linear-gradient(90deg,#ef3340,#ffbf25,#a3ef24,#00b981,#58bfff,#9558ea)"></div>
        <div style="padding:8px 28px 24px">
          <p><strong>Your account is ready.</strong></p><p>${intro}</p>
          <p>Need a hand? Reply to this email and we'll help you get started.</p>
          <p style="color:#53637b">See you in the auction room,<br><strong>Team Hammerdown</strong></p>
        </div></div></div>`,
    });
    return status(204);
  } catch {
    deliveries.delete(account.id);
    return status(502);
  }
}
