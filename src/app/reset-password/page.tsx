"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { CheckCircle, KeyRound, LoaderCircle } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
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
    let active = true;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (active && (event === "PASSWORD_RECOVERY" || session)) setReady(Boolean(session));
    });
    client.auth.getSession().then(({ data: sessionData }) => {
      if (active) setReady(Boolean(sessionData.session));
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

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
    const client = getSupabase();
    if (!client) {
      setError("Password recovery is unavailable until Supabase is configured.");
      return;
    }
    setLoading(true);
    const { error: updateError } = await client.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    await client.auth.signOut();
    setSuccess(true);
    window.setTimeout(() => router.push("/"), 1800);
  };

  return (
    <main className="min-h-screen bg-[#060d14] flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-amber-500/30 bg-gradient-to-b from-amber-950/50 to-slate-950 p-7 sm:p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">Choose a new password</h1>
            <p className="text-xs text-slate-400">Auctioneer account recovery</p>
          </div>
        </div>

        {success ? (
          <div role="status" className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <p className="flex items-center gap-2 font-bold"><CheckCircle className="h-4 w-4" /> Password updated.</p>
            <p>You have been signed out. Return to the login page with your new password.</p>
          </div>
        ) : !ready ? (
          <div role="status" className="space-y-4 text-sm text-slate-300">
            {error ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p> : <p className="flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking your recovery link…</p>}
            <p className="text-xs leading-relaxed text-slate-500">Open this page from the password reset email. If the link expired, request another one from auctioneer login.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</p>}
            <label className="block text-xs font-bold text-slate-300">
              New password (10+ characters)
              <input type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none focus:border-amber-500" />
            </label>
            <label className="block text-xs font-bold text-slate-300">
              Confirm new password
              <input type="password" autoComplete="new-password" minLength={10} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none focus:border-amber-500" />
            </label>
            <button disabled={loading} type="submit" className="w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-black uppercase tracking-wide text-slate-950 hover:bg-amber-400 disabled:opacity-60">
              {loading ? "Updating password…" : "Save new password"}
            </button>
          </form>
        )}

        <Link href="/" className="mt-6 block text-center text-xs font-semibold text-slate-400 underline underline-offset-4 hover:text-white">Back to auctioneer login</Link>
      </section>
    </main>
  );
}
