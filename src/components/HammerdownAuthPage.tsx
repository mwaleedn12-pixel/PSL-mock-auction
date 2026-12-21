import React, { FormEventHandler } from "react";
import { HammerdownArtwork } from "@/components/HammerdownArtwork";
import { AlertCircle, ArrowRight, CheckCircle, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound, Zap } from "lucide-react";

export type HammerdownAuthMode = "login" | "signup" | "forgot";

type HammerdownAuthPageProps = {
  mode: HammerdownAuthMode;
  setMode: (mode: HammerdownAuthMode) => void;
  email: string;
  setEmail: (value: string) => void;
  name: string;
  setName: (value: string) => void;
  whatsapp: string;
  setWhatsapp: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  confirmPassword: string;
  setConfirmPassword: (value: string) => void;
  showPassword: boolean;
  setShowPassword: (value: boolean | ((previous: boolean) => boolean)) => void;
  showConfirmPassword: boolean;
  setShowConfirmPassword: (value: boolean | ((previous: boolean) => boolean)) => void;
  error: string | null;
  success: string | null;
  loading: boolean;
  offline: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onBack: () => void;
};

const inputClass = "w-full rounded-xl border border-[#2a3852] bg-[#0b1120] py-3 pl-10 pr-11 text-xs text-white outline-none transition placeholder:text-[#687791] focus:border-[#adc8ff] focus:ring-2 focus:ring-[#adc8ff]/10";
const iconClass = "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7786a1]";

