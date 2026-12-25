"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight, Check } from "lucide-react";
import { AccountBar } from "@/components/AccountBar";
import { SurfaceMotion } from "@/components/SurfaceMotion";
import {
  useMotionPreference,
  usePreference,
} from "@/components/HammerdownFrame";
import { stadiumSurface } from "@/lib/stadiumSurface";
import { useAuction } from "@/context/AuctionContext";
import { getSupabase, scoped, DEFAULT_ROOM_ID } from "@/lib/supabase";
import "../admin/admin.css";

function Password({
  label,
  current = false,
}: {
  label: string;
  current?: boolean;
}) {
  const [visible, toggle] = useState(false);
  return (
    <label className="ad-field">
      {label}
      <span className="hd-secret">
        <input
          name={label}
          type={visible ? "text" : "password"}
          required
          minLength={current ? 1 : 8}
          maxLength={128}
          autoComplete={current ? "current-password" : "new-password"}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export default function Account() {
  const app = useAuction(),
    router = useRouter();
  const [bright] = usePreference("hammerdown.bright", false),
    { moving } = useMotionPreference();
  const [problem, setProblem] = useState(false);
  const [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [saved, remember] = useState(""),
    [busy, setBusy] = useState(false),
    [message, notice] = useState(""),
    [status, report] = useState("");
  useEffect(() => {
    if (!app.authReady) return;
    if (app.role === "spectator") {
      router.replace("/#login");
      return;
    }
    const db = getSupabase();
    if (!db) return;
    let live = true;
    db.auth.getUser().then(async ({ data }) => {
      if (!live) return;
      if (!data.user) {
        setProblem(true);
        return;
      }
      const { data: row } = scoped && DEFAULT_ROOM_ID ? await db.from("hd_seats").select("display_name")
        .eq("room_id",DEFAULT_ROOM_ID).eq("user_id",data.user.id).single() : await db
        .from("psl_user_roles")
        .select("display_name")
        .eq("user_id", data.user.id)
        .single();
      if (live) {
        setEmail(data.user.email || "");
        remember(row?.display_name || "");
        setName(row?.display_name || "");
      }
    });
    return () => {
      live = false;
    };
  }, [app.authReady, app.role, router]);
  const home = () =>
    router.push(app.role === "admin" ? "/admin" : "/auction#squad");
  if (problem)
    return (
      <main className="hd ad ad-empty">
        <button onClick={() => location.reload()}>
          Connection lost · Retry
        </button>
      </main>
    );
  if (!email) return <main className="hd ad ad-empty">Opening account…</main>;
  return (
    <div
      className="hd ad"
      style={stadiumSurface(app.role === "team_owner" ? app.activeFranchise : undefined)}
      data-theme={bright ? "bright" : "dark"}
      data-motion={moving ? "on" : "off"}
    >
      <SurfaceMotion />
      <AccountBar />
      <main className="ad-main">
        <div className="hd-settings">
          <button className="ad-back" onClick={home}>
            ← Back to dashboard
          </button>
          <h1>Account</h1>
          <strong>{saved}</strong>
          <small>{email}</small>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !name.trim()) return;
              setBusy(true);
              try {
                const { error } = scoped && DEFAULT_ROOM_ID
                  ? await getSupabase()!.rpc("hd_private",{r:DEFAULT_ROOM_ID,op:"rename",payload:{name:name.trim()}})
                  : await getSupabase()!.rpc("psl_update_name", {
                  new_name: name.trim(),
                });
                if (error) throw error;
                remember(name.trim());
                setName(name.trim());
                app.renameProfile(name.trim());
                notice("Name saved.");
              } catch {
                notice("Unable to save your name. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2>Your name</h2>
            <label className="ad-field">
              Name
              <input
                autoComplete="name"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  notice("");
                }}
                required
              />
            </label>
            <div className="ad-wrap">
              <button
                className="ad-btn hd-save"
                disabled={busy || !name.trim() || name.trim() === saved}
              >
                Save name <Check />
              </button>
              <small role="status">{message}</small>
            </div>
          </form>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const form = e.currentTarget,
                values = new FormData(form),
                current = String(values.get("Current password")),
                password = String(values.get("New password"));
              if (password !== values.get("Confirm new password"))
                return report("The new passwords do not match.");
              if (password === current)
                return report("Choose a different password.");
              const db = getSupabase()!;
              setBusy(true);
              report("");
              try {
                const { error: verify } = await db.auth.signInWithPassword({
                  email,
                  password: current,
                });
                if (verify) return report(verify.message);
                const { error } = await db.auth.updateUser({ password });
                if (error) return report(error.message);
                form.reset();
                const others = await db.auth.signOut({ scope: "others" });
                report(
                  others.error
                    ? "Password saved. Could not confirm sign-out on other devices."
                    : "Password changed. Other sessions signed out.",
                );
              } catch {
                report(
                  "Connection interrupted. Check your account and try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2>Change password</h2>
            <Password label="Current password" current />
            <div className="hd-pair">
              <Password label="New password" />
              <Password label="Confirm new password" />
            </div>
            <small>8–128 characters</small>
            <div className="ad-wrap">
              <button className="ad-btn hd-save" disabled={busy}>
                Change password <ArrowRight />
              </button>
              <small>
                You stay signed in here. Other devices are signed out.
              </small>
            </div>
            <p role="status">{status}</p>
          </form>
        </div>
      </main>
    </div>
  );
}
