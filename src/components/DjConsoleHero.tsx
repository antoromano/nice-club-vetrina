import * as React from 'react';
import type { SerataTrack } from '../data/site';

export interface DjConsoleHeroProps {
  tracks: SerataTrack[];
  quickCuts: { href: string; label: string }[];
  bodyColor?: string;
  panelColor?: string;
  accentColor?: string;
  deckAColor?: string;
  deckBColor?: string;
  displayColor?: string;
  knobColor?: string;
  platterColor?: string;
  brandName?: string;
  modelName?: string;
  size?: number;
  tilt?: boolean;
  sound?: boolean;
}

type RGB = [number, number, number];

function parseColor(input: string | undefined, fallback: RGB): RGB {
  if (!input) return fallback;
  const c = input.trim();
  const hex = c.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((x) => x + x).join('');
    if (h.length >= 6) {
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
  }
  return fallback;
}

function mix(a: RGB, b: RGB, t: number): string {
  const k = Math.min(1, Math.max(0, t));
  const r = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `rgb(${r[0]},${r[1]},${r[2]})`;
}

function alpha(a: RGB, o: number): string {
  return `rgba(${a[0]},${a[1]},${a[2]},${o})`;
}

const luma = (c: RGB) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

const clamp = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;

function noiseUri(fx: number, fy: number, seed: number, k: number, b: number, light: boolean, w: number, h: number) {
  const c = light ? 1 : 0;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>` +
    `<filter id='n' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${fx} ${fy}' numOctaves='3' seed='${seed}' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 ${c} 0 0 0 0 ${c} 0 0 0 0 ${c} ${k} 0 0 0 ${b}'/>` +
    `</filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%2523/g, '%23')}")`;
}
const MATTE = noiseUri(0.9, 0.9, 3, 0.3, -0.12, true, 160, 160);
const BRUSH = noiseUri(0.004, 1.1, 6, 0.6, -0.25, true, 480, 120);

const W = 900;
const D = 590;
const H = 36;
const CH = 6;
const FH = H - CH;
const FOOT = 5;
const TILT_X = 38;
const BASE_W = 980;
const STAGE_RATIO = 0.58;
const OFFSET_Y = -4;

const JOG_R = 104;
const MIX_L = 290;
const MIX_R = 610;
const MIX_C = (MIX_L + MIX_R) / 2;
const SCR = { x: 290, y: 14, w: 320, h: 184 };
const SCR_TILT = 14;
const SCR_LIP = 7;
const SCR_RISE = SCR_LIP + SCR.h * Math.sin((SCR_TILT * Math.PI) / 180);
const SCR_RUN = SCR.h * Math.cos((SCR_TILT * Math.PI) / 180);
const ZW = SCR.w - 12;
const PPB = 8;
const OVW = 96;

const PITCH_RANGE = 0.08;
const PLATTER_DPS = 200;

const P3D: React.CSSProperties = { position: 'absolute', transformStyle: 'preserve-3d' };
const ABS: React.CSSProperties = { position: 'absolute' };
const FONT = "'Libre Franklin', ui-sans-serif, system-ui, sans-serif";
const NUMFONT = "'Libre Franklin', ui-sans-serif, system-ui, sans-serif";

function at(x: number, y: number, w: number, h: number, z = 0, extra = ''): React.CSSProperties {
  return {
    ...ABS,
    left: x - w / 2,
    top: y - h / 2,
    width: w,
    height: h,
    transform: `translateZ(${z}px) ${extra}`.trim(),
  };
}

const BARS = 96;
const LEN_BEATS = BARS * 4;
const HOT_CUES = [0, 8, 20, 32, 40, 48, 64, 80];
const SECTION_NAMES = ['INTRO', 'GROOVE', 'BREAK', 'DROP', 'OUTRO'];
const SECTION_RGB: RGB[] = [
  [45, 212, 191],
  [74, 222, 128],
  [167, 139, 250],
  [217, 25, 40],
  [250, 204, 21],
];
const JUMPS = [-1, 1, -4, 4, -16, 16, -32, 32];

function sectionOf(bar: number) {
  if (bar < 8) return 0;
  if (bar < 32) return 1;
  if (bar < 48) return 2;
  if (bar < 80) return 3;
  return 4;
}

function energy(seed: number, beat: number) {
  const s = sectionOf(Math.floor(beat / 4));
  const base = [0.5, 0.74, 0.36, 1, 0.55][s];
  const r = Math.sin((beat + 1) * (12.9898 + seed * 7.31)) * 43758.5453;
  const n = r - Math.floor(r);
  return base * (0.78 + 0.22 * n);
}

function zoomPath(seed: number, h: number) {
  let d = '';
  for (let b = 0; b < LEN_BEATS; b++) {
    const e = energy(seed, b);
    const hasKick = sectionOf(Math.floor(b / 4)) !== 2;
    const x = b * PPB;
    const a = (h / 2) * e * (hasKick ? 1 : 0.7);
    for (let k = 0; k < 4; k++) {
      const amp = k === 0 ? a : a * (k === 2 ? 0.62 : 0.42);
      const xx = x + (k * PPB) / 4;
      d += `M${xx.toFixed(1)} ${(h / 2 - amp).toFixed(1)}V${(h / 2 + amp).toFixed(1)}`;
    }
  }
  return d;
}

function overviewPath(seed: number, h: number) {
  let d = '';
  for (let bar = 0; bar < BARS; bar++) {
    let e = 0;
    for (let k = 0; k < 4; k++) e += energy(seed, bar * 4 + k);
    const a = (h / 2) * (e / 4);
    const x = ((bar + 0.5) * OVW) / BARS;
    d += `M${x.toFixed(2)} ${(h / 2 - a).toFixed(2)}V${(h / 2 + a).toFixed(2)}`;
  }
  return d;
}

type Voice = { ctx: AudioContext; out: AudioNode; noise: AudioBuffer };

function envGain(ctx: AudioContext, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function kick(v: Voice, t: number, vel = 1, punch = 155) {
  const o = v.ctx.createOscillator();
  o.frequency.setValueAtTime(punch, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  const g = envGain(v.ctx, t, 0.95 * vel, 0.003, 0.36);
  o.connect(g).connect(v.out);
  o.start(t);
  o.stop(t + 0.42);
}

function hat(v: Voice, t: number, open: boolean, vel = 1) {
  const s = v.ctx.createBufferSource();
  s.buffer = v.noise;
  const hp = v.ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7400;
  const g = envGain(v.ctx, t, (open ? 0.2 : 0.12) * vel, 0.002, open ? 0.17 : 0.04);
  s.connect(hp).connect(g).connect(v.out);
  s.start(t, Math.random() * 0.5);
  s.stop(t + 0.22);
}

function clap(v: Voice, t: number, vel = 1) {
  const s = v.ctx.createBufferSource();
  s.buffer = v.noise;
  const bp = v.ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500;
  bp.Q.value = 0.9;
  const g = v.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  for (let k = 0; k < 3; k++) {
    const tk = t + k * 0.012;
    g.gain.setValueAtTime(0.42 * vel, tk);
    g.gain.exponentialRampToValueAtTime(0.05, tk + 0.01);
  }
  g.gain.setValueAtTime(0.32 * vel, t + 0.036);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  s.connect(bp).connect(g).connect(v.out);
  s.start(t, Math.random() * 0.5);
  s.stop(t + 0.22);
}

function bass(v: Voice, t: number, f: number, dur: number, vel = 1, cutoff = 520) {
  const o = v.ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  const lp = v.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 7;
  lp.frequency.setValueAtTime(cutoff * 3, t);
  lp.frequency.exponentialRampToValueAtTime(cutoff, t + dur * 0.8);
  const g = envGain(v.ctx, t, 0.3 * vel, 0.005, dur);
  o.connect(lp).connect(g).connect(v.out);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function stab(v: Voice, t: number, freqs: number[], dur: number, vel = 1, type: OscillatorType = 'sawtooth') {
  const lp = v.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2600, t);
  lp.frequency.exponentialRampToValueAtTime(700, t + dur);
  const g = envGain(v.ctx, t, 0.08 * vel, 0.004, dur);
  lp.connect(g).connect(v.out);
  freqs.forEach((f, i) => {
    const o = v.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = (i - 1) * 7;
    o.connect(lp);
    o.start(t);
    o.stop(t + dur + 0.03);
  });
}

const CHORDS_A = [
  [220, 261.63, 329.63],
  [220, 261.63, 329.63],
  [174.61, 220, 261.63],
  [196, 246.94, 293.66],
];
const BASS_A = [55, 55, 43.65, 49];
const CHORDS_CLUB = [
  [246.94, 293.66, 369.99],
  [220, 261.63, 329.63],
  [196, 246.94, 293.66],
  [220, 277.18, 329.63],
];
const ARP_MELODIC = [293.66, 349.23, 440, 523.25, 440, 349.23, 329.63, 392];
const ARP_TECHNO = [329.63, 392, 493.88, 392, 587.33, 493.88, 392, 329.63];
const CHORDS_NYE = [
  [261.63, 329.63, 392, 493.88],
  [220, 261.63, 329.63, 392],
  [293.66, 349.23, 440, 523.25],
  [246.94, 293.66, 369.99, 440],
];

function playStep(tk: SerataTrack, v: Voice, n: number, t: number, sixteenth: number) {
  const bar = Math.floor(n / 16);
  const step = n % 16;
  const sec = sectionOf(bar);
  const hasKick = sec !== 2;
  const full = sec === 1 || sec === 3;
  const tr = tk.tr;

  if (tk.style === 0) {
    if (hasKick && step % 4 === 0) kick(v, t);
    if (step % 4 === 2) hat(v, t, true, sec === 2 ? 0.6 : 1);
    if (full && step % 2 === 1) hat(v, t, false, 0.5);
    if (full && (step === 4 || step === 12)) clap(v, t);
    if (sec !== 0 && step % 4 === 2) bass(v, t, BASS_A[bar % 4] * tr, sixteenth * 1.6, 1, sec === 2 ? 300 : 520);
    if ((sec === 2 || sec === 3 || sec === 1) && (step === 0 || step === 6 || step === 11)) {
      stab(v, t, CHORDS_A[bar % 4].map((f) => f * tr), sixteenth * (sec === 2 ? 3 : 1.6), sec === 2 ? 1.2 : 0.9);
    }
  } else if (tk.style === 1) {
    if (hasKick && step % 4 === 0) kick(v, t, 1.02, 165);
    if (step % 4 === 2) hat(v, t, true, 0.9);
    if (full && (step === 4 || step === 12)) clap(v, t, 1.0);
    if (sec !== 0 && (step === 2 || step === 7 || step === 10 || step === 14)) {
      bass(v, t, (BASS_A[bar % 4] * (step === 14 ? 1.5 : 1)) * tr, sixteenth * 1.2, 0.95, 620);
    }
    if (sec !== 0 && (step === 3 || step === 9 || step === 12)) {
      stab(v, t, CHORDS_CLUB[bar % 4].map((f) => f * tr), sixteenth * 1.8, 1.05, 'triangle');
    }
  } else if (tk.style === 2) {
    if (hasKick && step % 4 === 0) kick(v, t, 0.96, 145);
    hat(v, t, step % 4 === 2, step % 2 === 0 ? 0.7 : 0.35);
    if (full && (step === 4 || step === 12)) clap(v, t, 0.8);
    if (sec !== 0 && step % 2 === 0) {
      bass(v, t, 55 * tr * (bar % 2 === 1 ? 0.89 : 1), sixteenth * 0.9, 0.85, 440);
    }
    if (step % 2 === 0) {
      stab(v, t, [ARP_MELODIC[(step / 2 + bar) % ARP_MELODIC.length] * tr], sixteenth * 1.5, 1.2, 'sawtooth');
    }
  } else if (tk.style === 3) {
    if (hasKick && step % 4 === 0) kick(v, t, 1.08, 175);
    hat(v, t, step % 4 === 2, step % 2 === 0 ? 0.85 : 0.48);
    if (full && (step === 4 || step === 12)) clap(v, t, 0.95);
    if (sec !== 0 && step % 4 !== 0) {
      bass(v, t, (bar % 4 === 3 ? 49 : 41.2) * tr, sixteenth * 0.8, 0.92, sec === 2 ? 260 : 480);
    }
    if ((sec === 1 || sec === 2 || sec === 3) && step % 2 === 0) {
      stab(v, t, [ARP_TECHNO[(step / 2 + bar) % ARP_TECHNO.length] * tr], sixteenth * 1.3, 1.35, 'square');
    }
  } else {
    // Afro / NYE Finale
    if (hasKick && step % 4 === 0) kick(v, t, 1.06, 168);
    if (full && (step === 4 || step === 12)) clap(v, t, 1.05);
    if (step % 2 === 1 || step % 4 === 2) hat(v, t, step % 4 === 2, step % 4 === 2 ? 0.95 : 0.45);
    if (sec !== 0 && (step === 0 || step === 3 || step === 6 || step === 10 || step === 14)) {
      bass(v, t, BASS_A[bar % 4] * (step === 14 ? 1.25 : 1) * tr, sixteenth * 1.3, 0.95, 680);
    }
    if (step === 0 || step === 6 || step === 10 || (sec === 3 && step === 14)) {
      stab(v, t, CHORDS_NYE[bar % 4].map((f) => f * tr), sixteenth * 2.1, 1.15, 'sawtooth');
    }
  }
}

type WheelMap = React.MutableRefObject<Record<string, (dir: number) => void>>;

function Label({
  x, y, text, color, size = 7, w = 80, align = 'center', weight = 700, spacing = '0.14em',
}: {
  x: number; y: number; text: string; color: string; size?: number; w?: number; align?: 'center' | 'left' | 'right'; weight?: number; spacing?: string;
}) {
  const left = align === 'center' ? x - w / 2 : align === 'left' ? x : x - w;
  return (
    <div
      style={{
        ...ABS,
        left,
        top: y - size / 2,
        width: w,
        textAlign: align,
        font: `${weight} ${size}px/1 ${FONT}`,
        letterSpacing: spacing,
        color,
        whiteSpace: 'nowrap',
        transform: 'translateZ(0.3px)',
        pointerEvents: 'none',
      }}
    >
      {text}
    </div>
  );
}

function KnobBody({ x, y, r, side, ink, bipolar, ticks = true }: { x: number; y: number; r: number; side: string; ink: string; bipolar?: boolean; ticks?: boolean }) {
  const marks = ticks ? Array.from({ length: 11 }, (_, i) => -135 + i * 27) : [];
  return (
    <>
      <div
        style={{
          ...at(x, y + 3.5, r * 2 + 12, r * 2 + 12, 0.12),
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(0,0,0,.5) 0, rgba(0,0,0,.28) 45%, rgba(0,0,0,0) 70%)', // taste-skill-ignore
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          ...at(x, y, r * 2 + 4, r * 2 + 4, 0.25),
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(0,0,0,.7) 60%, rgba(0,0,0,.25) 72%, rgba(255,255,255,.06) 76%, rgba(0,0,0,0) 80%)', // taste-skill-ignore
          pointerEvents: 'none',
        }}
      />
      {ticks && (
        <svg
          width={r * 2 + 16}
          height={r * 2 + 16}
          viewBox={`${-r - 8} ${-r - 8} ${r * 2 + 16} ${r * 2 + 16}`}
          style={{ ...at(x, y, r * 2 + 16, r * 2 + 16, 0.2), overflow: 'visible', pointerEvents: 'none' }}
          aria-hidden="true"
        >
          {marks.map((a, i) => {
            const rad = ((a - 90) * Math.PI) / 180;
            const r1 = r + 3;
            const r2 = r + (i === 0 || i === 10 || (bipolar && i === 5) ? 7 : 5);
            return <line key={i} x1={Math.cos(rad) * r1} y1={Math.sin(rad) * r1} x2={Math.cos(rad) * r2} y2={Math.sin(rad) * r2} stroke={ink} strokeWidth={0.9} opacity={0.55} />;
          })}
        </svg>
      )}
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          style={{
            ...at(x, y, r * 2, r * 2, 0.5 + i * 1.6),
            borderRadius: '50%',
            background: `linear-gradient(rgba(0,0,0,${(0.3 - i * 0.07).toFixed(2)}), rgba(0,0,0,${(0.3 - i * 0.07).toFixed(2)})), ${side}`, // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
      ))}
    </>
  );
}

