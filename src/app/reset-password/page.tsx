"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stadiumSurface } from "@/lib/stadiumSurface";
import { createRecoveryClient, getSupabase } from "@/lib/supabase";
import { CheckCircle, KeyRound, LoaderCircle } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const recovery = useRef<ReturnType<typeof createRecoveryClient>>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [retryIn, setRetryIn] = useState(60);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const client = getSupabase();
    if (!client) {
      setError("Password recovery is unavailable until Supabase is configured.");
      return;
    }
    if (new URLSearchParams(location.search).has("otp")) {
      const address = sessionStorage.getItem("recoveryEmail");
      if (address) {
        recovery.current = createRecoveryClient();
        setEmail(address);
      }
      else setError("Request a new code from the sign-in screen.");
      return;
    }
    let active = true;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY" || event === "SIGNED_OUT") {
        setReady(Boolean(session));
        setError(session ? null : "This reset link is missing or has expired. Request a new code to continue.");
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!email || ready || !retryIn) return;
    const timer = setTimeout(() => setRetryIn(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [email, ready, retryIn]);

  async function handleCode(resend: boolean) {
    const client = recovery.current;
    if (loading || !client || (resend && retryIn)) return;
    setLoading(true);
    setError(null);
    setNotice("");
    try {
      if (resend) {
        const { error } = await client.auth.resetPasswordForEmail(email);
        if (error) return setError(error.message);
        setRetryIn(60);
        setCode("");
        setNotice("Check your inbox for the latest code.");
        return;
      }
      const { data, error } = await client.auth.verifyOtp({ type: "recovery", email, token: code });
      if (error || !data.session) {
        setError("That code is invalid or expired. Try the latest code or request a new one.");
        return;
      }
      setCode("");
      sessionStorage.removeItem("recoveryEmail");
      setReady(true);
    } catch {
      setError("Can't reach the recovery service. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError("Use a password with at least 10 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    const client = email ? recovery.current : getSupabase();
    if (!client) {
      setError("Password recovery is unavailable until Supabase is configured.");
      return;
    }
    setLoading(true);
    try {
      if (email) {
        const { data } = await client.auth.getSession();
        if (data.session?.user.email?.toLowerCase() !== email.toLowerCase()) {
          setReady(false);
          setError("Your session changed. Please request another code.");
          return;
        }
      }
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      await client.auth.signOut({ scope: "local" });
      setSuccess(true);
      window.setTimeout(() => router.replace("/"), 1800);
    } catch {
      setError("The password update could not be verified. Check your connection and try signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={stadiumSurface()} className="hammerdown-auth flex min-h-screen items-center justify-center bg-[#080b14] px-4 py-10">
      <section className="w-full max-w-md rounded-[24px] border border-[#2a3852] bg-gradient-to-b from-[#172134] to-[#111827] p-7 shadow-[0_28px_90px_rgba(0,0,0,.4)] sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#3a5284] bg-[#1c2b4b] text-[#b9ceff]">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">{email && !ready ? "Check your inbox" : "Choose a new password"}</h1>
            <p className="text-xs text-slate-400">Hammerdown account recovery</p>
          </div>
        </div>

        {success ? (
          <div role="status" className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <p className="flex items-center gap-2 font-bold"><CheckCircle className="h-4 w-4" /> Password updated.</p>
            <p>You have been signed out. Return to the login page with your new password.</p>
          </div>
        ) : email && !ready ? (
          <form className="space-y-4 text-sm text-slate-200" onSubmit={event => { event.preventDefault(); void handleCode(false); }}>
            <p className="break-words">If an account exists for <strong>{email}</strong>, we sent a one-time code. Check your spam folder too.</p>
            <label className="block font-bold">
              Email code
              <input required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}"
                value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 10))}
                className="mt-2 w-full rounded-xl border border-[#425777] bg-[#0b1120] px-4 py-3 text-center text-xl tracking-[0.25em] text-white" />
            </label>
            {error && <p role="alert" className="text-red-300">{error}</p>}
            {notice && <p role="status" className="text-emerald-200">{notice}</p>}
            <button type="submit" disabled={loading || code.length < 6} className="w-full rounded-xl bg-[#adc8ff] px-4 py-3 font-bold text-[#101a31] disabled:opacity-60">Verify code</button>
            <button type="button" disabled={loading || retryIn > 0} onClick={() => void handleCode(true)} className="w-full text-[#adc8ff] disabled:text-slate-400">
              {retryIn ? "Resend code in " + retryIn + "s" : "Resend code"}
            </button>
          </form>
        ) : !ready ? (
          <div role="status" className="space-y-4 text-sm text-slate-300">
            {error ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p> : <p className="flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking your recovery link…</p>}
            {error && <Link className="underline" href="/#forgot">Request another reset code</Link>}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</p>}
            <label className="block text-xs font-bold text-slate-300">
              New password (10+ characters)
              <input type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#2a3852] bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-[#adc8ff]" />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Confirm new password
              <input type="password" autoComplete="new-password" minLength={10} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-[#2a3852] bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-[#adc8ff]" />
            </label>
            <button disabled={loading} type="submit" className="w-full rounded-xl bg-[#adc8ff] px-4 py-3 text-sm font-black uppercase tracking-wide text-[#101a31] hover:bg-[#c4d7ff] disabled:opacity-60">
              {loading ? "Updating password…" : "Save new password"}
            </button>
          </form>
        )}

        <Link href="/" className="mt-6 block text-center text-xs font-semibold text-[#b7ccff] underline underline-offset-4 hover:text-white">Back to sign in</Link>
      </section>
    </main>
  );
}
