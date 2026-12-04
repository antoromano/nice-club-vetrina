import { serateTracks, type SerataTrack } from '../data/site';

export const BARS = 96;
export const LEN_BEATS = BARS * 4;
export const PITCH_RANGE = 0.08;
export const PLATTER_DPS = 200;
export const HOT_CUES = [0, 8, 20, 32, 44, 56, 68, 80] as const;

export type Eq = { gain: number; hi: number; mid: number; low: number; color: number };
export type Loop = { on: boolean; start: number; len: number };
export type DeckRuntime = {
  playing: boolean;
  holding: boolean;
  beat0: number;
  t0: number;
  rate: number;
  cueBeat: number;
  grab: number | null;
};

export interface AudioGraph {
  ctx: AudioContext;
  els: [HTMLAudioElement, HTMLAudioElement];
  sources: [MediaElementAudioSourceNode, MediaElementAudioSourceNode];
  analysers: [AnalyserNode, AnalyserNode];
  analyserBuf: [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>];
  input: GainNode[];
  low: BiquadFilterNode[];
  mid: BiquadFilterNode[];
  high: BiquadFilterNode[];
  lp: BiquadFilterNode[];
  hp: BiquadFilterNode[];
  chan: GainNode[];
  master: GainNode;
}

export interface EngineSnapshot {
  tracks: SerataTrack[];
  loaded: [number, number];
  targetDeck: 0 | 1;
  playing: [boolean, boolean];
  anyPlaying: boolean;
  muted: boolean;
  pausedByMute: [boolean, boolean];
  pitch: [number, number];
  synced: [boolean, boolean];
  faders: [number, number];
  xfade: number;
  eq: [Eq, Eq];
  master: number;
  padMode: ['cue' | 'jump', 'cue' | 'jump'];
  lastCue: [number, number];
  activeLabel: string;
}

export const clamp = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;

export const nowS = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
export const eqDb = (v: number) => (v < 0.5 ? (v - 0.5) * 2 * 30 : (v - 0.5) * 2 * 6);
export const trimOf = (v: number) => 0.25 + v * 1.1;
export const xfOf = (deck: number, x: number) =>
  deck === 0 ? Math.cos(((x + 1) * Math.PI) / 4) : Math.sin(((x + 1) * Math.PI) / 4);
export const lpHz = (c: number) => (c < 0.48 ? 170 * Math.pow(20000 / 170, c / 0.48) : 20000);
export const hpHz = (c: number) => (c > 0.52 ? 20 * Math.pow(110, (c - 0.52) / 0.48) : 20);