const capStyle = (cap: string): React.CSSProperties => ({
  borderRadius: '50%',
  outline: 'none',
  touchAction: 'none',
  background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(255,255,255,.14) 64%, rgba(0,0,0,0) 70%), radial-gradient(circle at 38% 28%, rgba(255,255,255,.26), rgba(255,255,255,0) 50%), repeating-conic-gradient(from 0deg, rgba(0,0,0,.2) 0deg 3deg, rgba(255,255,255,.05) 3deg 6deg), ${cap}`, // taste-skill-ignore
  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.4), inset 0 1.5px 1px rgba(255,255,255,.22), inset 0 -2px 3px rgba(0,0,0,.4)', // taste-skill-ignore
});

function Knob({ id, x, y, r, value, def, onChange, label, aria, ink, cap, side, mark, bipolar, wheel, labelAt = 'below' }: {
  id: string; x: number; y: number; r: number; value: number; def: number; onChange: (v: number) => void; label: string; aria: string; ink: string; cap: string; side: string; mark: string; bipolar?: boolean; wheel: WheelMap; labelAt?: 'below' | 'left' | 'right';
}) {
  const drag = React.useRef<{ y: number; v: number } | null>(null);
  wheel.current[id] = (dir) => onChange(clamp(value + dir * 0.04, 0, 1));
  const ang = -135 + value * 270;
  return (
    <>
      <KnobBody x={x} y={y} r={r} side={side} ink={ink} bipolar={bipolar} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={aria}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        data-ctl={id}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { y: e.clientY, v: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          onChange(clamp(drag.current.v + (drag.current.y - e.clientY) / 140, 0, 1));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(def)}
        onKeyDown={(e) => {
          const s = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
          if (s) {
            e.preventDefault();
            onChange(clamp(value + s * 0.05, 0, 1));
          } else if (e.key === 'Home') onChange(def);
        }}
        style={{ ...at(x, y, r * 2, r * 2, 8.6), ...capStyle(cap), cursor: 'ns-resize' }}
      >
        <div
          style={{
            ...ABS,
            left: r - 1.1,
            top: 2,
            width: 2.2,
            height: r * 0.7,
            borderRadius: 2,
            background: mark,
            transformOrigin: `1.1px ${r - 2}px`,
            transform: `rotate(${ang}deg)`,
          }}
        />
      </div>
      {labelAt === 'below' ? (
        <Label x={x} y={y + r + 12} text={label} color={ink} size={6.5} />
      ) : (
        <Label x={labelAt === 'left' ? x - r - 9 : x + r + 9} y={y} text={label} color={ink} size={6.5} w={40} align={labelAt === 'left' ? 'right' : 'left'} />
      )}
    </>
  );
}

function Encoder({ id, x, y, r, index, count, onStep, aria, valueText, ink, cap, side, mark, wheel }: {
  id: string; x: number; y: number; r: number; index: number; count: number; onStep: (dir: number) => void; aria: string; valueText: string; ink: string; cap: string; side: string; mark: string; wheel: WheelMap;
}) {
  const drag = React.useRef<number | null>(null);
  wheel.current[id] = (dir) => onStep(-dir);
  return (
    <>
      <KnobBody x={x} y={y} r={r} side={side} ink={ink} ticks={false} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={aria}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={index + 1}
        aria-valuetext={valueText}
        data-ctl={id}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = e.clientY;
        }}
        onPointerMove={(e) => {
          if (drag.current == null) return;
          const dy = e.clientY - drag.current;
          if (Math.abs(dy) >= 16) {
            onStep(dy > 0 ? 1 : -1);
            drag.current = e.clientY;
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const s = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
          if (s) {
            e.preventDefault();
            onStep(s);
          }
        }}
        style={{ ...at(x, y, r * 2, r * 2, 8.6), ...capStyle(cap), cursor: 'ns-resize' }}
      >
        {Array.from({ length: 12 }, (_, k) => (
          <div
            key={k}
            style={{
              ...ABS,
              left: r - 0.6,
              top: 0,
              width: 1.2,
              height: 3,
              background: 'rgba(0,0,0,.45)',
              transformOrigin: `0.6px ${r}px`,
              transform: `rotate(${k * 30}deg)`,
            }}
          />
        ))}
        <div
          style={{
            ...ABS,
            left: r - 1.1,
            top: 2,
            width: 2.2,
            height: r * 0.55,
            borderRadius: 2,
            background: mark,
            transformOrigin: `1.1px ${r - 2}px`,
            transform: `rotate(${index * 36}deg)`,
            transition: 'transform 120ms ease-out',
          }}
        />
      </div>
    </>
  );
}

function Fader({ id, x, y, length, horizontal, value, onChange, aria, step, def, cap, capSide, line, ink, slot, wheel, capW, capD, ticks = 9 }: {
  id: string; x: number; y: number; length: number; horizontal?: boolean; value: number; onChange: (v: number) => void; aria: string; step: number; def: number; cap: string; capSide: string; line: string; ink: string; slot: string; wheel: WheelMap; capW: number; capD: number; ticks?: number;
}) {
  const slotRef = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<number | null>(null);
  wheel.current[id] = (dir) => onChange(clamp(value + dir * step * 2, 0, 1));

  const fromPointer = (e: React.PointerEvent) => {
    const r = slotRef.current?.getBoundingClientRect();
    if (!r) return value;
    return horizontal
      ? clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1)
      : clamp(1 - (e.clientY - r.top) / Math.max(1, r.height), 0, 1);
  };

  const along = horizontal ? -length / 2 + value * length : length / 2 - value * length;
  const cx = horizontal ? x + along : x;
  const cy = horizontal ? y : y + along;
  const bw = horizontal ? capW : capD;
  const bd = horizontal ? capD : capW;
  const hgt = 11;

  return (
    <>
      <div
        ref={slotRef}
        style={{
          ...at(x, y, horizontal ? length : 6, horizontal ? 6 : length, 0.2),
          borderRadius: 3,
          background: slot,
          boxShadow: 'inset 0 1px 2px rgba(0,0,0,.8), 0 1px 0 rgba(255,255,255,.07)', // taste-skill-ignore
          pointerEvents: 'none',
        }}
      />
      {Array.from({ length: ticks }, (_, i) => {
        const p = -length / 2 + (i * length) / (ticks - 1);
        const big = i === 0 || i === ticks - 1 || i === (ticks - 1) / 2;
        return (
          <div
            key={i}
            style={{
              ...(horizontal ? at(x + p, y + 12, 1, big ? 6 : 4, 0.2) : at(x - 13, y + p, big ? 6 : 4, 1, 0.2)), // taste-skill-ignore
              background: ink,
              opacity: 0.5,
              pointerEvents: 'none',
            }}
          />
        );
      })}
      <div
        role="slider"
        tabIndex={0}
        aria-label={aria}
        aria-orientation={horizontal ? 'horizontal' : 'vertical'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        data-ctl={id}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          const p = fromPointer(e);
          drag.current = Math.abs(p - value) < 0.12 ? value - p : 0;
          onChange(clamp(p + drag.current, 0, 1));
        }}
        onPointerMove={(e) => {
          if (drag.current == null) return;
          onChange(clamp(fromPointer(e) + drag.current, 0, 1));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(def)}
        onKeyDown={(e) => {
          const s = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
          if (s) {
            e.preventDefault();
            onChange(clamp(value + s * step, 0, 1));
          } else if (e.key === 'Home') onChange(def);
        }}
        style={{
          ...at(x, y, horizontal ? length + capW : capW + 6, horizontal ? capD + 6 : length + capW, 0.4),
          cursor: horizontal ? 'ew-resize' : 'ns-resize',
          outline: 'none',
          touchAction: 'none',
          borderRadius: 4,
        }}
      />
      <div style={{ ...P3D, left: cx - bw / 2, top: cy - bd / 2, width: bw, height: bd, pointerEvents: 'none' }}>
        <div
          style={{
            ...ABS,
            left: -5,
            top: -2,
            width: bw + 10,
            height: bd + 8,
            borderRadius: 6,
            transform: 'translateZ(0.3px)',
            background: 'radial-gradient(ellipse at 50% 60%, rgba(0,0,0,.55), rgba(0,0,0,.25) 50%, rgba(0,0,0,0) 72%)', // taste-skill-ignore
          }}
        />
        <div
          style={{
            ...ABS,
            left: 0,
            top: bd - hgt,
            width: bw,
            height: hgt,
            transformOrigin: '50% 100%',
            transform: 'rotateX(-90deg)',
            background: `linear-gradient(180deg, rgba(255,255,255,.12), rgba(0,0,0,.25)), ${capSide}`, // taste-skill-ignore
          }}
        />
        <div style={{ ...ABS, left: 0, top: 0, width: hgt, height: bd, transformOrigin: '0 50%', transform: 'rotateY(-90deg)', background: capSide }} />
        <div style={{ ...ABS, left: bw - hgt, top: 0, width: hgt, height: bd, transformOrigin: '100% 50%', transform: 'rotateY(90deg)', background: capSide }} />
        <div
          style={{
            ...ABS,
            left: 0,
            top: 0,
            width: bw,
            height: bd,
            borderRadius: 2,
            transform: `translateZ(${hgt}px)`,
            background: `${horizontal ? 'linear-gradient(90deg' : 'linear-gradient(180deg'}, rgba(0,0,0,.3), rgba(255,255,255,.12) 45%, rgba(0,0,0,.3)), repeating-linear-gradient(${horizontal ? '90deg' : '0deg'}, rgba(0,0,0,.18) 0 1px, rgba(255,255,255,0) 1px 3px), ${cap}`, // taste-skill-ignore
            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.4)', // taste-skill-ignore
          }}
        >
          <div
            style={{
              ...ABS,
              ...(horizontal ? { left: bw / 2 - 1, top: 2, width: 2, height: bd - 4 } : { left: 2, top: bd / 2 - 1, width: bw - 4, height: 2 }),
              background: line,
              borderRadius: 1,
            }}
          />
        </div>
      </div>
    </>
  );
}

function Pad({ x, y, w, h, round, top, side, glow, lit, blink, onPress, aria, pressedState, children, blinkName }: {
  x: number; y: number; w: number; h: number; round?: boolean; top: string; side: string; glow?: RGB; lit?: number; blink?: boolean; onPress: () => void; aria: string; pressedState?: boolean; children?: React.ReactNode; blinkName: string;
}) {
  const [down, setDown] = React.useState(false);
  const radius = round ? '50%' : 4;
  const l = clamp(lit ?? 0, 0, 1);
  return (
    <>
      <div
        style={{
          ...at(x, y, w + 5, h + 5, 0.12),
          borderRadius: round ? '50%' : 6,
          background: 'rgba(0,0,0,.55)',
          boxShadow: 'inset 0 1.5px 2px rgba(0,0,0,.85), 0 1px 0 rgba(255,255,255,.07)', // taste-skill-ignore
          pointerEvents: 'none',
        }}
      />
      {[0.5, 2, 3.5].map((z, k) => (
        <div
          key={z}
          style={{
            ...at(x, y, w, h, z),
            borderRadius: radius,
            background: k === 2 ? side : `linear-gradient(rgba(0,0,0,${k === 0 ? 0.3 : 0.15}), rgba(0,0,0,${k === 0 ? 0.3 : 0.15})), ${side}`, // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
      ))}
      <div
        role="button"
        tabIndex={0}
        aria-label={aria}
        aria-pressed={pressedState}
        onPointerDown={(e) => {
          e.stopPropagation();
          setDown(true);
          onPress();
        }}
        onPointerUp={() => setDown(false)}
        onPointerLeave={() => setDown(false)}
        onPointerCancel={() => setDown(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!e.repeat) onPress();
          }
        }}
        style={{
          ...at(x, y, w, h, down ? 3.2 : 5),
          borderRadius: radius,
          cursor: 'pointer',
          outline: 'none',
          background: `radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.1), rgba(255,255,255,0) 70%), ${MATTE}, ${top}`, // taste-skill-ignore
          boxShadow: glow && l > 0 // taste-skill-ignore
            ? `inset 0 0 0 1.5px ${alpha(glow, 0.55 + 0.45 * l)}, inset 0 0 ${8 * l}px ${alpha(glow, 0.6 * l)}, 0 0 ${14 * l}px ${alpha(glow, 0.55 * l)}, inset 0 1px 0 rgba(255,255,255,.18)`
            : 'inset 0 0 0 1px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.12), inset 0 -1.5px 2px rgba(0,0,0,.3)',
          animation: blink ? `${blinkName} 0.9s steps(1, end) infinite` : undefined,
          transition: 'transform 60ms ease-out, box-shadow 120ms, background 120ms',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          userSelect: 'none',
        }}
      >
        {children}
      </div>
    </>
  );
}

type Deck = {
  playing: boolean;
  holding: boolean;
  beat0: number;
  t0: number;
  rate: number;
  sched: number;
  cue: number;
  grab: number | null;
};

type Loop = { on: boolean; start: number; len: number };
type Eq = { gain: number; hi: number; mid: number; low: number; color: number };

const nowS = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const eqDb = (v: number) => (v < 0.5 ? (v - 0.5) * 2 * 30 : (v - 0.5) * 2 * 6);
const eqLin = (v: number) => (v < 0.5 ? v * 2 : 1 + (v - 0.5) * 0.6);
const trimOf = (v: number) => 0.25 + v * 1.07;
const xfOf = (deck: number, x: number) => (deck === 0 ? Math.cos(((x + 1) * Math.PI) / 4) : Math.sin(((x + 1) * Math.PI) / 4));
const lpHz = (c: number) => (c < 0.48 ? 160 * Math.pow(20000 / 160, c / 0.48) : 20000);
const hpHz = (c: number) => (c > 0.52 ? 20 * Math.pow(100, (c - 0.52) / 0.48) : 20);
const filterLevel = (c: number) => (c < 0.48 ? 0.35 + 0.65 * (c / 0.48) : c > 0.52 ? 1 - 0.6 * ((c - 0.52) / 0.48) : 1);

function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; // taste-skill-ignore
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

export function DjConsoleHero({
  tracks,
  quickCuts,
  bodyColor = '#0D0D10',
  panelColor = '#191920',
  accentColor = '#D91928',
  deckAColor = '#F43F5E',
  deckBColor = '#FBBF24',
  displayColor = '#FFFFFF',
  knobColor = '#2E2F37',
  platterColor = '#D1D5DB',
  brandName = 'NICE',
  modelName = 'UNUSUAL-27',
  size = 900,
  tilt = true,
  sound = true,
}: DjConsoleHeroProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const blinkName = `djblink${uid}`;

  const body = parseColor(bodyColor, [13, 13, 16]);
  const panel = parseColor(panelColor, [25, 25, 32]);
  const accent = parseColor(accentColor, [217, 25, 40]);
  const deckC: [RGB, RGB] = [parseColor(deckAColor, [244, 63, 94]), parseColor(deckBColor, [251, 191, 36])];
  const lcd = parseColor(displayColor, [255, 255, 255]);
  const knob = parseColor(knobColor, [46, 47, 55]);
  const metal = parseColor(platterColor, [209, 213, 219]);
  const lightPanel = luma(panel) > 140;
  const ink = lightPanel ? alpha([20, 20, 24], 0.7) : alpha(WHITE, 0.72);
  const inkSoft = lightPanel ? alpha([20, 20, 24], 0.42) : alpha(WHITE, 0.44);
  const lightKnob = luma(knob) > 150;
  const knobMark = lightKnob ? '#1b1b1e' : '#FFFFFF';
  const px = clamp(size, 300, 1700);

  const lib = tracks;
  const nyeIndex = Math.max(0, lib.findIndex((t) => t.id === '2026-12-31'));

  const [loaded, setLoaded] = React.useState<[number, number]>([0, nyeIndex]);
  const [activeSerata, setActiveSerata] = React.useState<number>(0);
  const [playing, setPlaying] = React.useState<[boolean, boolean]>([false, false]);
  const [pitch, setPitch] = React.useState<[number, number]>([0, 0]);
  const [synced, setSynced] = React.useState<[boolean, boolean]>([false, false]);
  const [faders, setFaders] = React.useState<[number, number]>([0.85, 0.82]);
  const [xfade, setXfade] = React.useState(-0.35);
  const [eq, setEq] = React.useState<[Eq, Eq]>([
    { gain: 0.72, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
    { gain: 0.72, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
  ]);
  const [master, setMaster] = React.useState(0.78);
  const [padMode, setPadMode] = React.useState<['cue' | 'jump', 'cue' | 'jump']>(['cue', 'cue']);
  const [lastCue, setLastCue] = React.useState<[number, number]>([-1, -1]);
  const [sel, setSel] = React.useState(0);
  const [toast, setToast] = React.useState<string | null>(null);
  const [fit, setFit] = React.useState(1);
  const [reduced, setReduced] = React.useState(false);
  const [, rerender] = React.useReducer((n: number) => n + 1, 0);

  const bpm = [lib[loaded[0]].bpm, lib[loaded[1]].bpm];

  const rootRef = React.useRef<HTMLDivElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const sceneRef = React.useRef<HTMLDivElement>(null);
  const crateRef = React.useRef<HTMLDivElement>(null);
  const platterRef = React.useRef<(HTMLDivElement | null)[]>([null, null]);
  const jogRef = React.useRef<(HTMLDivElement | null)[]>([null, null]);
  const zoomRef = React.useRef<(SVGGElement | null)[]>([null, null]);
  const ovRef = React.useRef<(SVGRectElement | null)[]>([null, null]);
  const ovHeadRef = React.useRef<(SVGRectElement | null)[]>([null, null]);
  const progRef = React.useRef<(SVGCircleElement | null)[]>([null, null]);
  const remainRef = React.useRef<(HTMLSpanElement | null)[]>([null, null]);
  const elapsedRef = React.useRef<(HTMLSpanElement | null)[]>([null, null]);
  const barRef = React.useRef<(HTMLSpanElement | null)[]>([null, null]);
  const phaseRef = React.useRef<(HTMLDivElement | null)[][]>([[], []]);
  const vuRef = React.useRef<(HTMLDivElement | null)[][]>([[], []]);
  const ringRef = React.useRef<(HTMLDivElement | null)[]>([null, null]);
  const rafRef = React.useRef<number | null>(null);
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = React.useRef(true);
  const wheelMap = React.useRef<Record<string, (dir: number) => void>>({});
  const vuLevel = React.useRef([0, 0]);
  const sectionRef = React.useRef([-1, -1]);

  const decks = React.useRef<Deck[]>([
    { playing: false, holding: false, beat0: 32, t0: 0, rate: bpm[0] / 60, sched: 128, cue: 32, grab: null },
    { playing: false, holding: false, beat0: 32, t0: 0, rate: bpm[1] / 60, sched: 128, cue: 32, grab: null },
  ]);
  const loops = React.useRef<Loop[]>([
    { on: false, start: 0, len: 4 },
    { on: false, start: 0, len: 4 },
  ]);

  const live = React.useRef({ bpm, pitch, faders, xfade, eq, master, sound, lib, loaded });
  live.current = {
    bpm,
    pitch: live.current.pitch,
    faders,
    xfade,
    eq,
    master,
    sound,
    lib,
    loaded: live.current.loaded,
  };

  const audio = React.useRef<{
    ctx: AudioContext;
    noise: AudioBuffer;
    input: GainNode[];
    low: BiquadFilterNode[];
    mid: BiquadFilterNode[];
    high: BiquadFilterNode[];
    lp: BiquadFilterNode[];
    hp: BiquadFilterNode[];
    chan: GainNode[];
    master: GainNode;
  } | null>(null);

  const posOf = React.useCallback((i: number, t = nowS()) => {
    const d = decks.current[i];
    const p = d.beat0 + (d.playing && !d.holding ? (t - d.t0) * d.rate : 0);
    return clamp(p, 0, LEN_BEATS);
  }, []);

  const rateOf = (i: number) => (live.current.bpm[i] * (1 + live.current.pitch[i])) / 60;

  const anchor = React.useCallback(
    (i: number, pos?: number) => {
      const d = decks.current[i];
      const p = clamp(pos ?? posOf(i), 0, LEN_BEATS);
      d.beat0 = p;
      d.t0 = nowS();
      d.rate = rateOf(i);
      d.sched = Math.ceil(p * 4 - 1e-6);
    },
    [posOf]
  );

  const applyMix = React.useCallback(() => {
    const a = audio.current;
    if (!a) return;
    const L = live.current;
    const t = a.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const e = L.eq[i];
      a.low[i].gain.setTargetAtTime(eqDb(e.low), t, 0.02);
      a.mid[i].gain.setTargetAtTime(eqDb(e.mid), t, 0.02);
      a.high[i].gain.setTargetAtTime(eqDb(e.hi), t, 0.02);
      a.lp[i].frequency.setTargetAtTime(lpHz(e.color), t, 0.03);
      a.hp[i].frequency.setTargetAtTime(hpHz(e.color), t, 0.03);
      const g = trimOf(e.gain) * Math.pow(L.faders[i], 1.5) * xfOf(i, L.xfade);
      a.chan[i].gain.setTargetAtTime(g, t, 0.02);
    }
    a.master.gain.setTargetAtTime(L.sound ? L.master * L.master * 0.55 : 0, t, 0.03);
  }, []);

  const ensureAudio = React.useCallback(() => {
    if (!live.current.sound || typeof window === 'undefined') return;
    try {
      if (!audio.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const ch = noise.getChannelData(0);
        for (let k = 0; k < ch.length; k++) ch[k] = Math.random() * 2 - 1;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        const masterG = ctx.createGain();
        masterG.gain.value = 0;
        masterG.connect(comp).connect(ctx.destination);
        const mk = () => {
          const input = ctx.createGain();
          const low = ctx.createBiquadFilter();
          low.type = 'lowshelf';
          low.frequency.value = 220;
          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.frequency.value = 1000;
          mid.Q.value = 0.8;
          const high = ctx.createBiquadFilter();
          high.type = 'highshelf';
          high.frequency.value = 3800;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 20000;
          lp.Q.value = 2.2;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 20;
          hp.Q.value = 2.2;
          const chan = ctx.createGain();
          chan.gain.value = 0;
          input.connect(low).connect(mid).connect(high).connect(lp).connect(hp).connect(chan).connect(masterG);
          return { input, low, mid, high, lp, hp, chan };
        };
        const a = mk();
        const b = mk();
        audio.current = {
          ctx,
          noise,
          input: [a.input, b.input],
          low: [a.low, b.low],
          mid: [a.mid, b.mid],
          high: [a.high, b.high],
          lp: [a.lp, b.lp],
          hp: [a.hp, b.hp],
          chan: [a.chan, b.chan],
          master: masterG,
        };
        applyMix();
      }
      if (audio.current.ctx.state === 'suspended') void audio.current.ctx.resume();
    } catch {
      /* audio optional */
    }
  }, [applyMix]);

  React.useEffect(() => {
    applyMix();
  }, [eq, faders, xfade, master, sound, applyMix]);

  const paint = React.useCallback(
    (t: number) => {
      const L = live.current;
      for (let i = 0; i < 2; i++) {
        const pos = posOf(i, t);
        const b = L.bpm[i];
        const trackSec = (pos * 60) / b;
        const ang = (trackSec * PLATTER_DPS) % 360;
        const pl = platterRef.current[i];
        if (pl) pl.style.transform = `rotate(${ang.toFixed(2)}deg)`;
        const zw = zoomRef.current[i];
        if (zw) zw.setAttribute('transform', `translate(${(ZW / 2 - pos * PPB).toFixed(2)} 0)`);
        const frac = pos / LEN_BEATS;
        const ov = ovRef.current[i];
        if (ov) ov.setAttribute('width', (OVW * frac).toFixed(2));
        const oh = ovHeadRef.current[i];
        if (oh) oh.setAttribute('x', (OVW * frac - 0.5).toFixed(2));
        const pr = progRef.current[i];
        if (pr) pr.setAttribute('stroke-dashoffset', (175.9 * (1 - frac)).toFixed(2));
        const total = (LEN_BEATS * 60) / b;
        const rate = 1 + L.pitch[i];
        const rm = remainRef.current[i];
        const rtxt = `-${fmtTime((total - trackSec) / rate)}`;
        if (rm && rm.textContent !== rtxt) rm.textContent = rtxt;
        const el = elapsedRef.current[i];
        const etxt = fmtTime(trackSec / rate);
        if (el && el.textContent !== etxt) el.textContent = etxt;
        const bar = Math.floor(pos / 4);
        const btxt = `${String(Math.min(BARS, bar + 1)).padStart(2, '0')}.${Math.floor(pos % 4) + 1}`; // taste-skill-ignore
        const bt = barRef.current[i];
        if (bt && bt.textContent !== btxt) bt.textContent = btxt;

        const d = decks.current[i];
        const beatIdx = Math.floor(pos) % 4;
        phaseRef.current[i].forEach((box, k) => {
          if (box) box.style.opacity = k === beatIdx ? '1' : '0.22';
        });

        let lvl = 0;
        if (d.playing && !d.holding && pos < LEN_BEATS) {
          const f = pos - Math.floor(pos);
          const sec = sectionOf(bar);
          const pulse = sec === 2 ? 0.55 + 0.1 * Math.sin(pos * 6) : 0.5 + 0.5 * Math.exp(-f * 5);
          const e = L.eq[i];
          const tone = (eqLin(e.low) * 0.5 + eqLin(e.mid) * 0.3 + eqLin(e.hi) * 0.2) * 0.95 * filterLevel(e.color);
          lvl = energy(L.loaded[i], Math.floor(pos)) * pulse * tone * trimOf(e.gain) * Math.pow(L.faders[i], 1.5) * xfOf(i, L.xfade) * 2.5;
        }
        vuLevel.current[i] += (lvl - vuLevel.current[i]) * (lvl > vuLevel.current[i] ? 0.6 : 0.12);
        const lit = Math.round(clamp(vuLevel.current[i], 0, 1) * 10);
        vuRef.current[i].forEach((led, k) => {
          if (led) led.style.opacity = k < lit ? '1' : '0.14';
        });
        const ring = ringRef.current[i];
        if (ring) ring.style.opacity = d.playing ? (0.55 + 0.45 * Math.exp(-(pos % 1) * 4)).toFixed(3) : '0.25';

        const sec = sectionOf(bar);
        if (sec !== sectionRef.current[i]) {
          sectionRef.current[i] = sec;
          rerender();
        }
      }
    },
    [posOf]
  );

  const schedule = React.useCallback(
    (t: number) => {
      const a = audio.current;
      for (let i = 0; i < 2; i++) {
        const d = decks.current[i];
        if (!d.playing || d.holding) continue;
        if (!a || a.ctx.state !== 'running' || !live.current.sound) {
          d.sched = Math.ceil(posOf(i, t) * 4 - 1e-6);
          continue;
        }
        const lp = loops.current[i];
        const end = lp.on ? Math.min(LEN_BEATS, lp.start + lp.len) : LEN_BEATS;
        const off = a.ctx.currentTime - t;
        const horizon = t + 0.12;
        const voice: Voice = { ctx: a.ctx, out: a.input[i], noise: a.noise };
        const tk = live.current.lib[live.current.loaded[i]];
        for (let guard = 0; guard < 64; guard++) {
          const beat = d.sched / 4;
          const when = d.t0 + (beat - d.beat0) / d.rate;
          if (when > horizon || beat >= end - 1e-6) break;
          if (when >= t - 0.03) playStep(tk, voice, d.sched, Math.max(a.ctx.currentTime, when + off), 0.25 / d.rate);
          d.sched++;
        }
      }
    },
    [posOf]
  );

  const tick = React.useCallback(() => {
    const t = nowS();
    let busy = false;
    for (let i = 0; i < 2; i++) {
      const d = decks.current[i];
      const lp = loops.current[i];
      if (d.playing && !d.holding && lp.on) {
        const p = posOf(i, t);
        const end = lp.start + lp.len;
        if (p >= end) anchor(i, lp.start + ((p - lp.start) % lp.len));
      }
      if (d.playing && !d.holding && posOf(i, t) >= LEN_BEATS) {
        d.beat0 = LEN_BEATS;
        d.playing = false;
        setPlaying((p) => (i === 0 ? [false, p[1]] : [p[0], false]));
      }
      if (d.playing || d.holding) busy = true;
    }
    schedule(t);
    if (visibleRef.current) paint(t);
    const meters = vuLevel.current[0] > 0.01 || vuLevel.current[1] > 0.01;
    if (busy || meters) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = null;
    }
  }, [anchor, paint, posOf, schedule]);

  const ensureLoop = React.useCallback(() => {
    if (rafRef.current == null && typeof window !== 'undefined') rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  useIsoLayoutEffect(() => {
    paint(nowS());
  });

  const setDeckPlaying = (i: number, on: boolean) => {
    const d = decks.current[i];
    if (on === d.playing) return;
    if (on) {
      let p = posOf(i);
      if (p >= LEN_BEATS - 0.01) p = d.cue;
      d.playing = true;
      anchor(i, p);
    } else {
      d.beat0 = posOf(i);
      d.playing = false;
    }
    setPlaying((prev) => (i === 0 ? [on, prev[1]] : [prev[0], on]));
    ensureLoop();
  };

  const togglePlay = (i: number) => {
    ensureAudio();
    setDeckPlaying(i, !decks.current[i].playing);
  };

  const cuePress = (i: number) => {
    ensureAudio();
    const d = decks.current[i];
    if (d.playing) {
      setDeckPlaying(i, false);
      d.beat0 = d.cue;
    } else {
      const p = posOf(i);
      if (Math.abs(p - d.cue) > 0.01) d.cue = Math.floor(p * 4) / 4;
      d.beat0 = d.cue;
    }
    loops.current[i].on = false;
    rerender();
    paint(nowS());
  };

  const hotCue = (i: number, k: number) => {
    ensureAudio();
    loops.current[i].on = false;
    anchor(i, HOT_CUES[k] * 4);
    setLastCue((c) => (i === 0 ? [k, c[1]] : [c[0], k]));
    if (!decks.current[i].playing) setDeckPlaying(i, true);
    paint(nowS());
  };

  const beatJump = (i: number, n: number) => {
    ensureAudio();
    const lp = loops.current[i];
    const p = posOf(i);
    const np = clamp(p + n, 0, LEN_BEATS - 0.01);
    if (lp.on) lp.start = clamp(lp.start + (np - p), 0, LEN_BEATS - lp.len);
    anchor(i, np);
    rerender();
    paint(nowS());
  };

  const loopToggle = (i: number) => {
    ensureAudio();
    const lp = loops.current[i];
    if (lp.on) lp.on = false;
    else {
      lp.start = Math.min(Math.floor(posOf(i) + 1e-6), LEN_BEATS - lp.len);
      lp.on = true;
    }
    rerender();
  };

  const loopSize = (i: number, f: number) => {
    const lp = loops.current[i];
    lp.len = clamp(lp.len * f, 1, 32);
    if (lp.on) lp.start = Math.min(lp.start, LEN_BEATS - lp.len);
    rerender();
  };

  const setPitchFor = (i: number, p: number, keepSync = false) => {
    const v = clamp(p, -PITCH_RANGE, PITCH_RANGE);
    const pos = posOf(i);
    live.current.pitch = i === 0 ? [v, live.current.pitch[1]] : [live.current.pitch[0], v];
    anchor(i, pos);
    setPitch(live.current.pitch as [number, number]);
    if (!keepSync) setSynced((s) => (i === 0 ? [false, s[1]] : [s[0], false]));
  };

  const sync = (i: number) => {
    const j = 1 - i;
    const target = live.current.bpm[j] * (1 + live.current.pitch[j]);
    setPitchFor(i, target / live.current.bpm[i] - 1, true);
    if (decks.current[j].playing && decks.current[i].playing) {
      const pi = posOf(i);
      const pj = posOf(j);
      let np = Math.floor(pi) + (pj - Math.floor(pj));
      if (np - pi > 0.5) np -= 1;
      if (pi - np > 0.5) np += 1;
      anchor(i, np);
    }
    setSynced((s) => (i === 0 ? [true, s[1]] : [s[0], true]));
  };

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };

  const loadDeck = (i: number, trackIdx = sel, autoStart = false) => {
    const letter = i === 0 ? 'A' : 'B';
    if (!autoStart && decks.current[i].playing) {
      flash(`Deck ${letter} in riproduzione: metti in pausa per cambiare`);
      return;
    }
    const next: [number, number] = i === 0 ? [trackIdx, live.current.loaded[1]] : [live.current.loaded[0], trackIdx];
    live.current.loaded = next;
    live.current.bpm = [lib[next[0]].bpm, lib[next[1]].bpm];
    const d = decks.current[i];
    const startBeat = autoStart ? 32 : 0; // Start directly in GROOVE when selecting a serata!
    d.beat0 = startBeat;
    d.cue = startBeat;
    d.holding = false;
    d.grab = null;
    loops.current[i].on = false;
    vuLevel.current[i] = 0;
    setLoaded(next);
    setSel(trackIdx);
    setLastCue((c) => (i === 0 ? [-1, c[1]] : [c[0], -1]));
    setSynced((s) => (i === 0 ? [false, s[1]] : [s[0], false]));
    const tk = lib[trackIdx];
    flash(`${tk.dayName.toUpperCase()} ${tk.dateShort} · ${tk.title}`);
    if (autoStart) {
      ensureAudio();
      // Ensure Deck A is audible via crossfader & fader when picking a serata
      if (i === 0 && live.current.xfade > 0.4) {
        setXfade(-0.5);
      }
      d.playing = true;
      anchor(i, startBeat);
      setPlaying((prev) => (i === 0 ? [true, prev[1]] : [prev[0], true]));
      ensureLoop();
    } else {
      paint(nowS());
    }
  };

  const selectSerata = (index: number) => {
    setActiveSerata(index);
    loadDeck(0, index, true);
  };

  const angleAt = (i: number, e: React.PointerEvent) => {
    const r = jogRef.current[i]?.getBoundingClientRect();
    if (!r) return 0;
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    return (Math.atan2(ny, nx) * 180) / Math.PI;
  };
  const onJogDown = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    ensureAudio();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const d = decks.current[i];
    d.beat0 = posOf(i);
    d.holding = true;
    d.grab = angleAt(i, e);
    ensureLoop();
  };
  const onJogMove = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const d = decks.current[i];
    if (d.grab == null) return;
    const a = angleAt(i, e);
    let delta = a - d.grab;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.grab = a;
    d.beat0 = clamp(d.beat0 + ((delta / PLATTER_DPS) * live.current.bpm[i]) / 60, 0, LEN_BEATS);
    if (!d.playing) paint(nowS());
  };
  const onJogUp = (i: number) => () => {
    const d = decks.current[i];
    if (d.grab == null) return;
    d.grab = null;
    d.holding = false;
    anchor(i, d.beat0);
    rerender();
    ensureLoop();
  };
  const onJogKey = (i: number) => (e: React.KeyboardEvent) => {
    const s = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!s) return;
    e.preventDefault();
    anchor(i, posOf(i) + s * 0.5);
    paint(nowS());
    rerender();
  };

  React.useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    setReduced(!!mq?.matches);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
      audio.current?.ctx.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  React.useEffect(() => {
    anchor(0, posOf(0));
    anchor(1, posOf(1));
  }, [bpm[0], bpm[1], anchor, posOf]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([entry]) => {
        visibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) ensureLoop();
      });
      io.observe(el);
    }
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(([entry]) => {
        const w = entry.contentRect.width;
        setFit(w > 0 ? Math.min(1, (w - 24) / px) : 1);
      });
      ro.observe(el);
    }
    return () => {
      io?.disconnect();
      ro?.disconnect();
    };
  }, [ensureLoop, px]);

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-ctl]') as HTMLElement | null;
      if (!target) return;
      const fn = wheelMap.current[target.dataset.ctl || ''];
      if (!fn) return;
      e.preventDefault();
      fn(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const s = (px / BASE_W) * fit;
  const sceneTransform = (tx: number, ty: number) =>
    `translate3d(0, ${(OFFSET_Y * s).toFixed(1)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, ${s.toFixed(4)}) rotateX(${(TILT_X - ty * 5).toFixed(2)}deg) rotateZ(${(tx * 3).toFixed(2)}deg)`;
  const setLight = (el: HTMLElement, tx: number, ty: number) => {
    el.style.setProperty('--dj-glare', `${(55 - tx * 45).toFixed(1)}%`);
    el.style.setProperty('--dj-sx', `${(50 - tx * 30).toFixed(1)}%`);
    el.style.setProperty('--dj-sy', `${(30 - ty * 25).toFixed(1)}%`);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tilt || reduced || e.pointerType === 'touch' || !sceneRef.current) return;
    if (e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    const tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    const ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    sceneRef.current.style.transform = sceneTransform(tx, ty);
    setLight(sceneRef.current, tx, ty);
  };
  const onPointerLeave = () => {
    if (!sceneRef.current) return;
    sceneRef.current.style.transform = sceneTransform(0, 0);
    setLight(sceneRef.current, 0, 0);
  };

  const top = mix(panel, WHITE, lightPanel ? 0 : 0.02);
  const mixerTop = mix(panel, BLACK, 0.18);
  const front = mix(body, BLACK, 0.05);
  const side = mix(body, BLACK, 0.3);
  const slot = '#070708';
  const knobSide = mix(knob, BLACK, 0.45);
  const knobCap = mix(knob, WHITE, lightKnob ? 0 : 0.05);
  const capSide = mix(knob, BLACK, 0.35);
  const rubber = mix(panel, BLACK, 0.42);
  const rubberSide = mix(panel, BLACK, 0.62);
  const kp = { ink, cap: knobCap, side: knobSide, mark: knobMark, wheel: wheelMap } as const;

  const setEqFor = (i: number, k: keyof Eq) => (v: number) =>
    setEq((prev) => {
      const next: [Eq, Eq] = [{ ...prev[0] }, { ...prev[1] }];
      next[i][k] = v;
      return next;
    });

  const zooms = React.useMemo(() => lib.map((_, k) => zoomPath(k, 20)), [lib]);
  const overviews = React.useMemo(() => lib.map((_, k) => overviewPath(k, 10)), [lib]);

  const smallText = (txt: string, color: string, sz = 6) => (
    <span style={{ font: `800 ${sz}px/1 ${FONT}`, letterSpacing: '0.1em', color, whiteSpace: 'nowrap' }}>{txt}</span>
  );

  // Show 4 visible rows in the LCD browser window centered around sel
  const browserStart = clamp(sel - 1, 0, Math.max(0, lib.length - 4));
  const visibleTracks = lib.slice(browserStart, browserStart + 4).map((tk, offset) => ({ tk, k: browserStart + offset }));

  const renderScreen = () => {
    const lcdA = (o: number) => alpha(lcd, o);
    const backY = SCR.y + SCR.h - SCR_RUN;
    const housing = mix(body, BLACK, 0.15);
    return (
      <>
        <div
          style={{
            ...ABS,
            left: SCR.x - 10,
            top: backY - 4,
            width: SCR.w + 20,
            height: SCR_RUN + 22,
            transform: 'translateZ(0.1px)',
            borderRadius: 14,
            background: 'radial-gradient(ellipse at 50% 70%, rgba(0,0,0,.55), rgba(0,0,0,.3) 55%, rgba(0,0,0,0) 75%)', // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
        {[0, 1].map((k) => (
          <div
            key={k}
            style={{
              ...ABS,
              left: k === 0 ? SCR.x : SCR.x + SCR.w - SCR_RISE,
              top: backY,
              width: SCR_RISE,
              height: SCR_RUN,
              transformOrigin: k === 0 ? '0 50%' : '100% 50%',
              transform: k === 0 ? 'rotateY(-90deg)' : 'rotateY(90deg)',
              clipPath:
                k === 0
                  ? `polygon(0 0, ${SCR_RISE}px 0, ${SCR_LIP}px 100%, 0 100%)`
                  : `polygon(100% 0, 0 0, ${SCR_RISE - SCR_LIP}px 100%, 100% 100%)`,
              background: `linear-gradient(${k === 0 ? '90deg' : '270deg'}, rgba(0,0,0,.35), rgba(255,255,255,.06)), ${BRUSH}, ${k === 0 ? mix(body, BLACK, 0.4) : mix(body, BLACK, 0.25)}`, // taste-skill-ignore
              pointerEvents: 'none',
            }}
          />
        ))}
        <div
          style={{
            ...ABS,
            left: SCR.x,
            top: SCR.y + SCR.h - SCR_LIP,
            width: SCR.w,
            height: SCR_LIP,
            transformOrigin: '50% 100%',
            transform: 'rotateX(-90deg)',
            background: `linear-gradient(180deg, rgba(255,255,255,.16), rgba(0,0,0,.3)), ${housing}`, // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            ...ABS,
            left: SCR.x,
            top: SCR.y,
            width: SCR.w,
            height: SCR.h,
            transformOrigin: '50% 100%',
            transform: `translateZ(${SCR_LIP}px) rotateX(${-SCR_TILT}deg)`,
            borderRadius: '10px 10px 4px 4px',
            background: `linear-gradient(180deg, rgba(255,255,255,.07), rgba(255,255,255,0) 30%), ${MATTE}, ${housing}`, // taste-skill-ignore
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 0 1px rgba(0,0,0,.5)', // taste-skill-ignore
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              ...ABS,
              left: 6,
              top: 6,
              width: ZW,
              height: SCR.h - 12,
              borderRadius: 3,
              overflow: 'hidden',
              background: 'linear-gradient(180deg, #0c1016, #07090c)', // taste-skill-ignore
              color: lcdA(0.92),
              fontFamily: FONT,
            }}
          >
            <div
              style={{
                ...ABS,
                left: 6,
                right: 6,
                top: 3,
                height: 9,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                font: `800 6px/9px ${FONT}`,
                letterSpacing: '0.12em',
              }}
            >
              <span>{brandName.slice(0, 12).toUpperCase()}</span>
              <span style={{ color: lcdA(0.55) }}>{modelName.slice(0, 12).toUpperCase()}</span>
              <span style={{ marginLeft: 'auto', color: lcdA(0.55) }}>DIC 2026 · {lib.length} SERATE</span>
            </div>

            {[0, 1].map((i) => {
              const lp = loops.current[i];
              const dc = deckC[i];
              return (
                <svg key={i} width={ZW} height={24} viewBox={`0 0 ${ZW} 24`} style={{ ...ABS, left: 0, top: 15 + i * 26 }} aria-hidden="true">
                  <rect x={0} y={0} width={ZW} height={24} fill="rgba(255,255,255,.025)" />
                  <g ref={(el) => { zoomRef.current[i] = el; }}>
                    {lp.on && (
                      <rect x={lp.start * PPB} y={0} width={lp.len * PPB} height={24} fill={alpha(accent, 0.22)} stroke={alpha(accent, 0.9)} strokeWidth={0.8} />
                    )}
                    <path d={Array.from({ length: BARS }, (_, b) => `M${b * 4 * PPB} 0V24`).join('')} stroke="rgba(255,255,255,.12)" strokeWidth={0.6} />
                    <path d={zooms[loaded[i]]} stroke={alpha(dc, 0.9)} strokeWidth={1.1} transform="translate(0 2)" />
                    {HOT_CUES.map((bar, k) => (
                      <path key={k} d={`M${bar * 4 * PPB} 0 l5 0 l-5 6 z`} fill={alpha(SECTION_RGB[sectionOf(bar)], 1)} />
                    ))}
                    <path d={`M${decks.current[i].cue * PPB} 24 l5 0 l-5 -6 z`} fill={alpha(accent, 1)} />
                  </g>
                  <rect x={ZW / 2 - 0.75} y={0} width={1.5} height={24} fill="rgba(255,255,255,.95)" />
                  <rect x={3} y={3} width={9} height={9} rx={1.5} fill={alpha(dc, 1)} />
                  <text x={7.5} y={10.2} textAnchor="middle" fontSize={7} fontWeight={800} fontFamily={FONT} fill="#07090B">
                    {i === 0 ? 'A' : 'B'}
                  </text>
                </svg>
              );
            })}

            <div style={{ ...ABS, left: 0, top: 68, width: ZW, height: 6 }}>
              {[0, 1].map((i) =>
                Array.from({ length: 4 }, (_, k) => (
                  <div
                    key={`${i}${k}`}
                    ref={(el) => { phaseRef.current[i][k] = el; }}
                    style={{
                      ...ABS,
                      left: (i === 0 ? 10 : ZW / 2 + 22) + k * 29,
                      top: 0,
                      width: 26,
                      height: 5,
                      borderRadius: 1,
                      background: alpha(deckC[i], 1),
                      opacity: 0.22,
                    }}
                  />
                ))
              )}
              <div style={{ ...ABS, left: ZW / 2 - 18, top: 0, width: 36, textAlign: 'center', font: `800 5px/5px ${FONT}`, letterSpacing: '0.14em', color: lcdA(0.4) }}>
                PHASE
              </div>
            </div>

            {[0, 1].map((i) => {
              const tk = lib[loaded[i]];
              const dc = deckC[i];
              const eff = tk.bpm * (1 + pitch[i]);
              const lp = loops.current[i];
              return (
                <div
                  key={i}
                  style={{
                    ...ABS,
                    left: i === 0 ? 4 : ZW / 2 + 2,
                    top: 79,
                    width: ZW / 2 - 6,
                    height: 46,
                    borderRadius: 3,
                    background: 'rgba(255,255,255,.045)',
                    boxShadow: playing[i] ? `inset 0 0 0 1px ${alpha(dc, 0.55)}` : 'inset 0 0 0 1px rgba(255,255,255,.05)', // taste-skill-ignore
                  }}
                >
                  <div style={{ ...ABS, left: 5, right: 5, top: 4, height: 9, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ font: `800 7px/9px ${FONT}`, color: '#07090B', background: alpha(dc, 1), borderRadius: 1.5, padding: '0 3px' }}>
                      {i === 0 ? 'A' : 'B'}
                    </span>
                    <span style={{ font: `650 7.5px/9px ${FONT}`, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tk.dateShort} · {tk.title}
                    </span>
                    <span style={{ font: `800 6px/9px ${FONT}`, color: '#07090B', background: lcdA(0.75), borderRadius: 1.5, padding: '0 3px' }}>
                      {tk.key}
                    </span>
                  </div>
                  <div style={{ ...ABS, left: 5, right: 5, top: 16, height: 13, display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ font: `700 12px/13px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }}>{eff.toFixed(1)}</span>
                    <span style={{ font: `800 5px/13px ${FONT}`, color: lcdA(0.5), letterSpacing: '0.1em' }}>BPM</span>
                    <span style={{ font: `700 6.5px/13px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: Math.abs(pitch[i]) < 0.0005 ? lcdA(0.45) : lcdA(1) }}>
                      {pitch[i] >= 0 ? '+' : '−'}
                      {Math.abs(pitch[i] * 100).toFixed(1)}%
                    </span>
                    {lp.on && (
                      <span style={{ font: `800 5.5px/8px ${FONT}`, color: '#07090B', background: alpha(accent, 1), borderRadius: 1.5, padding: '0 2px', alignSelf: 'center' }}>
                        LOOP {lp.len}
                      </span>
                    )}
                    <span style={{ marginLeft: 'auto', font: `700 9px/13px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }} ref={(el) => { remainRef.current[i] = el; }}>
                      -00:00
                    </span>
                  </div>
                  <svg width={OVW} height={10} viewBox={`0 0 ${OVW} 10`} style={{ ...ABS, left: 5, top: 32 }} aria-hidden="true">
                    <path d={overviews[loaded[i]]} stroke={alpha(dc, 0.85)} strokeWidth={0.75} />
                    <rect ref={(el) => { ovRef.current[i] = el; }} x={0} y={0} width={0} height={10} fill="rgba(7,9,12,.6)" />
                    <rect ref={(el) => { ovHeadRef.current[i] = el; }} x={0} y={0} width={1} height={10} fill="#fff" />
                  </svg>
                  <div style={{ ...ABS, left: OVW + 9, right: 5, top: 31, height: 12, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', font: `700 6px/6px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', gap: 1 }}>
                    <span ref={(el) => { elapsedRef.current[i] = el; }} style={{ color: lcdA(0.55) }}>00:00</span>
                    <span ref={(el) => { barRef.current[i] = el; }}>01.1</span>
                  </div>
                </div>
              );
            })}

            <div role="listbox" aria-label="Browser serate nella console" style={{ ...ABS, left: 4, right: 4, top: 129, height: 43, borderTop: `1px solid ${lcdA(0.12)}` }}> {/* taste-skill-ignore */}
              {visibleTracks.map(({ tk, k }, idx) => {
                const on = k === sel;
                return (
                  <div
                    key={tk.id}
                    role="option"
                    aria-selected={on}
                    aria-label={`${tk.dayName} ${tk.dateShort} ${tk.title}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSel(k);
                    }}
                    style={{
                      ...ABS,
                      left: 0,
                      right: 0,
                      top: 2 + idx * 10,
                      height: 9.5,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '0 4px',
                      borderRadius: 2,
                      background: on ? lcdA(0.16) : 'transparent',
                      boxShadow: on ? `inset 2px 0 0 ${lcdA(0.9)}` : 'none', // taste-skill-ignore
                      font: `600 6.5px/9.5px ${FONT}`,
                      color: on ? lcdA(1) : lcdA(0.7),
                      cursor: 'pointer',
                      pointerEvents: 'auto',
                    }}
                  >
                    <span style={{ width: 22, display: 'flex', gap: 1.5 }}>
                      {[0, 1].map((d) =>
                        loaded[d] === k ? (
                          <span key={d} style={{ font: `800 5.5px/7px ${FONT}`, color: '#07090B', background: alpha(deckC[d], 1), borderRadius: 1, padding: '0 2px' }}>
                            {d === 0 ? 'A' : 'B'}
                          </span>
                        ) : null
                      )}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tk.dateShort} · {tk.title}
                    </span>
                    <span style={{ width: 52, color: lcdA(0.5), whiteSpace: 'nowrap', overflow: 'hidden' }}>{tk.genre}</span>
                    <span style={{ width: 26, textAlign: 'right', font: `700 6.5px/9.5px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums' }}>{tk.bpm.toFixed(0)}</span>
                    <span style={{ width: 14, textAlign: 'right' }}>{tk.key}</span>
                  </div>
                );
              })}
            </div>

            {toast && (
              <div
                role="status"
                style={{
                  ...ABS,
                  left: 24,
                  right: 24,
                  top: 136,
                  height: 26,
                  borderRadius: 3,
                  background: 'rgba(7,9,12,.92)',
                  boxShadow: `inset 0 0 0 1px ${alpha(accent, 0.9)}`, // taste-skill-ignore
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  font: `700 7px/1.2 ${FONT}`,
                  color: lcdA(1),
                  padding: '0 8px',
                }}
              >
                {toast}
              </div>
            )}
            <div
              aria-hidden="true"
              style={{
                ...ABS,
                inset: 0,
                pointerEvents: 'none',
                backgroundImage: 'linear-gradient(115deg, rgba(255,255,255,0) 35%, rgba(255,255,255,.07) 47%, rgba(255,255,255,.02) 55%, rgba(255,255,255,0) 62%)', // taste-skill-ignore
                backgroundSize: '220% 100%',
                backgroundPosition: 'var(--dj-glare, 55%) 0',
                boxShadow: 'inset 0 0 14px rgba(0,0,0,.65), inset 0 0 0 1px rgba(0,0,0,.8)', // taste-skill-ignore
              }}
            />
          </div>
        </div>
      </>
    );
  };

  const renderDeck = (i: number) => {
    const mirror = i === 1;
    const X = (x: number) => (mirror ? W - x : x);
    const dc = deckC[i];
    const d = decks.current[i];
    const lp = loops.current[i];
    const pos = posOf(i);
    const sec = sectionOf(Math.floor(pos / 4));
    const atCue = Math.abs(pos - d.cue) < 0.02;
    const isPlaying = playing[i];
    const jx = X(166);
    const jy = 262;
    const tempoX = X(28);
    const tX = X(54);
    const rowX0 = mirror ? W - 272 : 64;
    const padX0 = mirror ? W - 271 : 104;
    const letter = i === 0 ? 'A' : 'B';
    const mode = padMode[i];
    const small = { top: rubber, side: rubberSide, blinkName } as const;

    return (
      <React.Fragment key={i}>
        <div
          style={{
            ...at(rowX0 + 14, 40, 26, 11, 0.3),
            borderRadius: 2,
            background: 'linear-gradient(180deg, #050506, #1a1b1e)', // taste-skill-ignore
            boxShadow: 'inset 0 0 0 1.5px #4a4c51, 0 1px 0 rgba(255,255,255,.08)', // taste-skill-ignore
            pointerEvents: 'none',
          }}
        >
          <div style={{ ...ABS, left: 5, top: 3, width: 16, height: 3, background: '#2f3136' }} />
        </div>
        <Label x={rowX0 + 32} y={40} text="USB" color={inkSoft} size={6} align="left" w={30} />
        <Label x={rowX0 + 165} y={26} text="SEARCH" color={inkSoft} size={5.5} w={70} />
        <Pad x={rowX0 + 142} y={42} w={40} h={18} {...small} onPress={() => beatJump(i, -4)} aria={`Search back ${letter}`}>
          {smallText('◀◀', ink, 6.5)}
        </Pad>
        <Pad x={rowX0 + 188} y={42} w={40} h={18} {...small} onPress={() => beatJump(i, 4)} aria={`Search forward ${letter}`}>
          {smallText('▶▶', ink, 6.5)}
        </Pad>

        <Label x={rowX0 + 100} y={77} text="LOOP" color={inkSoft} size={5.5} w={70} />
        <Pad x={rowX0 + 36} y={94} w={72} h={20} {...small} glow={accent} lit={lp.on ? 1 : 0} blink={false} onPress={() => loopToggle(i)} aria={`Loop ${letter}`} pressedState={lp.on}>
          {smallText(lp.on ? `EXIT ${lp.len}` : `${lp.len} BEAT`, lp.on ? alpha(accent, 1) : ink, 6.5)}
        </Pad>
        <Pad x={rowX0 + 108} y={94} w={52} h={20} {...small} onPress={() => loopSize(i, 0.5)} aria={`Halve loop ${letter}`}>
          {smallText('½×', ink, 7.5)}
        </Pad>
        <Pad x={rowX0 + 168} y={94} w={52} h={20} {...small} onPress={() => loopSize(i, 2)} aria={`Double loop ${letter}`}>
          {smallText('2×', ink, 7.5)}
        </Pad>

        <div
          style={{
            ...at(jx, jy, JOG_R * 2 + 22, JOG_R * 2 + 22, 0.15),
            borderRadius: '50%',
            background: `radial-gradient(circle, #0b0b0d ${JOG_R + 2}px, ${mix(panel, BLACK, 0.3)} ${JOG_R + 9}px, rgba(0,0,0,0) ${JOG_R + 11}px)`, // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
        <div
          ref={(el) => { ringRef.current[i] = el; }}
          style={{
            ...at(jx, jy, JOG_R * 2 + 14, JOG_R * 2 + 14, 0.3),
            borderRadius: '50%',
            background: `radial-gradient(circle, rgba(0,0,0,0) ${JOG_R + 3}px, ${alpha(dc, 0.95)} ${JOG_R + 4}px ${JOG_R + 5.5}px, rgba(0,0,0,0) ${JOG_R + 6.5}px)`, // taste-skill-ignore
            filter: `drop-shadow(0 0 4px ${alpha(dc, 0.9)})`, // taste-skill-ignore
            opacity: 0.25,
            pointerEvents: 'none',
          }}
        />
        {Array.from({ length: 8 }, (_, k) => (
          <div key={k} style={{ ...at(jx, jy, JOG_R * 2, JOG_R * 2, 1 + k * 1.6), borderRadius: '50%', background: k === 7 ? mix(metal, BLACK, 0.22) : mix(metal, BLACK, 0.66 - k * 0.05), pointerEvents: 'none' }} />
        ))}
        <div
          ref={(el) => { jogRef.current[i] = el; }}
          role="slider"
          tabIndex={0}
          aria-label={`Jog wheel ${letter}`}
          aria-valuemin={0}
          aria-valuemax={LEN_BEATS}
          aria-valuenow={Math.round(pos)}
          aria-valuetext={`Bar ${Math.floor(pos / 4) + 1}`}
          onPointerDown={onJogDown(i)}
          onPointerMove={onJogMove(i)}
          onPointerUp={onJogUp(i)}
          onPointerCancel={onJogUp(i)}
          onKeyDown={onJogKey(i)}
          style={{ ...at(jx, jy, JOG_R * 2, JOG_R * 2, 14), borderRadius: '50%', cursor: 'grab', outline: 'none', touchAction: 'none', overflow: 'hidden' }}
        >
          <div
            ref={(el) => { platterRef.current[i] = el; }}
            style={{
              ...ABS,
              inset: 0,
              borderRadius: '50%',
              background: `conic-gradient(from 10deg, ${mix(metal, WHITE, 0.2)}, ${mix(metal, BLACK, 0.3)} 12%, ${mix(metal, WHITE, 0.3)} 25%, ${mix(metal, BLACK, 0.25)} 38%, ${mix(metal, WHITE, 0.2)} 50%, ${mix(metal, BLACK, 0.32)} 63%, ${mix(metal, WHITE, 0.28)} 75%, ${mix(metal, BLACK, 0.25)} 88%, ${mix(metal, WHITE, 0.2)})`, // taste-skill-ignore
            }}
          >
            <div style={{ ...ABS, inset: 13, borderRadius: '50%', background: 'repeating-radial-gradient(circle, #141518 0 1.1px, #1d1e22 1.1px 2.3px)', boxShadow: '0 0 0 1.5px rgba(0,0,0,.6)' }} /> {/* taste-skill-ignore */}
            <svg width={JOG_R * 2} height={JOG_R * 2} viewBox={`${-JOG_R} ${-JOG_R} ${JOG_R * 2} ${JOG_R * 2}`} style={{ ...ABS, inset: 0 }} aria-hidden="true">
              {Array.from({ length: 48 }, (_, k) => {
                const a = (k / 48) * Math.PI * 2;
                return <circle key={k} cx={Math.cos(a) * (JOG_R - 21)} cy={Math.sin(a) * (JOG_R - 21)} r={1.5} fill={alpha(WHITE, 0.32)} />;
              })}
              <rect x={-2} y={-JOG_R + 2} width={4} height={11} rx={1.5} fill={alpha(accent, 1)} />
              <rect x={-1.2} y={-JOG_R + 15} width={2.4} height={16} rx={1} fill={alpha(dc, 0.9)} />
            </svg>
          </div>
          <div
            style={{
              ...ABS,
              inset: 0,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,0) 38%, rgba(0,0,0,0) 62%, rgba(0,0,0,.25))', // taste-skill-ignore
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.35), inset 0 2px 2px rgba(255,255,255,.35), inset 0 -3px 4px rgba(0,0,0,.4)', // taste-skill-ignore
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              ...ABS,
              left: JOG_R - 36,
              top: JOG_R - 36,
              width: 72,
              height: 72,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 40% 30%, #1d2026, #07080a 70%)', // taste-skill-ignore
              boxShadow: `0 0 0 2px ${mix(metal, BLACK, 0.4)}, 0 0 0 3px rgba(0,0,0,.6)`, // taste-skill-ignore
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width={72} height={72} viewBox="-36 -36 72 72" style={{ ...ABS, inset: 0 }} aria-hidden="true">
              <circle r={28} fill="none" stroke={alpha(WHITE, 0.08)} strokeWidth={3} />
              <circle ref={(el) => { progRef.current[i] = el; }} r={28} fill="none" stroke={alpha(dc, 1)} strokeWidth={3} strokeDasharray="175.9" strokeDashoffset="175.9" transform="rotate(-90)" strokeLinecap="round" />
            </svg>
            <span style={{ font: `800 18px/1 ${FONT}`, color: alpha(lcd, 0.95) }}>{letter}</span>
            <span style={{ font: `700 6px/1.4 ${FONT}`, letterSpacing: '0.16em', color: alpha(SECTION_RGB[sec], 0.9) }}>
              {SECTION_NAMES[sec]}
            </span>
          </div>
        </div>

        <Label x={tempoX} y={140} text="TEMPO" color={ink} size={6.5} />
        <Label x={tempoX} y={150} text="−8" color={inkSoft} size={6} />
        <Label x={tempoX} y={378} text="+8" color={inkSoft} size={6} />
        <Fader
          id={`tempo${i}`}
          x={tempoX}
          y={264}
          length={208}
          value={0.5 - pitch[i] / (PITCH_RANGE * 2)}
          onChange={(v) => setPitchFor(i, (0.5 - v) * PITCH_RANGE * 2)}
          aria={`Tempo ${letter}`}
          step={0.0125}
          def={0.5}
          cap={knobCap}
          capSide={capSide}
          line={alpha(dc, 1)}
          ink={ink}
          slot={slot}
          wheel={wheelMap}
          capW={30}
          capD={15}
          ticks={17}
        />
        <Pad x={tempoX} y={404} w={40} h={18} {...small} glow={dc} lit={synced[i] ? 1 : 0} onPress={() => sync(i)} aria={`Sync ${letter}`} pressedState={synced[i]}>
          {smallText('SYNC', synced[i] ? alpha(dc, 1) : ink, 6.5)}
        </Pad>

        <Pad x={tX} y={458} w={46} h={46} round {...small} glow={[245, 190, 60]} lit={isPlaying ? 0.35 : 1} blink={!isPlaying && !atCue} onPress={() => cuePress(i)} aria={`Cue ${letter}`}>
          {smallText('CUE', 'rgb(245,190,60)', 8.5)}
        </Pad>
        <Pad x={tX} y={514} w={50} h={50} round {...small} glow={accent} lit={isPlaying ? 1 : 0.9} blink={!isPlaying} onPress={() => togglePlay(i)} aria={isPlaying ? `Pause ${letter}` : `Play ${letter}`} pressedState={isPlaying}>
          <svg width={20} height={12} viewBox="0 0 20 12" aria-hidden="true">
            <path d="M1 1 L8 6 L1 11 Z" fill={alpha(accent, 1)} />
            <rect x={11} y={1} width={2.6} height={10} fill={alpha(accent, 1)} />
            <rect x={15.6} y={1} width={2.6} height={10} fill={alpha(accent, 1)} />
          </svg>
        </Pad>

        {(['cue', 'jump'] as const).map((m, k) => (
          <Pad key={m} x={padX0 + 41 + k * 85} y={424} w={80} h={16} {...small} glow={dc} lit={mode === m ? 0.75 : 0} onPress={() => setPadMode((pm) => (i === 0 ? [m, pm[1]] : [pm[0], m]))} aria={`${m === 'cue' ? 'Hot cue' : 'Beat jump'} mode ${letter}`} pressedState={mode === m}>
            {smallText(m === 'cue' ? 'HOT CUE' : 'BEAT JUMP', mode === m ? alpha(dc, 1) : ink, 5.8)}
          </Pad>
        ))}

        {Array.from({ length: 8 }, (_, k) => {
          const x = padX0 + 19 + (k % 4) * 43;
          const y = 458 + Math.floor(k / 4) * 42;
          if (mode === 'cue') {
            const bar = HOT_CUES[k];
            const c = SECTION_RGB[sectionOf(bar)];
            const active = lastCue[i] === k;
            return (
              <Pad key={`c${k}`} x={x} y={y} w={38} h={36} top={active ? mix(c, WHITE, 0.12) : mix(c, BLACK, 0.62)} side={mix(c, BLACK, 0.8)} glow={c} lit={active ? 0.9 : 0.25} onPress={() => hotCue(i, k)} aria={`Hot cue ${k + 1} deck ${letter}`} blinkName={blinkName}>
                {smallText(String(k + 1), active ? alpha(BLACK, 0.8) : alpha(c, 1), 9)}
                {smallText(SECTION_NAMES[sectionOf(bar)], active ? alpha(BLACK, 0.7) : alpha(c, 0.8), 4.6)}
              </Pad>
            );
          }
          const n = JUMPS[k];
          return (
            <Pad key={`j${k}`} x={x} y={y} w={38} h={36} top={mix(dc, BLACK, 0.66)} side={mix(dc, BLACK, 0.82)} glow={dc} lit={0.3} onPress={() => beatJump(i, n)} aria={`Beat jump ${n > 0 ? 'forward' : 'back'} ${Math.abs(n)} deck ${letter}`} blinkName={blinkName}>
              {smallText(n < 0 ? `◀ ${-n}` : `${n} ▶`, alpha(dc, 1), 8)}
              {smallText('BEAT', alpha(dc, 0.7), 4.6)}
            </Pad>
          );
        })}
      </React.Fragment>
    );
  };

  const renderMixer = () => {
    const chX = [MIX_C - 85, MIX_C + 85];
    return (
      <>
        <div
          style={{
            ...ABS,
            left: MIX_L,
            top: 206,
            width: MIX_R - MIX_L,
            height: D - 216,
            transform: 'translateZ(0.1px)',
            borderRadius: 8,
            background: `linear-gradient(180deg, rgba(255,255,255,.04), rgba(0,0,0,.08)), ${MATTE}, ${mixerTop}`, // taste-skill-ignore
            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.45), 0 1px 0 rgba(255,255,255,.05)', // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
        <Pad x={MIX_C - 92} y={228} w={66} h={20} top={rubber} side={rubberSide} blinkName={blinkName} onPress={() => loadDeck(0)} aria="Load to deck A">
          {smallText('◀ LOAD A', alpha(deckC[0], 1), 6)}
        </Pad>
        <Encoder id="browse" x={MIX_C} y={228} r={15} index={sel} count={lib.length} onStep={(dir) => setSel((v) => (v + dir + lib.length) % lib.length)} aria="Browse tracks" valueText={lib[sel].title} {...kp} />
        <Label x={MIX_C} y={252} text="BROWSE" color={inkSoft} size={5.5} />
        <Pad x={MIX_C + 92} y={228} w={66} h={20} top={rubber} side={rubberSide} blinkName={blinkName} onPress={() => loadDeck(1)} aria="Load to deck B">
          {smallText('LOAD B ▶', alpha(deckC[1], 1), 6)}
        </Pad>

        {[0, 1].map((i) => {
          const x = chX[i];
          const e = eq[i];
          const letter = i === 0 ? 'A' : 'B';
          const lblSide = (i === 0 ? 'left' : 'right') as 'left' | 'right';
          return (
            <React.Fragment key={i}>
              <Label x={x} y={258} text={i === 0 ? '1' : '2'} color={alpha(deckC[i], 0.95)} size={9} weight={900} />
              <Knob id={`gain${i}`} x={x} y={282} r={13} value={e.gain} def={0.72} onChange={setEqFor(i, 'gain')} label="TRIM" aria={`Trim ${letter}`} labelAt={lblSide} {...kp} />
              <Knob id={`hi${i}`} x={x} y={318} r={13} value={e.hi} def={0.5} onChange={setEqFor(i, 'hi')} label="HI" aria={`High EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`mid${i}`} x={x} y={354} r={13} value={e.mid} def={0.5} onChange={setEqFor(i, 'mid')} label="MID" aria={`Mid EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`low${i}`} x={x} y={390} r={13} value={e.low} def={0.5} onChange={setEqFor(i, 'low')} label="LOW" aria={`Low EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`color${i}`} x={x} y={432} r={14} value={e.color} def={0.5} onChange={setEqFor(i, 'color')} label="FILTER" aria={`Filter ${letter}`} bipolar labelAt={lblSide} ink={ink} cap={mix(deckC[i], BLACK, 0.35)} side={mix(deckC[i], BLACK, 0.65)} mark={alpha(WHITE, 0.95)} wheel={wheelMap} />
              <Fader id={`ch${i}`} x={x} y={508} length={70} value={faders[i]} onChange={(v) => setFaders((f) => (i === 0 ? [v, f[1]] : [f[0], v]))} aria={`Channel fader ${letter}`} step={0.05} def={0.85} cap={knobCap} capSide={capSide} line={alpha(WHITE, 0.9)} ink={ink} slot={slot} wheel={wheelMap} capW={28} capD={14} />
            </React.Fragment>
          );
        })}

        <Label x={MIX_C} y={272} text="LEVEL" color={inkSoft} size={5.5} />
        {[0, 1].map((i) => (
          <React.Fragment key={i}>
            {Array.from({ length: 10 }, (_, k) => {
              const c: RGB = k >= 9 ? [217, 25, 40] : k >= 7 ? [255, 176, 32] : [70, 230, 120];
              return (
                <div
                  key={k}
                  ref={(el) => { vuRef.current[i][k] = el; }}
                  style={{
                    ...at(MIX_C - 7 + i * 14, 404 - k * 12.5, 9, 8.5, 0.35),
                    borderRadius: 1.5,
                    background: alpha(c, 1),
                    boxShadow: `0 0 5px ${alpha(c, 0.7)}`, // taste-skill-ignore
                    opacity: 0.14,
                    pointerEvents: 'none',
                  }}
                />
              );
            })}
          </React.Fragment>
        ))}
        <Label x={MIX_C - 7} y={418} text="1" color={alpha(deckC[0], 0.8)} size={5.5} w={10} />
        <Label x={MIX_C + 7} y={418} text="2" color={alpha(deckC[1], 0.8)} size={5.5} w={10} />

        <Knob id="master" x={MIX_C} y={448} r={13} value={master} def={0.78} onChange={setMaster} label="MASTER" aria="Master volume" ink={ink} cap={mix(accent, BLACK, 0.2)} side={mix(accent, BLACK, 0.55)} mark={alpha(WHITE, 0.95)} wheel={wheelMap} />
        <Label x={MIX_C} y={500} text={brandName.slice(0, 12)} color={alpha(WHITE, 0.94)} size={15} weight={900} spacing="0.02em" w={150} />
        <Label x={MIX_C} y={515} text={modelName.slice(0, 12).toUpperCase()} color={inkSoft} size={5.5} w={120} />

        <Label x={MIX_C - 78} y={560} text="A" color={inkSoft} size={7} w={12} weight={900} />
        <Label x={MIX_C + 78} y={560} text="B" color={inkSoft} size={7} w={12} weight={900} />
        <Fader id="xfade" x={MIX_C} y={560} length={128} horizontal value={(xfade + 1) / 2} onChange={(v) => setXfade(v * 2 - 1)} aria="Crossfader" step={0.05} def={0.5} cap={knobCap} capSide={capSide} line={alpha(WHITE, 0.9)} ink={ink} slot={slot} wheel={wheelMap} capW={14} capD={26} ticks={11} />
      </>
    );
  };

  const anyPlaying = playing[0] || playing[1];

  const scrollCrate = (dir: number) => {
    crateRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  return (
    <div
      ref={rootRef}
      data-ui="dj-console"
      data-playing-a={playing[0] ? 'true' : 'false'}
      data-playing-b={playing[1] ? 'true' : 'false'}
      onPointerDownCapture={() => {
        if (anyPlaying) ensureAudio();
      }}
      className="dj-console-shell"
    >
      <style>{`@keyframes ${blinkName}{0%,55%{opacity:1}56%,100%{opacity:.35}}`}</style>

      {/* Custom angled section cuts ("tagli personalizzati") */}
      <nav className="dj-cuts" aria-label="Tagli rapidi alle sezioni">
        {quickCuts.map((cut) => (
          <a key={cut.href} href={cut.href} className="dj-cut">
            <span className="dj-cut__notch" aria-hidden="true" />
            <span>{cut.label}</span>
          </a>
        ))}
      </nav>

      {/* 3D Console Stage */}
      <div
        ref={stageRef}
        className="dj-stage"
        style={{
          width: px * fit,
          height: px * fit * STAGE_RATIO,
          perspective: `${Math.round(2600 * s)}px`,
          perspectiveOrigin: '50% 25%',
          touchAction: 'manipulation',
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <div
          ref={sceneRef}
          style={{
            ...P3D,
            left: '50%',
            top: '50%',
            width: W,
            height: D,
            marginLeft: -W / 2,
            marginTop: -D / 2,
            transform: sceneTransform(0, 0),
            transition: 'transform 700ms cubic-bezier(.2,.7,.2,1)',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              ...at(W / 2, D / 2 + 20, W + 220, D + 200, -1),
              borderRadius: '50%',
              background: 'radial-gradient(ellipse at 50% 50%, rgba(217,25,40,0.22), rgba(217,25,40,0.06) 44%, transparent 70%)', // taste-skill-ignore
              filter: 'blur(18px)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              ...at(W / 2 + 8, D / 2 + 22, W + 50, D + 50, -0.5),
              borderRadius: 40,
              background: 'radial-gradient(ellipse at 50% 55%, rgba(0,0,0,.55), rgba(0,0,0,.2) 60%, rgba(0,0,0,0) 74%)', // taste-skill-ignore
              filter: 'blur(14px)',
              pointerEvents: 'none',
            }}
          />
          <div aria-hidden="true" style={{ ...at(W / 2, D / 2 + 5, W + 12, D + 12, -0.2), borderRadius: 16, background: 'rgba(0,0,0,.5)', filter: 'blur(5px)', pointerEvents: 'none' }} />

          {[52, W - 52].map((fx) => (
            <div
              key={fx}
              style={{
                ...ABS,
                left: fx - 32,
                top: D - 10 - FOOT,
                width: 64,
                height: FOOT,
                transformOrigin: '50% 100%',
                transform: 'rotateX(-90deg)',
                borderRadius: '0 0 3px 3px',
                background: 'linear-gradient(180deg, #050506, #1b1b1e)', // taste-skill-ignore
              }}
            />
          ))}

          <div style={{ ...P3D, left: 0, top: 0, width: W, height: D, transform: `translateZ(${FOOT}px)` }}>
            <div
              style={{
                ...ABS,
                left: 0,
                top: D - FH,
                width: W,
                height: FH,
                transformOrigin: '50% 100%',
                transform: 'rotateX(-90deg)',
                background: `linear-gradient(180deg, rgba(255,255,255,.08) 0, rgba(255,255,255,0) 4px, rgba(0,0,0,.3) 100%), ${BRUSH}, ${front}`, // taste-skill-ignore
                borderRadius: '0 0 7px 7px',
              }}
            >
              <div style={{ ...ABS, left: 26, top: FH / 2 - 8, width: 16, height: 16, borderRadius: '50%', background: 'radial-gradient(circle, #050505 0 3px, #9da1a6 3.5px 5px, #2a2b2e 5.5px 8px)', boxShadow: '0 1px 0 rgba(255,255,255,.08)' }} /> {/* taste-skill-ignore */}
              <div style={{ ...ABS, left: 48, top: FH / 2 - 6, width: 12, height: 12, borderRadius: '50%', background: 'radial-gradient(circle, #050505 0 2px, #9da1a6 2.5px 3.5px, #2a2b2e 4px 6px)', boxShadow: '0 1px 0 rgba(255,255,255,.08)' }} /> {/* taste-skill-ignore */}
              <div style={{ ...ABS, left: 66, top: FH / 2 - 3, font: `700 6px/1 ${FONT}`, letterSpacing: '0.18em', color: inkSoft }}>PHONES</div>
              <div style={{ ...ABS, right: 24, top: FH / 2 - 5, font: `900 10px/1 ${FONT}`, letterSpacing: '0.04em', color: ink }}>{brandName.slice(0, 12)}</div>
              <div
                style={{
                  ...ABS,
                  left: W / 2 - 40,
                  top: FH / 2 - 1.5,
                  width: 80,
                  height: 3,
                  borderRadius: 2,
                  background: anyPlaying ? alpha(accent, 0.95) : alpha(BLACK, 0.55),
                  boxShadow: anyPlaying ? `0 0 10px ${alpha(accent, 0.8)}` : 'inset 0 1px 1px rgba(0,0,0,.6)', // taste-skill-ignore
                  transition: 'background .3s, box-shadow .3s',
                }}
              />
            </div>

            <div style={{ ...ABS, left: 0, top: 0, width: FH, height: D, transformOrigin: '0 50%', transform: 'rotateY(-90deg)', background: `linear-gradient(90deg, rgba(0,0,0,.3), rgba(255,255,255,.04)), ${BRUSH}, ${side}` }} /> {/* taste-skill-ignore */}
            <div style={{ ...ABS, left: W - FH, top: 0, width: FH, height: D, transformOrigin: '100% 50%', transform: 'rotateY(90deg)', background: `linear-gradient(90deg, rgba(255,255,255,.05), rgba(0,0,0,.32)), ${BRUSH}, ${side}` }} /> {/* taste-skill-ignore */}

            <div style={{ ...P3D, left: 0, top: 0, width: W, height: D, transform: `translateZ(${FH}px)` }}>
              <div style={{ ...ABS, left: 0, top: D - CH * Math.SQRT2, width: W, height: CH * Math.SQRT2, transformOrigin: '50% 100%', transform: 'rotateX(-45deg)', background: `linear-gradient(180deg, rgba(255,255,255,.34), rgba(255,255,255,.1)), ${mix(body, WHITE, 0.05)}` }} /> {/* taste-skill-ignore */}
              <div style={{ ...ABS, left: 0, top: 0, width: CH * Math.SQRT2, height: D, transformOrigin: '0 50%', transform: 'rotateY(-45deg)', background: `linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.16)), ${mix(body, WHITE, 0.03)}` }} /> {/* taste-skill-ignore */}
              <div style={{ ...ABS, left: W - CH * Math.SQRT2, top: 0, width: CH * Math.SQRT2, height: D, transformOrigin: '100% 50%', transform: 'rotateY(45deg)', background: `linear-gradient(90deg, rgba(255,255,255,.2), rgba(255,255,255,.05)), ${mix(body, WHITE, 0.03)}` }} /> {/* taste-skill-ignore */}
            </div>

            <div style={{ ...P3D, left: 0, top: 0, width: W, height: D, transform: `translateZ(${H}px)` }}>
              <div
                style={{
                  ...ABS,
                  left: CH,
                  top: 0,
                  right: CH,
                  bottom: CH,
                  borderRadius: '6px 6px 2px 2px',
                  background: `linear-gradient(180deg, rgba(255,255,255,.05), rgba(0,0,0,.1)), ${MATTE}, ${top}`, // taste-skill-ignore
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 0 1px rgba(0,0,0,.25)', // taste-skill-ignore
                  pointerEvents: 'none',
                }}
              />
              <div
                aria-hidden="true"
                style={{
                  ...ABS,
                  left: CH,
                  top: 0,
                  right: CH,
                  bottom: CH,
                  transform: 'translateZ(0.05px)',
                  background: 'radial-gradient(ellipse 55% 45% at var(--dj-sx, 50%) var(--dj-sy, 30%), rgba(255,255,255,.075), rgba(255,255,255,0) 70%)', // taste-skill-ignore
                  pointerEvents: 'none',
                }}
              />
              {[MIX_L - 9, MIX_R + 9].map((gx) => (
                <div key={gx} style={{ ...at(gx, D / 2 - 2, 2, D - 26, 0.08), background: 'linear-gradient(90deg, rgba(0,0,0,.7), rgba(255,255,255,.07))', pointerEvents: 'none' }} /> /* taste-skill-ignore */
              ))}
              {[
                [18, 14],
                [W - 18, 14],
                [18, D - 20],
                [W - 18, D - 20],
                [MIX_L + 12, 216],
                [MIX_R - 12, 216],
                [MIX_L + 12, D - 22],
                [MIX_R - 12, D - 22],
              ].map(([sx, sy], k) => (
                <div key={k} style={{ ...at(sx, sy, 8, 8, 0.2), borderRadius: '50%', background: 'radial-gradient(circle at 38% 32%, #9a9da3, #4a4c52 55%, #1c1d20 100%)', boxShadow: '0 1px 1.5px rgba(0,0,0,.8), 0 0 0 1px rgba(0,0,0,.45)', pointerEvents: 'none' }}> {/* taste-skill-ignore */}
                  <div style={{ ...ABS, left: 1.5, top: 3.4, width: 5, height: 1.2, background: '#18191b', transform: `rotate(${(k * 47) % 180}deg)` }} />
                </div>
              ))}
              {renderScreen()}
              {renderDeck(0)}
              {renderDeck(1)}
              {renderMixer()}
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Serate / Disc Crate under the console */}
      <div className="dj-crate-wrap">
        <div className="dj-crate__head">
          <span className="dj-crate__label">
            Scegli una serata per ascoltare e mixare la sua traccia in console
          </span>
          <div className="dj-crate__arrows">
            <button type="button" className="dj-crate__nav" onClick={() => scrollCrate(-1)} aria-label="Scorri serate indietro">
              ‹
            </button>
            <button type="button" className="dj-crate__nav" onClick={() => scrollCrate(1)} aria-label="Scorri serate avanti">
              ›
            </button>
          </div>
        </div>

        <div ref={crateRef} className="dj-crate" role="region" aria-label="Tracce delle serate fino a Capodanno">
          {lib.map((tk, idx) => {
            const isSelected = activeSerata === idx && loaded[0] === idx;
            const isPlayingThis = isSelected && playing[0];
            return (
              <button
                key={tk.id}
                type="button"
                className={`dj-disc ${isSelected ? 'is-active' : ''} ${tk.featured ? 'is-nye' : ''}`}
                aria-pressed={isSelected}
                onClick={() => selectSerata(idx)}
              >
                <span className="dj-disc__top">
                  <span className="dj-disc__day">{tk.dayName}</span>
                  <span className="dj-disc__date nums">{tk.dateShort}</span>
                </span>
                <span className="dj-disc__title">{tk.title}</span>
                <span className="dj-disc__meta nums">
                  {isPlayingThis ? '▶ IN PLAY' : `${tk.bpm} BPM`} · {tk.key}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default DjConsoleHero;
