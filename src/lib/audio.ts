// Browser Web Audio API synthesizer for auction sound effects

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private voiceEnabled: boolean = true;
  private speechQueue: string[] = [];
  private isSpeaking = false;
  private lastPhrases = new Map<string, string>();

  private listeners = new Set<() => void>();
  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  public unlock() {
    if (this.enabled) {
      try { this.initCtx(); } catch { /* Sound is optional. */ }
    }
  }

  private initCtx() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    this.listeners.forEach(fn => fn());
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVoiceEnabled(val: boolean) {
    this.voiceEnabled = val;
    this.listeners.forEach(fn => fn());
    if (!val) {
      this.speechQueue = [];
      this.isSpeaking = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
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
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.15); // A5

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

  // Melodic fanfare when player is sold
  public playSoldFanfare() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const now = this.ctx!.currentTime + 0.5 + i * 0.12;
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

        osc.connect(gain);
        gain.connect(this.ctx!.destination);

        osc.start(now);
        osc.stop(now + 0.3);
      });
    } catch {}
  }

  // Short original victory motifs, with a distinct melody for every franchise.
  public playFranchiseAnthem(franchiseId?: string, seconds = 5) {
    if (!this.enabled) return;
    const motifs: Record<string, number[]> = {
      csk: [523, 659, 784, 988, 1047],
      dc: [587, 784, 698, 880, 1175],
      gt: [494, 740, 988, 831, 740],
      kkr: [440, 659, 880, 1047, 988],
      lsg: [659, 831, 988, 1175, 988],
      mi: [523, 784, 659, 784, 1047],
      pbks: [587, 880, 698, 1047, 1175],
      rr: [494, 622, 831, 740, 988],
      rcb: [392, 587, 784, 880, 1175],
      srh: [440, 554, 659, 988, 880],
      iu: [659.25, 783.99, 987.77, 783.99, 1174.66],
      kk: [523.25, 659.25, 783.99, 1046.5, 783.99],
      lq: [587.33, 739.99, 880, 1108.73, 880],
      pz: [698.46, 880, 1046.5, 880, 1396.91],
      qg: [493.88, 622.25, 739.99, 987.77, 739.99],
      raw: [587.33, 698.46, 880, 1046.5, 1318.51],
      ms: [523.25, 698.46, 880, 1046.5, 1318.51],
      hhk: [554.37, 659.25, 830.61, 1108.73, 830.61],
    };
    try {
      this.initCtx();
      if (!this.ctx) return;
      const theme = motifs[franchiseId || ""] || [392,523.25,659.25,587.33,783.99];
      const notes = [...theme, ...theme.slice().reverse(), ...theme.map(n=>n*1.5), ...theme].slice(0,Math.max(5,Math.floor((seconds-.4)/.24)));
      const start = this.ctx.currentTime + 0.08;
      notes.forEach((frequency, index) => {
        const at = start + index * 0.24;
        if (index % 2 === 0) {
          const drum = this.ctx!.createOscillator();
          const hit = this.ctx!.createGain();
          drum.frequency.setValueAtTime(155, at);
          drum.frequency.exponentialRampToValueAtTime(53, at + 0.11);
          hit.gain.setValueAtTime(0.14, at);
          hit.gain.exponentialRampToValueAtTime(0.001, at + 0.19);
          drum.connect(hit).connect(this.ctx!.destination);
          drum.start(at);
          drum.stop(at + 0.2);
        }
        const tone = this.ctx!.createOscillator();
        const overtone = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        tone.type = "triangle";
        overtone.type = "sine";
        tone.frequency.setValueAtTime(frequency, at);
        overtone.frequency.setValueAtTime(frequency * 2, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(index === notes.length - 1 ? 0.24 : 0.16, at + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, at + (index === notes.length - 1 ? 0.48 : 0.2));
        tone.connect(gain);
        overtone.connect(gain);
        gain.connect(this.ctx!.destination);
        tone.start(at);
        overtone.start(at);
        tone.stop(at + 0.5);
        overtone.stop(at + 0.5);
      });
    } catch {}
  }

  public formatPriceForSpeech(amount: number) {
    const safeAmount = Math.max(0, Math.round(amount / 50000) * 50000);
    const crores = Math.floor(safeAmount / 10000000);
    const lakhs = Math.round((safeAmount % 10000000) / 50000) / 2;
    const parts: string[] = [];
    if (crores > 0) parts.push(`${crores} crore`);
    if (lakhs > 0) parts.push(`${lakhs} lakh`);
    return parts.join(" and ") || "zero rupees";
  }

  private choosePhrase(key: string, phrases: string[]) {
    const previous = this.lastPhrases.get(key);
    const choices = phrases.filter((phrase) => phrase !== previous);
    const phrase = choices[Math.floor(Math.random() * choices.length)] || phrases[0];
    this.lastPhrases.set(key, phrase);
    return phrase;
  }

  public announcePlayer(player: { name: string; basePrice: number }) {
    const price = `${Number((player.basePrice / 10000000).toFixed(2))} crore`;
    this.speakAnnouncement(`Next player up into the auction is ${player.name}, with the base price ${price}.`);
  }

  public announceBid(playerName: string, franchiseName: string, amount: number) {
    const price = this.formatPriceForSpeech(amount);
    const phrase = this.choosePhrase(`bid:${playerName}:${franchiseName}`, [
      `${price} from ${franchiseName} for ${playerName}!`,
      `The bid is ${price}, with ${franchiseName} on ${playerName}!`,
      `${franchiseName} steps in at ${price}. ${playerName} is still up for grabs!`,
      `We have ${price} with ${franchiseName} on ${playerName}. Who wants to go higher?`,
      `The bid moves to ${price}. ${franchiseName} leads for ${playerName}!`,
    ]);
    this.speakAnnouncement(phrase);
  }

  public announceSale(playerName: string, franchiseName: string, city: string, amount: number) {
    const price = this.formatPriceForSpeech(amount);
    const phrase = this.choosePhrase(`sold:${franchiseName}`, [
      "Sold! ${player} goes to ${team} for ${price}!",
      "It's ${city}'s moment! ${player} is sold to ${team} for ${price}!",
      "Hammer down! ${team} has secured ${player} at ${price}!",
    ]).replaceAll("${player}", playerName).replaceAll("${team}", franchiseName).replaceAll("${city}", city).replaceAll("${price}", price);
    this.speakAnnouncement(phrase);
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
  public speakAnnouncement(text: string) {
    if (!this.voiceEnabled) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        this.speechQueue.push(text);
        this.playNextAnnouncement();
      } catch {}
    }
  }

  private playNextAnnouncement() {
    if (!this.voiceEnabled || this.isSpeaking || this.speechQueue.length === 0 || typeof window === "undefined") return;
    const next = this.speechQueue.shift();
    if (!next) return;
    try {
      const utterance = new SpeechSynthesisUtterance(next);
      utterance.rate = 1.05;
      utterance.pitch = 1.0;
      utterance.volume = 0.9;
      utterance.onend = () => {
        this.isSpeaking = false;
        this.playNextAnnouncement();
      };
      utterance.onerror = () => {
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