class DjAudioEngine {
  readonly tracks: SerataTrack[] = serateTracks;
  loaded: [number, number];
  targetDeck: 0 | 1 = 0;
  playing: [boolean, boolean] = [false, false];
  muted = false;
  pausedByMute: [boolean, boolean] = [false, false];
  pitch: [number, number] = [0, 0];
  synced: [boolean, boolean] = [false, false];
  faders: [number, number] = [0.88, 0.88];
  xfade = -0.45;
  eq: [Eq, Eq] = [
    { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
    { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
  ];
  master = 0.8;
  padMode: ['cue' | 'jump', 'cue' | 'jump'] = ['cue', 'cue'];
  lastCue: [number, number] = [-1, -1];
  decks: [DeckRuntime, DeckRuntime];
  loops: [Loop, Loop] = [
    { on: false, start: 0, len: 4 },
    { on: false, start: 0, len: 4 },
  ];
  vuLevel: [number, number] = [0, 0];
  audio: AudioGraph | null = null;

  private listeners = new Set<(snap: EngineSnapshot) => void>();

  constructor() {
    const nyeIndex = Math.max(
      0,
      this.tracks.findIndex((t) => t.id === '2026-12-31')
    );
    this.loaded = [0, nyeIndex];
    this.decks = [
      {
        playing: false,
        holding: false,
        beat0: 0,
        t0: 0,
        rate: this.tracks[this.loaded[0]].bpm / 60,
        cueBeat: 0,
        grab: null,
      },
      {
        playing: false,
        holding: false,
        beat0: 0,
        t0: 0,
        rate: this.tracks[this.loaded[1]].bpm / 60,
        cueBeat: 0,
        grab: null,
      },
    ];
  }

  getDefaultSnapshot(): EngineSnapshot {
    const nyeIndex = Math.max(
      0,
      this.tracks.findIndex((t) => t.id === '2026-12-31')
    );
    const tk = this.tracks[0];
    return {
      tracks: this.tracks,
      loaded: [0, nyeIndex],
      targetDeck: 0,
      playing: [false, false],
      anyPlaying: false,
      muted: false,
      pausedByMute: [false, false],
      pitch: [0, 0],
      synced: [false, false],
      faders: [0.88, 0.88],
      xfade: -0.45,
      eq: [
        { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
        { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
      ],
      master: 0.8,
      padMode: ['cue', 'cue'],
      lastCue: [-1, -1],
      activeLabel: `${tk.dateShort} · ${tk.songTitle}`,
    };
  }

  getSnapshot(): EngineSnapshot {
    const anyPlaying = this.playing[0] || this.playing[1];
    const activeIdx = this.playing[0]
      ? this.loaded[0]
      : this.playing[1]
        ? this.loaded[1]
        : this.pausedByMute[0]
          ? this.loaded[0]
          : this.pausedByMute[1]
            ? this.loaded[1]
            : this.loaded[this.targetDeck];
    const tk = this.tracks[activeIdx] || this.tracks[0];
    return {
      tracks: this.tracks,
      loaded: [...this.loaded] as [number, number],
      targetDeck: this.targetDeck,
      playing: [...this.playing] as [boolean, boolean],
      anyPlaying,
      muted: this.muted,
      pausedByMute: [...this.pausedByMute] as [boolean, boolean],
      pitch: [...this.pitch] as [number, number],
      synced: [...this.synced] as [boolean, boolean],
      faders: [...this.faders] as [number, number],
      xfade: this.xfade,
      eq: [{ ...this.eq[0] }, { ...this.eq[1] }],
      master: this.master,
      padMode: [...this.padMode] as ['cue' | 'jump', 'cue' | 'jump'],
      lastCue: [...this.lastCue] as [number, number],
      activeLabel: `${tk.dateShort} · ${tk.songTitle}`,
    };
  }

  subscribe(fn: (snap: EngineSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  trackDuration(i: 0 | 1): number {
    const tk = this.tracks[this.loaded[i]];
    const elDur = this.audio?.els[i]?.duration;
    if (elDur && Number.isFinite(elDur) && elDur > 5) return elDur;
    return tk.duration || 180;
  }

  rateOf(i: 0 | 1): number {
    const bpm = this.tracks[this.loaded[i]].bpm;
    return (bpm * (1 + this.pitch[i])) / 60;
  }

  posOf(i: 0 | 1, t = nowS()): number {
    const a = this.audio;
    const d = this.decks[i];
    if (a && a.els[i] && a.els[i].readyState >= 1 && !d.holding) {
      const dur = this.trackDuration(i);
      return clamp((a.els[i].currentTime / dur) * LEN_BEATS, 0, LEN_BEATS);
    }
    const p = d.beat0 + (d.playing && !d.holding ? (t - d.t0) * d.rate : 0);
    return clamp(p, 0, LEN_BEATS);
  }

  seekBeat(i: 0 | 1, beat: number) {
    const p = clamp(beat, 0, LEN_BEATS - 0.05);
    const d = this.decks[i];
    d.beat0 = p;
    d.t0 = nowS();
    d.rate = this.rateOf(i);
    const el = this.audio?.els[i];
    if (el && el.src) {
      const dur = this.trackDuration(i);
      const sec = clamp((p / LEN_BEATS) * dur, 0, Math.max(0, dur - 0.1));
      try {
        if (el.readyState >= 1) el.currentTime = sec;
        else el.dataset.pendingSeek = String(sec);
      } catch {
        /* defer seek until metadata loads */
      }
    }
  }

  applyMix() {
    const a = this.audio;
    if (!a) return;
    const t = a.ctx.currentTime;
    for (let idx = 0; idx < 2; idx++) {
      const i = idx as 0 | 1;
      const e = this.eq[i];
      a.low[i].gain.setTargetAtTime(eqDb(e.low), t, 0.02);
      a.mid[i].gain.setTargetAtTime(eqDb(e.mid), t, 0.02);
      a.high[i].gain.setTargetAtTime(eqDb(e.hi), t, 0.02);
      a.lp[i].frequency.setTargetAtTime(lpHz(e.color), t, 0.03);
      a.hp[i].frequency.setTargetAtTime(hpHz(e.color), t, 0.03);
      const g = trimOf(e.gain) * Math.pow(this.faders[i], 1.5) * xfOf(i, this.xfade);
      a.chan[i].gain.setTargetAtTime(g, t, 0.02);
      a.els[i].playbackRate = clamp(1 + this.pitch[i], 0.5, 1.8);
    }
    const masterGainVal = this.muted ? 0 : this.master * this.master * 0.85;
    a.master.gain.setTargetAtTime(masterGainVal, t, 0.03);
  }

  ensureAudio() {
    if (typeof window === 'undefined') return;
    try {
      if (!this.audio) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.ratio.value = 3;
        const masterG = ctx.createGain();
        masterG.gain.value = 0;
        masterG.connect(comp).connect(ctx.destination);

        const mkDeck = (deckIdx: 0 | 1) => {
          const el = new Audio();
          el.preload = 'metadata';
          el.loop = true;
          el.src = this.tracks[this.loaded[deckIdx]].audioUrl;
          el.addEventListener('loadedmetadata', () => {
            if (el.dataset.pendingSeek) {
              const s = parseFloat(el.dataset.pendingSeek);
              delete el.dataset.pendingSeek;
              if (Number.isFinite(s)) el.currentTime = s;
            }
          });
          // Keep loops synchronized even while navigating other site pages
          el.addEventListener('timeupdate', () => {
            const lp = this.loops[deckIdx];
            const d = this.decks[deckIdx];
            if (d.playing && !d.holding && lp.on) {
              const dur = el.duration;
              if (Number.isFinite(dur) && dur > 5) {
                const beatPos = (el.currentTime / dur) * LEN_BEATS;
                const end = lp.start + lp.len;
                if (beatPos >= end) {
                  const targetBeat = lp.start + ((beatPos - lp.start) % lp.len);
                  this.seekBeat(deckIdx, targetBeat);
                }
              }
            }
          });

          const src = ctx.createMediaElementSource(el);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;

          const input = ctx.createGain();
          const low = ctx.createBiquadFilter();
          low.type = 'lowshelf';
          low.frequency.value = 220;
          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.frequency.value = 1000;
          mid.Q.value = 0.85;
          const high = ctx.createBiquadFilter();
          high.type = 'highshelf';
          high.frequency.value = 3800;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 20000;
          lp.Q.value = 2.0;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 20;
          hp.Q.value = 2.0;
          const chan = ctx.createGain();
          chan.gain.value = 0;

          src
            .connect(input)
            .connect(low)
            .connect(mid)
            .connect(high)
            .connect(lp)
            .connect(hp)
            .connect(analyser)
            .connect(chan)
            .connect(masterG);
          return { el, src, analyser, input, low, mid, high, lp, hp, chan };
        };

        const a = mkDeck(0);
        const b = mkDeck(1);
        this.audio = {
          ctx,
          els: [a.el, b.el],
          sources: [a.src, b.src],
          analysers: [a.analyser, b.analyser],
          analyserBuf: [
            new Uint8Array(a.analyser.frequencyBinCount),
            new Uint8Array(b.analyser.frequencyBinCount),
          ],
          input: [a.input, b.input],
          low: [a.low, b.low],
          mid: [a.mid, b.mid],
          high: [a.high, b.high],
          lp: [a.lp, b.lp],
          hp: [a.hp, b.hp],
          chan: [a.chan, b.chan],
          master: masterG,
        };
        this.applyMix();
      }
      if (this.audio.ctx.state === 'suspended') {
        void this.audio.ctx.resume();
      }
    } catch {
      /* gracefully degrade if WebAudio is restricted */
    }
  }

  setDeckPlaying(i: 0 | 1, on: boolean) {
    const d = this.decks[i];
    if (on) {
      if (this.muted) {
        this.muted = false;
      }
      this.pausedByMute[i] = false;
      this.ensureAudio();
      let p = this.posOf(i);
      if (p >= LEN_BEATS - 0.1) p = d.cueBeat;
      d.playing = true;
      d.t0 = nowS();
      d.beat0 = p;
      d.rate = this.rateOf(i);
      const el = this.audio?.els[i];
      if (el) {
        const expectedSrc = this.tracks[this.loaded[i]].audioUrl;
        if (!el.src.endsWith(expectedSrc)) el.src = expectedSrc;
        void el.play().catch(() => {});
      }
    } else {
      d.beat0 = this.posOf(i);
      d.playing = false;
      this.audio?.els[i]?.pause();
    }
    this.playing = i === 0 ? [on, this.playing[1]] : [this.playing[0], on];
    this.applyMix();
    this.emit();
  }

  togglePlay(i: 0 | 1) {
    this.setDeckPlaying(i, !this.decks[i].playing);
  }

  loadDeck(i: 0 | 1, trackIdx: number, autoStart = true) {
    this.ensureAudio();
    this.loaded = i === 0 ? [trackIdx, this.loaded[1]] : [this.loaded[0], trackIdx];
    this.targetDeck = i;

    const d = this.decks[i];
    d.beat0 = 0;
    d.cueBeat = 0;
    d.holding = false;
    d.grab = null;
    d.rate = this.rateOf(i);
    this.loops[i].on = false;
    this.vuLevel[i] = 0;
    this.lastCue = i === 0 ? [-1, this.lastCue[1]] : [this.lastCue[0], -1];
    this.synced = i === 0 ? [false, this.synced[1]] : [this.synced[0], false];

    const tk = this.tracks[trackIdx];
    const el = this.audio?.els[i];
    if (el) {
      el.pause();
      el.src = tk.audioUrl;
      el.load();
      el.currentTime = 0;
    }

    if (autoStart) {
      if (i === 0 && this.xfade > 0.35) this.xfade = -0.55;
      if (i === 1 && this.xfade < -0.35) this.xfade = 0.55;
      this.setDeckPlaying(i, true);
    } else {
      this.applyMix();
      this.emit();
    }
  }

  cuePress(i: 0 | 1) {
    this.ensureAudio();
    const d = this.decks[i];
    if (d.playing) {
      this.setDeckPlaying(i, false);
      this.seekBeat(i, d.cueBeat);
    } else {
      const p = this.posOf(i);
      if (Math.abs(p - d.cueBeat) > 0.5) d.cueBeat = Math.floor(p * 4) / 4;
      this.seekBeat(i, d.cueBeat);
    }
    this.loops[i].on = false;
    this.emit();
  }

  hotCue(i: 0 | 1, k: number) {
    this.ensureAudio();
    this.loops[i].on = false;
    this.seekBeat(i, HOT_CUES[k] * 4);
    this.lastCue = i === 0 ? [k, this.lastCue[1]] : [this.lastCue[0], k];
    if (!this.decks[i].playing) this.setDeckPlaying(i, true);
    else this.emit();
  }

  beatJump(i: 0 | 1, n: number) {
    this.ensureAudio();
    const lp = this.loops[i];
    const p = this.posOf(i);
    const np = clamp(p + n, 0, LEN_BEATS - 0.1);
    if (lp.on) lp.start = clamp(lp.start + (np - p), 0, LEN_BEATS - lp.len);
    this.seekBeat(i, np);
    this.emit();
  }

  loopToggle(i: 0 | 1) {
    this.ensureAudio();
    const lp = this.loops[i];
    if (lp.on) lp.on = false;
    else {
      lp.start = Math.min(Math.floor(this.posOf(i) + 1e-6), LEN_BEATS - lp.len);
      lp.on = true;
    }
    this.emit();
  }

  loopSize(i: 0 | 1, f: number) {
    const lp = this.loops[i];
    lp.len = clamp(lp.len * f, 1, 32);
    if (lp.on) lp.start = Math.min(lp.start, LEN_BEATS - lp.len);
    this.emit();
  }

  setTargetDeck(i: 0 | 1) {
    this.targetDeck = i;
    this.emit();
  }

  setPitchFor(i: 0 | 1, p: number, keepSync = false) {
    const v = clamp(p, -PITCH_RANGE, PITCH_RANGE);
    const pos = this.posOf(i);
    this.pitch = i === 0 ? [v, this.pitch[1]] : [this.pitch[0], v];
    this.decks[i].beat0 = pos;
    this.decks[i].t0 = nowS();
    this.decks[i].rate = this.rateOf(i);
    if (!keepSync) this.synced = i === 0 ? [false, this.synced[1]] : [this.synced[0], false];
    this.applyMix();
    this.emit();
  }

  sync(i: 0 | 1) {
    const j = (1 - i) as 0 | 1;
    const target = this.tracks[this.loaded[j]].bpm * (1 + this.pitch[j]);
    this.setPitchFor(i, target / this.tracks[this.loaded[i]].bpm - 1, true);
    this.synced = i === 0 ? [true, this.synced[1]] : [this.synced[0], true];
    this.emit();
  }

  setEqValue(i: 0 | 1, k: keyof Eq, v: number) {
    this.eq[i] = { ...this.eq[i], [k]: v };
    this.applyMix();
    this.emit();
  }

  setFader(i: 0 | 1, v: number) {
    this.faders = i === 0 ? [v, this.faders[1]] : [this.faders[0], v];
    this.applyMix();
    this.emit();
  }

  setXfade(v: number) {
    this.xfade = v;
    this.applyMix();
    this.emit();
  }

  setMaster(v: number) {
    this.master = v;
    this.applyMix();
    this.emit();
  }

  setPadMode(i: 0 | 1, mode: 'cue' | 'jump') {
    this.padMode = i === 0 ? [mode, this.padMode[1]] : [this.padMode[0], mode];
    this.emit();
  }

  resetMix() {
    this.eq = [
      { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
      { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
    ];
    this.faders = [0.88, 0.88];
    this.xfade = 0;
    this.master = 0.8;
    this.setPitchFor(0, 0);
    this.setPitchFor(1, 0);
    this.applyMix();
    this.emit();
  }

  toggleGlobalAudio() {
    const anyPlaying = this.playing[0] || this.playing[1];
    if (anyPlaying && !this.muted) {
      // Silence: freeze which decks were playing and mute cleanly
      this.pausedByMute = [this.playing[0], this.playing[1]];
      this.muted = true;
      if (this.playing[0]) {
        this.decks[0].beat0 = this.posOf(0);
        this.decks[0].playing = false;
        this.audio?.els[0]?.pause();
      }
      if (this.playing[1]) {
        this.decks[1].beat0 = this.posOf(1);
        this.decks[1].playing = false;
        this.audio?.els[1]?.pause();
      }
      this.playing = [false, false];
      this.applyMix();
      this.emit();
      return;
    }

    // Resume or start playback on unmute
    this.muted = false;
    this.ensureAudio();
    if (this.pausedByMute[0] || this.pausedByMute[1]) {
      const resume0 = this.pausedByMute[0];
      const resume1 = this.pausedByMute[1];
      this.pausedByMute = [false, false];
      if (resume0) this.setDeckPlaying(0, true);
      if (resume1) this.setDeckPlaying(1, true);
    } else {
      this.setDeckPlaying(this.targetDeck, true);
    }
  }
}

declare global {
  interface Window {
    __niceDjEngine?: DjAudioEngine;
  }
}

export const djEngine: DjAudioEngine =
  typeof window !== 'undefined'
    ? (window.__niceDjEngine ?? (window.__niceDjEngine = new DjAudioEngine()))
    : new DjAudioEngine();
