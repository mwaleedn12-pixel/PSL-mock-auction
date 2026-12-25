// Only local, user-provided excerpts are eligible. No remote lookups or video.
const playlists = new Map<string, string[]>();
for (const clip of (process.env.NEXT_PUBLIC_SALE_CLIPS || "").split(",")) {
  if (!/^[a-z0-9_-]+$/i.test(clip)) continue;
  // Support both iu.mp3 and a set such as iu-01.mp3, iu-02.mp3.
  const team = clip.replace(/-\d{2}$/, "");
  playlists.set(team, [...(playlists.get(team) ?? []), clip]);
}
export function clipCountFor(id: string) {
  return playlists.get(id)?.length ?? 0;
}
export function hasClip(id?: string) {
  return !!id && playlists.has(id);
}

// Only the auctioneer draws a clip. All listeners receive that choice with the sale.
const histories = new Map<string, string[]>();
export function chooseSaleClip(team: string, auction: string) {
  const tracks = playlists.get(team);
  if (!tracks || tracks.length === 1) return tracks?.[0];
  const key = "hammerdown:anthems:" + auction + ":" + team;
  let played = histories.get(key) ?? [];
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) played = saved.split(",").filter(t => tracks.includes(t));
  } catch { /* Private browsing can disable storage. */ }
  const last = played.at(-1);
  if (played.length >= tracks.length) played = [];
  const choices = tracks.filter(t => t !== last && !played.includes(t));
  const clip = choices[Math.floor(Math.random() * choices.length)];
  const next = [...played, clip];
  histories.set(key, next);
  try { window.localStorage.setItem(key, next.join(",")); } catch { /* Keep the in-memory rotation. */ }
  return clip;
}

export const hookSeconds = 5.5;
export function saleDuration(id: string, enabled = true, delay = 5) {
  return Math.max(enabled && hasClip(id) ? 6 : 0, delay) * 1000;
}

// Keep compressed audio in memory. Decode just the winner's selected clip.
const hooks = new Map<string, Promise<ArrayBuffer | null>>();
function load(clip: string) {
  const cached = hooks.get(clip);
  if (cached) return cached;
  const request = fetch("/anthems/" + clip + ".mp3")
    .then(r => { if (!r.ok) throw Error("Missing clip"); return r.arrayBuffer(); })
    .catch(() => { hooks.delete(clip); return null; });
  hooks.set(clip, request);
  return request;
}
export function warmHook(ctx: AudioContext | null, id: string) {
  if (ctx) playlists.get(id)?.forEach(load);
}

// An expired sale, mute, undo or room exit also cancels an outstanding decode.
export function playHook(ctx: AudioContext | null, id: string, expiresAt: number, _voice: boolean,
  selected?: string, startedAt?: number) {
  const tracks = playlists.get(id);
  if (!ctx || !tracks || expiresAt <= Date.now()) return () => {};
  const clip = selected && tracks.includes(selected) ? selected : tracks[0];
  let cancelled = false;
  let source: AudioBufferSourceNode | undefined;
  let gain: GainNode | undefined;
  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    source?.stop();
    source?.disconnect();
    gain?.disconnect();
  };
  async function play(context: AudioContext, options: string[]) {
    // A click can resume the context asynchronously, especially after the
    // browser restores a background tab. Don't discard a decoded clip early.
    if(context.state!=="running")await context.resume();
    for (const name of options) {
      if (cancelled || Date.now() >= expiresAt) return;
      const bytes = await load(name);
      if (cancelled) return;
      if (!bytes) continue;
      // decodeAudioData takes ownership of its argument.
      const buffer = await context.decodeAudioData(bytes.slice(0)).catch(() => null);
      if (!buffer || buffer.duration<5) { hooks.delete(name); continue; }
      if (cancelled || context.state !== "running") return;
      start(context, buffer);
      return;
    }
  }
  function start(ctx: AudioContext, buffer: AudioBuffer) {
    const offset = startedAt ? Math.max(0, (Date.now() - startedAt) / 1000 - 0.4) : 0;
    const duration = Math.min(hookSeconds - offset, buffer.duration - offset, (expiresAt - Date.now()) / 1000);
    if (duration < 0.5) return;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    gain = ctx.createGain();
    const now = ctx.currentTime;
    const volume = 0.75;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.08);
    gain.gain.setValueAtTime(volume, now + duration - 0.3);
    gain.gain.linearRampToValueAtTime(0, now + duration);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(now, offset, duration);
  }
  void play(ctx, [clip, ...tracks.filter(t => t !== clip)]).catch(stop);
  return stop;
}
