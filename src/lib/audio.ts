// Browser Web Audio API synthesizer for auction sound effects

// Leave time for the bidder's name on the shortest lots.
export function closingCall(seconds:number,duration:number){
  if(seconds<=0 || seconds>=duration)return "";
  if(seconds<= (duration<=5?1:2))return "Going twice";
  return seconds<=Math.min(5,duration-2)?"Going once":"";
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private voiceEnabled: boolean = true;
  private speechQueue: string[] = [];
  private anthemUntil = 0;

  public silenceForAnthem(expiresAt: number) {
    this.anthemUntil = expiresAt;
    this.cancelSpeech();
  }

  public endAnthem() {
    this.anthemUntil = 0;
  }

  private canSpeak() {
    return this.voiceEnabled && Date.now() >= this.anthemUntil &&
      (typeof document === "undefined" || !document.hidden);
  }
  private isSpeaking = false;
  private calling = false;
  private lastCall = "";
  private rotations = new Map<string, number[]>();

  private listeners = new Set<() => void>();
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  public unlock() {
    if (this.enabled) {
      try {
        this.initCtx();
      } catch {
        /* Sound is optional. */
      }
    }
  }

  private initCtx() {
    if (typeof window === "undefined") return;
    if (!this.ctx || this.ctx.state==="closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state !== "running") {
      void this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    this.listeners.forEach((fn) => fn());
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVoiceEnabled(val: boolean) {
    this.voiceEnabled = val;
    this.listeners.forEach((fn) => fn());
    if (!val) this.cancelSpeech();
  }

  public cancelSpeech() {
      this.calling=false;
      this.speechId++;
      this.speechQueue = [];
      this.isSpeaking = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public callBid(bidId:string,remaining:number,duration:number) {
    const call=closingCall(remaining,duration);
    const key=bidId+":"+call;
    if(!call || key===this.lastCall)return;
    this.lastCall=key;
    this.speakAnnouncement(call+".",true);
    this.calling=this.isSpeaking;
  }

  public stopCall(){
    if(this.calling)this.cancelSpeech();
  }

  // Crisp electronic chime on new valid bid
  public playBidSound() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, this.ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(
        880,
        this.ctx.currentTime + 0.15,
      ); // A5

      gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.25);
    } catch {
      // Audio not supported or blocked
    }
  }

  // Double low tone alert when outbid
  public playOutbidSound() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(330, now); // E4
      osc.frequency.setValueAtTime(220, now + 0.12); // A3

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {}
  }

  // Countdown tick
  public playTickSound(isUrgent: boolean = false) {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(isUrgent ? 880 : 440, now);

      gain.gain.setValueAtTime(isUrgent ? 0.25 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  // Realistic wooden gavel strike when player is sold
  public playGavelHammerSound() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const strikes = [0, 0.22, 0.44]; // Triple hammer strike!
      strikes.forEach((delay) => {
        const now = this.ctx!.currentTime + delay;
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.1);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

        osc.connect(gain);
        gain.connect(this.ctx!.destination);

        osc.start(now);
        osc.stop(now + 0.18);
      });
    } catch {}
  }

  public audioContext() {
    return this.enabled ? this.ctx : null;
  }

  // Cycle through every template before repeating, even when teams or amounts change.
  private choosePhrase(key: string, options: string[]) {
    let order = this.rotations.get(key);
    if (!order?.length) {
      order = options.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order.at(-1) === this.lastIndex.get(key))
        [order[0], order[order.length - 1]] = [
          order[order.length - 1],
          order[0],
        ];
      this.rotations.set(key, order);
    }
    const index = order.pop()!;
    this.lastIndex.set(key, index);
    return options[index];
  }
  private lastIndex = new Map<string, number>();

  public formatPriceForSpeech(amount: number) {
    const crore = Math.floor(amount / 1e7),
      lakh = (amount % 1e7) / 1e5;
    return (
      [crore && crore + " crore", lakh && lakh + " lakh"]
        .filter(Boolean)
        .join(" and ") || "zero rupees"
    );
  }

  public announcePlayer(player: {
    name: string;
    primaryRole?: string;
    basePrice: number;
  }) {
    const price = this.formatPriceForSpeech(player.basePrice);
    const name = [player.primaryRole, player.name].filter(Boolean).join(", ");
    this.speakAnnouncement(
      this.choosePhrase("opening", [
        "Next up, " + name + ". Base price, " + price + ".",
        "Next player is " + name + ", with a base price of " + price + ".",
        "Up next is " + name + ". Base price, " + price + ".",
        "Our next player is " + name + ". The base price is " + price + ".",
        "Coming up, " + name + ". Base price, " + price + ".",
      ]),
      true,
    );
  }
  public announceBid(_player: string, team: string, amount: number) {
    const price = this.formatPriceForSpeech(amount);
    this.speakAnnouncement(
      this.choosePhrase("bid", [
        price + " from " + team + "!",
        team + " take the lead at " + price + ".",
        "I have " + price + " with " + team + ".",
        team + " come in at " + price + "!",
        price + " to " + team + ". Any advance?",
        "The call is " + price + ", " + team + ".",
        team + " at " + price + ". Who goes higher?",
        "Thank you, " + team + ". " + price + " it is!",
      ]),
      true,
    );
  }
  public announceSale(
    player: string,
    team: string,
    _city: string,
    amount: number,
  ) {
    const price = this.formatPriceForSpeech(amount);
    this.speakAnnouncement(
      this.choosePhrase("sold", [
        "Sold! " + player + " to " + team + " for " + price + "!",
        "Hammer down! " + team + " secure " + player + " at " + price + ".",
        "At " + price + ", " + player + " joins " + team + "!",
        team + " win the bid! " + player + ", sold for " + price + ".",
      ]),
      true,
    );
  }

  public announceUnsold(name: string) {
    this.speakAnnouncement(this.choosePhrase("unsold", [
      name + " goes unsold.",
      "No bids for " + name + ". We'll move on.",
      "No takers this time for " + name + ".",
    ]), true);
  }

  // RTM Alert fanfare
  public playRtmAlert() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5
      notes.forEach((freq, idx) => {
        const noteTime = now + idx * 0.1;
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, noteTime);
        gain.gain.setValueAtTime(0.25, noteTime);
        gain.gain.exponentialRampToValueAtTime(0.01, noteTime + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx!.destination);
        osc.start(noteTime);
        osc.stop(noteTime + 0.25);
      });
    } catch {}
  }

  // Voice announcement using Web Speech API
  private speechId = 0;
  public speakAnnouncement(text: string, replace = false) {
    if (!this.canSpeak()) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        if (replace) {
          this.calling=false;
          this.speechId++;
          this.speechQueue = [];
          this.isSpeaking = false;
          window.speechSynthesis.cancel();
        }
        this.speechQueue.push(text);
        this.playNextAnnouncement();
      } catch {}
    }
  }

  private playNextAnnouncement() {
    if (
      !this.canSpeak() ||
      this.isSpeaking ||
      this.speechQueue.length === 0 ||
      typeof window === "undefined"
    )
      return;
    const next = this.speechQueue.shift();
    if (!next) return;
    try {
      const utterance = new SpeechSynthesisUtterance(next);
      const id = ++this.speechId;
      utterance.lang = "en-GB";
      utterance.rate = 1.12;
      utterance.pitch = 1.0;
      utterance.volume = 0.9;
      utterance.onend = utterance.onerror = () => {
        if (id !== this.speechId) return;
        this.calling=false;
        this.isSpeaking = false;
        this.playNextAnnouncement();
      };
      this.isSpeaking = true;
      window.speechSynthesis.speak(utterance);
    } catch {
      this.isSpeaking = false;
    }
  }
}

export const soundEngine = new SoundEngine();
