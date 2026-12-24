import { type FormEventHandler, type InputHTMLAttributes, useState } from "react";
import { InfoLink } from "./HammerdownFrame";
import { HammerdownArtwork } from "@/components/HammerdownArtwork";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound, Zap, Ticket, Radio, type LucideIcon } from "lucide-react";

export type HammerdownAuthMode = "login" | "signup" | "forgot";

type HammerdownAuthPageProps = {
  invitedTeam?:string;
  onBack?:()=>void;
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
  error: string | null;
  success: string | null;
  loading: boolean;
  offline: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
};

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  icon: LucideIcon;
  label: string;
  onValue: (value: string) => void;
};

function Field({ icon: Icon, label, onValue, ...input }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const secret = input.type === "password";
  return (
    <div className="hd-field">
      <label htmlFor={input.id}>{label}{!input.required && <span> (optional)</span>}</label>
      <div>
        <Icon size={18} strokeWidth={1.6} />
        <input {...input} type={secret && visible ? "text" : input.type} onChange={e => onValue(e.target.value)} />
        {secret && (
          <button type="button" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
            onClick={() => setVisible(value => !value)}>
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
}

export function HammerdownAuthPage(props: HammerdownAuthPageProps) {
  const { mode, setMode, loading, error, success, offline, onSubmit } = props;
  const signup = mode === "signup";
  const login = mode === "login";
  return (
    <main className="hd-layout" data-access={mode}>
      <section className="hd-story" aria-label="Hammerdown cricket auctions">
        <p className="hd-tagline">Build your <span>XI</span></p>
        <p className="hd-sports">HAMMERDOWN CRICKET AUCTIONS</p>
        <div className="hd-story-art"><HammerdownArtwork /></div>
        <div className="hd-chapter">
          <span>01 <small>/ THE BEGINNING</small></span>
          <span>One squad. Eleven places. Your call.
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r="7" stroke="currentColor" fill="none" />
              <path d="M4 4Q12 6 13 14M6 3Q14 6 14 13" stroke="currentColor" fill="none" />
            </svg>
          </span>
        </div>
      </section>

      <section className="hd-access" aria-labelledby="hd-title">
        <div key={mode} className="hd-card">
          <button className="hp-access-back" type="button" disabled={loading}
            onClick={()=>login || props.invitedTeam && signup ? props.onBack?.() : setMode("login")}>
            ← Back to {props.invitedTeam && (signup||login)?"invitation":login?"home":"sign in"}
          </button>
          <div className="hd-pass"><span><Zap size={19} strokeWidth={1.8} /></span>
            {signup ? "CREATE ACCOUNT" : login ? "ACCOUNT ACCESS" : "ACCOUNT RECOVERY"}
          </div>
          <h1 id="hd-title">{props.invitedTeam && mode !== "forgot" ? "Own "+props.invitedTeam : signup ? "Sign up" : login ? "Welcome back" : "Reset password"}<span>.</span></h1>
          <p className="hd-description">{props.invitedTeam && mode !== "forgot" ? "Use your private invitation to join the auction.":signup ? "Create a league, join a team by invitation or follow live bids."
            : login ? "Sign in to manage your squad or host an auction."
            : "Enter your email address and we’ll send you a one-time code."}</p>
          {error && <div role="alert" className="hd-message"><AlertCircle size={16} />{error}</div>}
          {success && <div role="status" className="hd-message"><CheckCircle size={16} />{success}</div>}
          <form onSubmit={onSubmit}>
            {signup && <Field id="hd-name" icon={UserRound} label="Your name" autoComplete="name" type="text" required
              value={props.name} onValue={props.setName} minLength={2} placeholder="Your full name" />}
            <Field id="hd-email" icon={Mail} label="Email address" type="email" required autoComplete="email"
              value={props.email} onValue={props.setEmail} placeholder="you@example.com" />
            {signup && !props.invitedTeam && <Field id="hd-tel" icon={Phone} label="WhatsApp" type="tel" autoComplete="tel"
              value={props.whatsapp} onValue={props.setWhatsapp} placeholder="+92 300 1234567" />}
            {(login || signup) && <Field id="hd-password" icon={LockKeyhole} label="Password" type="password" required
              value={props.password} onValue={props.setPassword} minLength={signup ? 10 : undefined}
              placeholder={signup ? "At least 10 characters" : "Enter your password"}
              autoComplete={signup ? "new-password" : "current-password"} />}
            {signup && <Field id="hd-confirm" icon={LockKeyhole} label="Confirm password" type="password" required
              value={props.confirmPassword} onValue={props.setConfirmPassword} minLength={10} autoComplete="new-password" placeholder="The same password" />}
            {login && <div className="hd-forgot"><button type="button" onClick={() => setMode("forgot")} disabled={loading}>Forgot password?</button></div>}
            {offline && <p className="hd-description">Email accounts are unavailable in offline mode.</p>}
            <button className="hd-cta" type="submit" disabled={loading}>
              {loading ? "Please wait…" : props.invitedTeam && signup ? "Join team" : signup ? "Sign up" : login ? "Sign in to Hammerdown" : "Send reset code"} <ArrowRight size={20} />
            </button>
          </form>
          {signup && <div className="hd-agree">By signing up you agree to the <InfoLink type="Terms">Terms of use</InfoLink> and the <InfoLink type="Privacy">Privacy policy</InfoLink>. Hammerdown is free.</div>}
          <div className="hd-links">
            <span>{login ? "New to Hammerdown?" : "Already have an account?"}</span>
            <button disabled={loading} onClick={() => setMode(login ? "signup" : "login")}>
              {login ? "Sign up" : "Sign in"} <ArrowRight size={14} />
            </button>
          </div>
          {login && !props.invitedTeam && (
            <nav className="hd-entry" aria-label="Auction access">
              <Link href="/join" prefetch={false}><Ticket size={19} /><span>Join a team<small>Paste invitation</small></span></Link>
              <a href="/auction?role=spectator"><Radio size={19} /><span>Watch live<small>Link or code</small></span></a>
            </nav>
          )}
        </div>
      </section>
    </main>
  );
}