export function HammerdownAuthPage(props: HammerdownAuthPageProps) {
  const {
    mode, setMode, email, setEmail, name, setName, whatsapp, setWhatsapp,
    password, setPassword, confirmPassword, setConfirmPassword,
    showPassword, setShowPassword, showConfirmPassword, setShowConfirmPassword,
    error, success, loading, offline, onSubmit, onBack,
  } = props;

  return (
    <div className="hammerdown-auth min-h-screen bg-[#080b14] text-[#eef2ff]">
      <header className="mx-auto flex max-w-[1390px] items-center justify-between border-b border-white/[0.08] px-5 py-4 sm:px-8 lg:px-10">
        <button onClick={onBack} className="inline-flex items-center gap-2.5 text-lg tracking-tight text-white" aria-label="Back to Hammerdown home">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#adc8ff] text-base font-black italic text-[#101a31]">H</span><span><strong className="font-black">Hammer</strong><span className="font-medium text-[#adc8ff]">down</span></span>
        </button>
        <div className="flex items-center gap-3"><span className="hidden text-[9px] font-black uppercase tracking-[0.22em] text-[#8c9bb8] sm:inline">The cricket auction platform</span><span className="rounded-full border border-[#293650] bg-[#121a29] px-3 py-1.5 text-[9px] font-bold text-[#c8d5f4]">Dark mode</span></div>
      </header>

      <main className="mx-auto grid min-h-[calc(100svh-66px)] max-w-[1390px] items-center gap-8 px-5 py-7 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:px-10">
        <section className="relative flex min-h-[590px] flex-col justify-center overflow-hidden lg:min-h-[720px]" aria-label="Hammerdown brand">
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(ellipse_at_50%_55%,rgba(53,88,166,.18),transparent_65%)]" />
          <div className="relative z-[1] text-center"><p className="text-[clamp(2.3rem,5vw,4rem)] font-black italic tracking-[-0.06em] text-white">// Bid for <span className="bg-gradient-to-r from-[#adc8ff] via-[#ffc0ad] to-[#b6c9ff] bg-clip-text text-transparent">glory</span></p><p className="mt-1 text-[9px] font-black uppercase tracking-[0.4em] text-[#9aaac9]">The sports auction arena</p></div>
          <HammerdownArtwork className="-my-5 max-w-[660px]" />
          <div className="relative z-[1] mt-1 flex items-center justify-between px-3 text-[8px] font-bold uppercase tracking-[0.18em] text-[#8592ad]"><span><span className="mr-2 text-[#ff8f79]">01</span>/ The beginning</span><span>Every great team starts with a pick. <span className="ml-1 text-[#ff8f79]">◉</span></span></div>
        </section>

        <section className="mx-auto w-full max-w-[440px] rounded-[24px] border border-[#2a3852] bg-gradient-to-b from-[#172134] to-[#111827] p-5 shadow-[0_28px_90px_rgba(0,0,0,.4)] sm:p-7 lg:p-8">
          <div className="mb-5 flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl border border-[#3a5284] bg-[#1c2b4b] text-[#b9ceff]"><Zap className="h-5 w-5" /></span><span className="text-[8px] font-black uppercase tracking-[0.22em] text-[#8392ad]">Your all-access pass</span></div>
          <p className="mb-2 text-[8px] font-black uppercase tracking-[0.22em] text-[#8193b8]">{mode === "signup" ? "New here?" : mode === "forgot" ? "Account recovery" : "Let’s get you in"}</p>
          <h1 className="text-[clamp(2rem,4vw,2.7rem)] font-semibold leading-none tracking-[-0.055em] text-[#f2f4fb]">{mode === "signup" ? "Sign up." : mode === "forgot" ? "Reset password." : "Welcome back."}</h1>
          <p className="mt-3 text-[11px] leading-5 text-[#a3aec4]">{mode === "signup" ? "Run your own auctions, or join an auction your league invited you to." : mode === "forgot" ? "We’ll send a secure password reset link to your account email." : "Your pavilion is waiting. Sign in to continue."}</p>

          {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-950/30 p-3 text-[11px] leading-5 text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />{error}</div>}
          {success && <div role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/30 p-3 text-[11px] leading-5 text-emerald-200"><CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />{success}</div>}

          <form onSubmit={onSubmit} className="mt-6 space-y-3.5">
            {mode === "signup" && <label className="block"><span className="mb-1.5 block text-[9px] font-bold text-[#b5bfd2]">Your name</span><span className="relative block"><UserRound className={iconClass} /><input type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} required placeholder="Your full name" className={inputClass} /></span></label>}
            <label className="block"><span className="mb-1.5 block text-[9px] font-bold text-[#b5bfd2]">Email address</span><span className="relative block"><Mail className={iconClass} /><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="you@example.com" className={inputClass} /></span></label>
            {mode === "signup" && <label className="block"><span className="mb-1.5 block text-[9px] font-bold text-[#b5bfd2]">WhatsApp <span className="text-[#7886a0]">(optional)</span></span><span className="relative block"><Phone className={iconClass} /><input type="tel" autoComplete="tel" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="+92 300 1234567" className={inputClass} /></span></label>}
            {mode !== "forgot" && <label className="block"><span className="mb-1.5 block text-[9px] font-bold text-[#b5bfd2]">Password {mode === "signup" && <span className="text-[#7886a0]">(10+ characters)</span>}</span><span className="relative block"><LockKeyhole className={iconClass} /><input type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={mode === "signup" ? 10 : undefined} required placeholder={mode === "signup" ? "At least 10 characters" : "Enter your password"} className={inputClass} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8795b0] hover:text-white">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>}
            {mode === "signup" && <label className="block"><span className="mb-1.5 block text-[9px] font-bold text-[#b5bfd2]">Confirm password</span><span className="relative block"><LockKeyhole className={iconClass} /><input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={10} required placeholder="The same password" className={inputClass} /><button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8795b0] hover:text-white">{showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>}
            {mode === "login" && <div className="flex justify-end"><button type="button" onClick={() => setMode("forgot")} className="text-[10px] font-bold text-[#b2caff] transition hover:text-white">Forgot password?</button></div>}
            {offline && <p className="text-[9px] leading-4 text-[#76839b]">Offline demo mode. Supabase is required for individual email accounts.</p>}
            <button type="submit" disabled={loading} className="mt-1 flex w-full items-center justify-between rounded-xl bg-[#adc8ff] px-4 py-3.5 text-xs font-black text-[#101a31] shadow-lg shadow-blue-400/10 transition hover:bg-[#c4d7ff] disabled:cursor-wait disabled:opacity-60"><span>{loading ? "Please wait…" : mode === "signup" ? "Sign up" : mode === "forgot" ? "Send reset link" : "Enter the pavilion"}</span><ArrowRight className="h-4 w-4" /></button>
          </form>

          {mode === "signup" && <p className="mt-3 text-[9px] leading-4 text-[#7e8ba4]">By signing up, you agree to the Terms of use and Privacy policy. Each auctioneer has an individual account. Email confirmation is required.</p>}
          <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4 text-[10px] text-[#8794ad]">
            {mode === "login" ? <><span>New to Hammerdown?</span><button type="button" onClick={() => setMode("signup")} className="inline-flex items-center gap-1.5 font-bold text-[#b7ccff] hover:text-white">Sign up <ArrowRight className="h-3 w-3" /></button></> : <><span>Already have an account?</span><button type="button" onClick={() => setMode("login")} className="inline-flex items-center gap-1.5 font-bold text-[#b7ccff] hover:text-white">Sign in <ArrowRight className="h-3 w-3" /></button></>}
          </div>
          {mode === "login" && <p className="mt-5 text-center text-[9px] text-[#7d8ba5]">Auctioneer access · Sign in with your individual account.</p>}
        </section>
      </main>
    </div>
  );
}
