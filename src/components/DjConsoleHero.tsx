import * as React from 'react';
import type { SerataTrack } from '../data/site';

export interface QuickCutLink {
  href: string;
  label: string;
  hint?: string;
}

export interface DjConsoleHeroProps {
  tracks: SerataTrack[];
  quickCuts: QuickCutLink[];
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
const TILT_X = 32;
const BASE_W = 980;
const STAGE_RATIO = 0.55;
const OFFSET_Y = -2;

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
const OVW = 112;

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
const HOT_CUES = [0, 8, 20, 32, 44, 56, 68, 80];
const SECTION_NAMES = ['INTRO', 'GROOVE', 'BREAK', 'DROP', 'OUTRO'];
const SECTION_RGB: RGB[] = [
  [45, 212, 191],
  [74, 222, 128],
  [167, 139, 250],
  [217, 25, 40],
  [250, 204, 21],
];
const JUMPS = [-1, 1, -4, 4, -8, 8, -16, 16];

function sectionOf(bar: number) {
  if (bar < 8) return 0;
  if (bar < 32) return 1;
  if (bar < 48) return 2;
  if (bar < 80) return 3;
  return 4;
}

function peakAt(tk: SerataTrack, frac: number): number {
  const peaks = tk.peaks;
  if (!peaks || !peaks.length) return 0.55;
  const idx = clamp(Math.floor(frac * peaks.length), 0, peaks.length - 1);
  return peaks[idx];
}

function zoomPath(tk: SerataTrack, h: number) {
  let d = '';
  const peaks = tk.peaks;
  for (let b = 0; b < LEN_BEATS; b++) {
    const x = b * PPB;
    for (let k = 0; k < 4; k++) {
      const frac = (b + k * 0.25) / LEN_BEATS;
      const pIdx = Math.min(peaks.length - 1, Math.floor(frac * peaks.length));
      const p = peaks[pIdx] ?? 0.5;
      const amp = Math.max(2, (h / 2) * p * (k === 0 ? 1 : 0.78));
      const xx = x + (k * PPB) / 4;
      d += `M${xx.toFixed(1)} ${(h / 2 - amp).toFixed(1)}V${(h / 2 + amp).toFixed(1)}`;
    }
  }
  return d;
}

function overviewPath(tk: SerataTrack, h: number) {
  let d = '';
  const peaks = tk.peaks;
  for (let i = 0; i < OVW; i += 1.5) {
    const pIdx = Math.min(peaks.length - 1, Math.floor((i / OVW) * peaks.length));
    const a = Math.max(1.2, (h / 2) * (peaks[pIdx] ?? 0.5));
    d += `M${i.toFixed(1)} ${(h / 2 - a).toFixed(1)}V${(h / 2 + a).toFixed(1)}`;
  }
  return d;
}

const CONTROL_HELP: Record<string, { title: string; desc: string }> = {
  play0: { title: 'PLAY / PAUSA Deck A', desc: 'Avvia o mette in pausa la traccia caricata sul piatto sinistro (Deck A).' },
  play1: { title: 'PLAY / PAUSA Deck B', desc: 'Avvia o mette in pausa la traccia caricata sul piatto destro (Deck B).' },
  cue0: { title: 'CUE Deck A', desc: 'Torna istantaneamente al punto di partenza della traccia su Deck A.' },
  cue1: { title: 'CUE Deck B', desc: 'Torna istantaneamente al punto di partenza della traccia su Deck B.' },
  jog0: { title: 'JOG WHEEL Deck A', desc: 'Trascina il disco in tondo per fare scratch o cercare un punto preciso del brano.' },
  jog1: { title: 'JOG WHEEL Deck B', desc: 'Trascina il disco in tondo per fare scratch o cercare un punto preciso del brano.' },
  tempo0: { title: 'TEMPO ±8% Deck A', desc: 'Accelera o rallenta la velocità (BPM) del brano sul Deck A.' },
  tempo1: { title: 'TEMPO ±8% Deck B', desc: 'Accelera o rallenta la velocità (BPM) del brano sul Deck B.' },
  sync0: { title: 'SYNC BPM Deck A', desc: 'Allinea automaticamente i BPM del Deck A al tempo del Deck B.' },
  sync1: { title: 'SYNC BPM Deck B', desc: 'Allinea automaticamente i BPM del Deck B al tempo del Deck A.' },
  loop0: { title: 'LOOP Deck A', desc: 'Ripete a ciclo continuo la battuta corrente; ½× dimezza, 2× raddoppia.' },
  loop1: { title: 'LOOP Deck B', desc: 'Ripete a ciclo continuo la battuta corrente; ½× dimezza, 2× raddoppia.' },
  search0: { title: 'SALTO RAPIDO Deck A', desc: 'Sposta velocemente la testina avanti o indietro di 4 battute.' },
  search1: { title: 'SALTO RAPIDO Deck B', desc: 'Sposta velocemente la testina avanti o indietro di 4 battute.' },
  pad0: { title: 'PAD SEZIONI Deck A', desc: 'Salta subito a Intro, Groove, Break, Drop o usa Beat Jump per spostarti a tempo.' },
  pad1: { title: 'PAD SEZIONI Deck B', desc: 'Salta subito a Intro, Groove, Break, Drop o usa Beat Jump per spostarti a tempo.' },
  gain0: { title: 'TRIM (Guadagno) A', desc: 'Regola il livello d’ingresso del canale A.' },
  gain1: { title: 'TRIM (Guadagno) B', desc: 'Regola il livello d’ingresso del canale B.' },
  hi0: { title: 'ALTI (HI EQ) A', desc: 'Aumenta o taglia le frequenze alte (piatti, voci brillanti) su Deck A.' },
  hi1: { title: 'ALTI (HI EQ) B', desc: 'Aumenta o taglia le frequenze alte (piatti, voci brillanti) su Deck B.' },
  mid0: { title: 'MEDI (MID EQ) A', desc: 'Controlla voce e synth centrali sul Deck A.' },
  mid1: { title: 'MEDI (MID EQ) B', desc: 'Controlla voce e synth centrali sul Deck B.' },
  low0: { title: 'BASSI (LOW EQ) A', desc: 'Taglia o esalta cassa e linea di basso sul Deck A.' },
  low1: { title: 'BASSI (LOW EQ) B', desc: 'Taglia o esalta cassa e linea di basso sul Deck B.' },
  color0: { title: 'FILTRO Club A', desc: 'Sinistra: filtro caldo low-pass. Centro: neutro. Destra: filtro aperto high-pass.' },
  color1: { title: 'FILTRO Club B', desc: 'Sinistra: filtro caldo low-pass. Centro: neutro. Destra: filtro aperto high-pass.' },
  ch0: { title: 'VOLUME Canale A', desc: 'Alza o abbassa il volume del Deck A prima del crossfader.' },
  ch1: { title: 'VOLUME Canale B', desc: 'Alza o abbassa il volume del Deck B prima del crossfader.' },
  master: { title: 'VOLUME MASTER', desc: 'Controlla l’uscita audio generale della console.' },
  xfade: { title: 'CROSSFADER (A ↔ B)', desc: 'Sinistra suona Deck A, al centro mixa entrambi, destra suona Deck B.' },
};

const QUICK_LEGEND = [
  { name: 'Trascina traccia ↓', text: 'Prendi una serata dalla barra sopra e rilasciala su Deck A o Deck B (oppure tocca per caricare).' },
  { name: 'Play / Cue', text: 'Play avvia o ferma la canzone reale; Cue riporta subito al punto iniziale.' },
  { name: 'Crossfader (A ↔ B)', text: 'Slitta orizzontale centrale per passare dal Deck A al Deck B durante il mix.' },
  { name: 'EQ (Hi / Mid / Low)', text: 'Manopole centrali per esaltare o tagliare alti, medi e bassi di ciascun piatto.' },
  { name: 'Filtro Club', text: 'Le manopole rossa/gialla sfumano la traccia come in console da discoteca.' },
  { name: 'Pad 1–8 & Jog Wheel', text: 'I pad colorati saltano ai momenti chiave della canzone; i piatti servono per scratchare.' },
];

type DeckRuntime = {
  playing: boolean;
  holding: boolean;
  beat0: number;
  t0: number;
  rate: number;
  cueBeat: number;
  grab: number | null;
};

type Loop = { on: boolean; start: number; len: number };
type Eq = { gain: number; hi: number; mid: number; low: number; color: number };

const nowS = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const eqDb = (v: number) => (v < 0.5 ? (v - 0.5) * 2 * 30 : (v - 0.5) * 2 * 6);
const trimOf = (v: number) => 0.25 + v * 1.1;
const xfOf = (deck: number, x: number) => (deck === 0 ? Math.cos(((x + 1) * Math.PI) / 4) : Math.sin(((x + 1) * Math.PI) / 4));
const lpHz = (c: number) => (c < 0.48 ? 170 * Math.pow(20000 / 170, c / 0.48) : 20000);
const hpHz = (c: number) => (c > 0.52 ? 20 * Math.pow(110, (c - 0.52) / 0.48) : 20);

function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; // taste-skill-ignore
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

type WheelMap = React.MutableRefObject<Record<string, (dir: number) => void>>;

function Label({
  x, y, text, color, size = 8.5, w = 88, align = 'center', weight = 800, spacing = '0.09em',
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
        transform: 'translateZ(0.35px)',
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
            return <line key={i} x1={Math.cos(rad) * r1} y1={Math.sin(rad) * r1} x2={Math.cos(rad) * r2} y2={Math.sin(rad) * r2} stroke={ink} strokeWidth={1.0} opacity={0.65} />;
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
  touchAction: 'manipulation',
  background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(255,255,255,.14) 64%, rgba(0,0,0,0) 70%), radial-gradient(circle at 38% 28%, rgba(255,255,255,.26), rgba(255,255,255,0) 50%), repeating-conic-gradient(from 0deg, rgba(0,0,0,.2) 0deg 3deg, rgba(255,255,255,.05) 3deg 6deg), ${cap}`, // taste-skill-ignore
  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.4), inset 0 1.5px 1px rgba(255,255,255,.22), inset 0 -2px 3px rgba(0,0,0,.4)', // taste-skill-ignore
});

function Knob({
  id, x, y, r, value, def, onChange, onInspect, label, aria, ink, cap, side, mark, bipolar, wheel, labelAt = 'below',
}: {
  id: string; x: number; y: number; r: number; value: number; def: number; onChange: (v: number) => void; onInspect?: (id: string) => void; label: string; aria: string; ink: string; cap: string; side: string; mark: string; bipolar?: boolean; wheel: WheelMap; labelAt?: 'below' | 'left' | 'right';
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
        onPointerEnter={() => onInspect?.(id)}
        onFocus={() => onInspect?.(id)}
        onPointerDown={(e) => {
          onInspect?.(id);
          if (e.pointerType === 'touch') return; // let page scroll freely on coarse touch unless dragged via dedicated bar or mouse
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { y: e.clientY, v: value };
        }}
        onClick={(e) => {
          onInspect?.(id);
          // Tap on mobile nudges between min / center / max gently for quick touch exploration
          if ((e.nativeEvent as PointerEvent).pointerType === 'touch') {
            const next = value < 0.35 ? 0.5 : value < 0.72 ? 0.85 : 0.2;
            onChange(next);
          }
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
            left: r - 1.2,
            top: 2,
            width: 2.4,
            height: r * 0.7,
            borderRadius: 2,
            background: mark,
            transformOrigin: `1.2px ${r - 2}px`,
            transform: `rotate(${ang}deg)`,
          }}
        />
      </div>
      {labelAt === 'below' ? (
        <Label x={x} y={y + r + 13} text={label} color={ink} size={8} />
      ) : (
        <Label x={labelAt === 'left' ? x - r - 10 : x + r + 10} y={y} text={label} color={ink} size={8} w={54} align={labelAt === 'left' ? 'right' : 'left'} />
      )}
    </>
  );
}

function Fader({
  id, x, y, length, horizontal, value, onChange, onInspect, aria, step, def, cap, capSide, line, ink, slot, wheel, capW, capD, ticks = 9,
}: {
  id: string; x: number; y: number; length: number; horizontal?: boolean; value: number; onChange: (v: number) => void; onInspect?: (id: string) => void; aria: string; step: number; def: number; cap: string; capSide: string; line: string; ink: string; slot: string; wheel: WheelMap; capW: number; capD: number; ticks?: number;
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
              opacity: 0.65,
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
        onPointerEnter={() => onInspect?.(id)}
        onFocus={() => onInspect?.(id)}
        onPointerDown={(e) => {
          onInspect?.(id);
          if (e.pointerType === 'touch' && !horizontal) return; // avoid vertical scroll capture on phone vertical faders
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
          touchAction: horizontal ? 'pan-y' : 'manipulation',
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

function Pad({
  x, y, w, h, round, top, side, glow, lit, blink, onPress, onInspect, inspectKey, aria, pressedState, children, blinkName,
}: {
  x: number; y: number; w: number; h: number; round?: boolean; top: string; side: string; glow?: RGB; lit?: number; blink?: boolean; onPress: () => void; onInspect?: (id: string) => void; inspectKey?: string; aria: string; pressedState?: boolean; children?: React.ReactNode; blinkName: string;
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
        onPointerEnter={() => inspectKey && onInspect?.(inspectKey)}
        onFocus={() => inspectKey && onInspect?.(inspectKey)}
        onPointerDown={(e) => {
          if (inspectKey) onInspect?.(inspectKey);
          setDown(true);
          if (e.pointerType !== 'touch') {
            e.stopPropagation();
            onPress();
          }
        }}
        onClick={(e) => {
          if ((e.nativeEvent as PointerEvent).pointerType === 'touch') {
            onPress();
          }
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
          touchAction: 'manipulation',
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
          WebkitUserSelect: 'none',
        }}
      >
        {children}
      </div>
    </>
  );
}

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
  size = 860,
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

  // High legibility labels
  const ink = lightPanel ? alpha([16, 16, 20], 0.92) : alpha(WHITE, 0.92);
  const inkSoft = lightPanel ? alpha([16, 16, 20], 0.72) : alpha(WHITE, 0.72);
  const lightKnob = luma(knob) > 150;
  const knobMark = lightKnob ? '#1b1b1e' : '#FFFFFF';
  const px = clamp(size, 300, 1700);

  const lib = tracks;
  const nyeIndex = Math.max(0, lib.findIndex((t) => t.id === '2026-12-31'));

  const [loaded, setLoaded] = React.useState<[number, number]>([0, nyeIndex]);
  const [targetDeck, setTargetDeck] = React.useState<0 | 1>(0);
  const [playing, setPlaying] = React.useState<[boolean, boolean]>([false, false]);
  const [pitch, setPitch] = React.useState<[number, number]>([0, 0]);
  const [synced, setSynced] = React.useState<[boolean, boolean]>([false, false]);
  const [faders, setFaders] = React.useState<[number, number]>([0.88, 0.88]);
  const [xfade, setXfade] = React.useState(-0.45);
  const [eq, setEq] = React.useState<[Eq, Eq]>([
    { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
    { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
  ]);
  const [master, setMaster] = React.useState(0.8);
  const [padMode, setPadMode] = React.useState<['cue' | 'jump', 'cue' | 'jump']>(['cue', 'cue']);
  const [lastCue, setLastCue] = React.useState<[number, number]>([-1, -1]);
  const [toast, setToast] = React.useState<string | null>(null);
  const [inspectId, setInspectId] = React.useState<string | null>(null);
  const [showGuide, setShowGuide] = React.useState(false);

  // Drag-and-drop down into the console states
  const [draggingTrackIdx, setDraggingTrackIdx] = React.useState<number | null>(null);
  const [hoverDropDeck, setHoverDropDeck] = React.useState<0 | 1 | null>(null);
  const [dragGhostPos, setDragGhostPos] = React.useState<{ x: number; y: number } | null>(null);
  const [dropPulseDeck, setDropPulseDeck] = React.useState<0 | 1 | null>(null);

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
  const dropTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = React.useRef(true);
  const wheelMap = React.useRef<Record<string, (dir: number) => void>>({});
  const vuLevel = React.useRef([0, 0]);
  const sectionRef = React.useRef([-1, -1]);

  const decks = React.useRef<DeckRuntime[]>([
    { playing: false, holding: false, beat0: 0, t0: 0, rate: bpm[0] / 60, cueBeat: 0, grab: null },
    { playing: false, holding: false, beat0: 0, t0: 0, rate: bpm[1] / 60, cueBeat: 0, grab: null },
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

  // Real HTMLAudioElement + Web Audio API mixer graph
  const audio = React.useRef<{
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
  } | null>(null);

  const trackDuration = React.useCallback((i: number) => {
    const tk = live.current.lib[live.current.loaded[i]];
    const elDur = audio.current?.els[i]?.duration;
    if (elDur && Number.isFinite(elDur) && elDur > 5) return elDur;
    return tk.duration || 180;
  }, []);

  const posOf = React.useCallback(
    (i: number, t = nowS()) => {
      const a = audio.current;
      const d = decks.current[i];
      if (a && a.els[i] && a.els[i].readyState >= 1 && !d.holding) {
        const dur = trackDuration(i);
        return clamp((a.els[i].currentTime / dur) * LEN_BEATS, 0, LEN_BEATS);
      }
      const p = d.beat0 + (d.playing && !d.holding ? (t - d.t0) * d.rate : 0);
      return clamp(p, 0, LEN_BEATS);
    },
    [trackDuration]
  );

  const rateOf = (i: number) => (live.current.bpm[i] * (1 + live.current.pitch[i])) / 60;

  const seekBeat = React.useCallback(
    (i: number, beat: number) => {
      const p = clamp(beat, 0, LEN_BEATS - 0.05);
      const d = decks.current[i];
      d.beat0 = p;
      d.t0 = nowS();
      d.rate = rateOf(i);
      const el = audio.current?.els[i];
      if (el && el.src) {
        const dur = trackDuration(i);
        const sec = clamp((p / LEN_BEATS) * dur, 0, Math.max(0, dur - 0.1));
        try {
          if (el.readyState >= 1) el.currentTime = sec;
          else el.dataset.pendingSeek = String(sec);
        } catch {
          /* seek deferred */
        }
      }
    },
    [trackDuration]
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
      a.els[i].playbackRate = clamp(1 + L.pitch[i], 0.5, 1.8);
    }
    a.master.gain.setTargetAtTime(L.sound ? L.master * L.master * 0.85 : 0, t, 0.03);
  }, []);

  const ensureAudio = React.useCallback(() => {
    if (!live.current.sound || typeof window === 'undefined') return;
    try {
      if (!audio.current) {
        const Ctx =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.ratio.value = 3;
        const masterG = ctx.createGain();
        masterG.gain.value = 0;
        masterG.connect(comp).connect(ctx.destination);

        const mkDeck = (deckIdx: number) => {
          const el = new Audio();
          el.preload = 'metadata';
          el.loop = true;
          el.src = live.current.lib[live.current.loaded[deckIdx]].audioUrl;
          el.addEventListener('loadedmetadata', () => {
            if (el.dataset.pendingSeek) {
              const s = parseFloat(el.dataset.pendingSeek);
              delete el.dataset.pendingSeek;
              if (Number.isFinite(s)) el.currentTime = s;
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

          src.connect(input).connect(low).connect(mid).connect(high).connect(lp).connect(hp).connect(analyser).connect(chan).connect(masterG);
          return { el, src, analyser, input, low, mid, high, lp, hp, chan };
        };

        const a = mkDeck(0);
        const b = mkDeck(1);
        audio.current = {
          ctx,
          els: [a.el, b.el],
          sources: [a.src, b.src],
          analysers: [a.analyser, b.analyser],
          analyserBuf: [new Uint8Array(a.analyser.frequencyBinCount), new Uint8Array(b.analyser.frequencyBinCount)],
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
      if (audio.current.ctx.state === 'suspended') {
        void audio.current.ctx.resume();
      }
    } catch {
      /* audio fallback gracefully keeps visual state */
    }
  }, [applyMix]);

  React.useEffect(() => {
    applyMix();
  }, [eq, faders, xfade, master, pitch, sound, applyMix]);

  const paint = React.useCallback(
    (t: number) => {
      const L = live.current;
      const a = audio.current;
      for (let i = 0; i < 2; i++) {
        const pos = posOf(i, t);
        const b = L.bpm[i];
        const dur = trackDuration(i);
        const frac = clamp(pos / LEN_BEATS, 0, 1);
        const trackSec = frac * dur;
        const ang = (trackSec * PLATTER_DPS) % 360;
        const pl = platterRef.current[i];
        if (pl) pl.style.transform = `rotate(${ang.toFixed(2)}deg)`;
        const zw = zoomRef.current[i];
        if (zw) zw.setAttribute('transform', `translate(${(ZW / 2 - pos * PPB).toFixed(2)} 0)`);
        const ov = ovRef.current[i];
        if (ov) ov.setAttribute('width', (OVW * frac).toFixed(2));
        const oh = ovHeadRef.current[i];
        if (oh) oh.setAttribute('x', (OVW * frac - 0.5).toFixed(2));
        const pr = progRef.current[i];
        if (pr) pr.setAttribute('stroke-dashoffset', (175.9 * (1 - frac)).toFixed(2));
        const rate = 1 + L.pitch[i];
        const rm = remainRef.current[i];
        const rtxt = `-${fmtTime((dur - trackSec) / rate)}`;
        if (rm && rm.textContent !== rtxt) rm.textContent = rtxt;
        const el = elapsedRef.current[i];
        const etxt = fmtTime(trackSec / rate);
        if (el && el.textContent !== etxt) el.textContent = etxt;
        const bar = Math.floor(pos / 4);
        const btxt = `${String(Math.min(BARS, bar + 1)).padStart(2, '0')}.${Math.floor(pos % 4) + 1}`; // taste-skill-ignore
        const bt = barRef.current[i];
        if (bt && bt.textContent !== btxt) bt.textContent = btxt;

        const d = decks.current[i];
        const beatIdx = Math.floor((trackSec * b) / 60) % 4;
        phaseRef.current[i].forEach((box, k) => {
          if (box) box.style.opacity = k === beatIdx ? '1' : '0.24';
        });

        let lvl = 0;
        if (d.playing && !d.holding) {
          let rms = peakAt(L.lib[L.loaded[i]], frac);
          if (a) {
            const buf = a.analyserBuf[i];
            a.analysers[i].getByteTimeDomainData(buf);
            let sum = 0;
            for (let k = 0; k < buf.length; k++) {
              const norm = (buf[k] - 128) / 128;
              sum += norm * norm;
            }
            const realRms = Math.sqrt(sum / buf.length) * 3.1;
            if (realRms > 0.02) rms = realRms;
          }
          const e = L.eq[i];
          lvl = rms * trimOf(e.gain) * Math.pow(L.faders[i], 1.3) * xfOf(i, L.xfade) * 1.4;
        }
        vuLevel.current[i] += (lvl - vuLevel.current[i]) * (lvl > vuLevel.current[i] ? 0.55 : 0.14);
        const lit = Math.round(clamp(vuLevel.current[i], 0, 1) * 10);
        vuRef.current[i].forEach((led, k) => {
          if (led) led.style.opacity = k < lit ? '1' : '0.16';
        });
        const ring = ringRef.current[i];
        if (ring) ring.style.opacity = d.playing ? (0.55 + 0.45 * Math.exp(-(pos % 1) * 3.5)).toFixed(3) : '0.28';

        const sec = sectionOf(bar);
        if (sec !== sectionRef.current[i]) {
          sectionRef.current[i] = sec;
          rerender();
        }
      }
    },
    [posOf, trackDuration]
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
        if (p >= end) seekBeat(i, lp.start + ((p - lp.start) % lp.len));
      }
      if (d.playing || d.holding) busy = true;
    }
    if (visibleRef.current) paint(t);
    const meters = vuLevel.current[0] > 0.01 || vuLevel.current[1] > 0.01;
    if (busy || meters) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = null;
    }
  }, [paint, posOf, seekBeat]);

  const ensureLoop = React.useCallback(() => {
    if (rafRef.current == null && typeof window !== 'undefined') rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  useIsoLayoutEffect(() => {
    paint(nowS());
  });

  const setDeckPlaying = (i: number, on: boolean) => {
    const d = decks.current[i];
    if (on) {
      ensureAudio();
      let p = posOf(i);
      if (p >= LEN_BEATS - 0.1) p = d.cueBeat;
      d.playing = true;
      d.t0 = nowS();
      d.beat0 = p;
      d.rate = rateOf(i);
      const el = audio.current?.els[i];
      if (el) {
        const expectedSrc = live.current.lib[live.current.loaded[i]].audioUrl;
        if (!el.src.endsWith(expectedSrc)) el.src = expectedSrc;
        void el.play().catch(() => {});
      }
    } else {
      d.beat0 = posOf(i);
      d.playing = false;
      audio.current?.els[i]?.pause();
    }
    setPlaying((prev) => (i === 0 ? [on, prev[1]] : [prev[0], on]));
    ensureLoop();
  };

  const togglePlay = (i: number) => {
    setInspectId(`play${i}`);
    setDeckPlaying(i, !decks.current[i].playing);
  };

  const cuePress = (i: number) => {
    setInspectId(`cue${i}`);
    ensureAudio();
    const d = decks.current[i];
    if (d.playing) {
      setDeckPlaying(i, false);
      seekBeat(i, d.cueBeat);
    } else {
      const p = posOf(i);
      if (Math.abs(p - d.cueBeat) > 0.5) d.cueBeat = Math.floor(p * 4) / 4;
      seekBeat(i, d.cueBeat);
    }
    loops.current[i].on = false;
    rerender();
    paint(nowS());
  };

  const hotCue = (i: number, k: number) => {
    setInspectId(`pad${i}`);
    ensureAudio();
    loops.current[i].on = false;
    seekBeat(i, HOT_CUES[k] * 4);
    setLastCue((c) => (i === 0 ? [k, c[1]] : [c[0], k]));
    if (!decks.current[i].playing) setDeckPlaying(i, true);
    paint(nowS());
  };

  const beatJump = (i: number, n: number) => {
    setInspectId(`search${i}`);
    ensureAudio();
    const lp = loops.current[i];
    const p = posOf(i);
    const np = clamp(p + n, 0, LEN_BEATS - 0.1);
    if (lp.on) lp.start = clamp(lp.start + (np - p), 0, LEN_BEATS - lp.len);
    seekBeat(i, np);
    rerender();
    paint(nowS());
  };

  const loopToggle = (i: number) => {
    setInspectId(`loop${i}`);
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
    setInspectId(`loop${i}`);
    const lp = loops.current[i];
    lp.len = clamp(lp.len * f, 1, 32);
    if (lp.on) lp.start = Math.min(lp.start, LEN_BEATS - lp.len);
    rerender();
  };

  const setPitchFor = (i: number, p: number, keepSync = false) => {
    const v = clamp(p, -PITCH_RANGE, PITCH_RANGE);
    const pos = posOf(i);
    live.current.pitch = i === 0 ? [v, live.current.pitch[1]] : [live.current.pitch[0], v];
    decks.current[i].beat0 = pos;
    decks.current[i].t0 = nowS();
    decks.current[i].rate = rateOf(i);
    if (audio.current?.els[i]) {
      audio.current.els[i].playbackRate = clamp(1 + v, 0.5, 1.8);
    }
    setPitch(live.current.pitch as [number, number]);
    if (!keepSync) setSynced((s) => (i === 0 ? [false, s[1]] : [s[0], false]));
  };

  const sync = (i: number) => {
    setInspectId(`sync${i}`);
    const j = 1 - i;
    const target = live.current.bpm[j] * (1 + live.current.pitch[j]);
    setPitchFor(i, target / live.current.bpm[i] - 1, true);
    setSynced((s) => (i === 0 ? [true, s[1]] : [s[0], true]));
  };

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1900);
  };

  const triggerDropAnim = (i: 0 | 1) => {
    setDropPulseDeck(i);
    if (dropTimer.current) clearTimeout(dropTimer.current);
    dropTimer.current = setTimeout(() => setDropPulseDeck(null), 500);
  };

  const loadDeck = (i: 0 | 1, trackIdx: number, autoStart = true) => {
    ensureAudio();
    const next: [number, number] = i === 0 ? [trackIdx, live.current.loaded[1]] : [live.current.loaded[0], trackIdx];
    live.current.loaded = next;
    live.current.bpm = [lib[next[0]].bpm, lib[next[1]].bpm];

    const d = decks.current[i];
    const startBeat = 0;
    d.beat0 = startBeat;
    d.cueBeat = startBeat;
    d.holding = false;
    d.grab = null;
    loops.current[i].on = false;
    vuLevel.current[i] = 0;

    setLoaded(next);
    setTargetDeck(i);
    setLastCue((c) => (i === 0 ? [-1, c[1]] : [c[0], -1]));
    setSynced((s) => (i === 0 ? [false, s[1]] : [s[0], false]));

    const tk = lib[trackIdx];
    const el = audio.current?.els[i];
    if (el) {
      el.pause();
      el.src = tk.audioUrl;
      el.load();
      el.currentTime = 0;
    }

    triggerDropAnim(i);
    flash(`Caricato su Deck ${i === 0 ? 'A' : 'B'}: ${tk.dateShort} · ${tk.songTitle}`);

    if (autoStart) {
      if (i === 0 && live.current.xfade > 0.35) setXfade(-0.55);
      if (i === 1 && live.current.xfade < -0.35) setXfade(0.55);
      setDeckPlaying(i, true);
    } else {
      paint(nowS());
    }
  };

  const resetMix = () => {
    setEq([
      { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
      { gain: 0.74, hi: 0.5, mid: 0.5, low: 0.5, color: 0.5 },
    ]);
    setFaders([0.88, 0.88]);
    setXfade(0);
    setPitchFor(0, 0);
    setPitchFor(1, 0);
    setMaster(0.8);
    flash('EQ, Filtro e Crossfader riportati al centro');
  };

  // Drag-from-selector down onto the DJ console (mouse pointer drag + native HTML5 fallback)
  const dragStartRef = React.useRef<{ idx: number; startX: number; startY: number; active: boolean } | null>(null);

  React.useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds) return;
      const dy = e.clientY - ds.startY;
      const dx = Math.abs(e.clientX - ds.startX);
      if (!ds.active && dy > 10 && dy > dx * 0.75) {
        ds.active = true;
        setDraggingTrackIdx(ds.idx);
      }
      if (!ds.active) return;

      setDragGhostPos({ x: e.clientX, y: e.clientY });

      const st = stageRef.current?.getBoundingClientRect();
      if (st && e.clientX >= st.left - 24 && e.clientX <= st.right + 24 && e.clientY >= st.top - 24 && e.clientY <= st.bottom + 24) {
        setHoverDropDeck(e.clientX < st.left + st.width / 2 ? 0 : 1);
      } else {
        setHoverDropDeck(null);
      }
    };

    const onWinUp = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds) return;
      dragStartRef.current = null;

      if (ds.active) {
        const st = stageRef.current?.getBoundingClientRect();
        if (st && e.clientX >= st.left - 24 && e.clientX <= st.right + 24 && e.clientY >= st.top - 24 && e.clientY <= st.bottom + 24) {
          const dropDeck: 0 | 1 = e.clientX < st.left + st.width / 2 ? 0 : 1;
          loadDeck(dropDeck, ds.idx, true);
        }
        setDraggingTrackIdx(null);
        setHoverDropDeck(null);
        setDragGhostPos(null);
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  });

  const angleAt = (i: number, e: React.PointerEvent) => {
    const r = jogRef.current[i]?.getBoundingClientRect();
    if (!r) return 0;
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    return (Math.atan2(ny, nx) * 180) / Math.PI;
  };
  const onJogDown = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    setInspectId(`jog${i}`);
    ensureAudio();
    if (e.pointerType === 'touch') return; // Prevent trapping touch scroll on mobile jog
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const d = decks.current[i];
    d.beat0 = posOf(i);
    d.holding = true;
    d.grab = angleAt(i, e);
    if (audio.current?.els[i] && d.playing) {
      audio.current.els[i].pause();
    }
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
    const nextBeat = clamp(d.beat0 + ((delta / PLATTER_DPS) * live.current.bpm[i]) / 60, 0, LEN_BEATS);
    seekBeat(i, nextBeat);
    if (!d.playing) paint(nowS());
  };
  const onJogUp = (i: number) => () => {
    const d = decks.current[i];
    if (d.grab == null) return;
    d.grab = null;
    d.holding = false;
    seekBeat(i, d.beat0);
    if (d.playing && audio.current?.els[i]) {
      void audio.current.els[i].play().catch(() => {});
    }
    rerender();
    ensureLoop();
  };
  const onJogKey = (i: number) => (e: React.KeyboardEvent) => {
    const s = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!s) return;
    e.preventDefault();
    seekBeat(i, posOf(i) + s * 1.5);
    paint(nowS());
    rerender();
  };

  // Cleanup Audio & ViewTransitions navigation teardown
  React.useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    setReduced(!!mq?.matches);

    const stopAllAudio = () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (audio.current) {
        audio.current.els.forEach((el) => {
          try {
            el.pause();
            el.removeAttribute('src');
            el.load();
          } catch {
            /* cleanup */
          }
        });
        void audio.current.ctx.close().catch(() => {});
        audio.current = null;
      }
    };

    document.addEventListener('astro:before-preparation', stopAllAudio);
    return () => {
      document.removeEventListener('astro:before-preparation', stopAllAudio);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (dropTimer.current) clearTimeout(dropTimer.current);
      stopAllAudio();
    };
  }, []);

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
        setFit(w > 0 ? Math.min(1, (w - 16) / px) : 1);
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
    `translate3d(0, ${(OFFSET_Y * s).toFixed(1)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, ${s.toFixed(4)}) rotateX(${(TILT_X - ty * 4).toFixed(2)}deg) rotateZ(${(tx * 2.5).toFixed(2)}deg)`;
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
  const knobCap = mix(knob, WHITE, lightKnob ? 0 : 0.06);
  const capSide = mix(knob, BLACK, 0.35);
  const rubber = mix(panel, BLACK, 0.42);
  const rubberSide = mix(panel, BLACK, 0.62);
  const kp = { ink, cap: knobCap, side: knobSide, mark: knobMark, wheel: wheelMap, onInspect: setInspectId } as const;

  const setEqFor = (i: number, k: keyof Eq) => (v: number) =>
    setEq((prev) => {
      const next: [Eq, Eq] = [{ ...prev[0] }, { ...prev[1] }];
      next[i][k] = v;
      return next;
    });

  const zooms = React.useMemo(() => lib.map((tk) => zoomPath(tk, 20)), [lib]);
  const overviews = React.useMemo(() => lib.map((tk) => overviewPath(tk, 11)), [lib]);

  const smallText = (txt: string, color: string, sz = 7.5) => (
    <span style={{ font: `800 ${sz}px/1 ${FONT}`, letterSpacing: '0.08em', color, whiteSpace: 'nowrap' }}>{txt}</span>
  );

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
              color: lcdA(0.95),
              fontFamily: FONT,
            }}
          >
            {/* Header Strip */}
            <div
              style={{
                ...ABS,
                left: 6,
                right: 6,
                top: 4,
                height: 11,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                font: `800 7px/11px ${FONT}`,
                letterSpacing: '0.1em',
              }}
            >
              <span>{brandName.slice(0, 12).toUpperCase()} · {modelName.slice(0, 12).toUpperCase()}</span>
              <span style={{ marginLeft: 'auto', color: playing[0] || playing[1] ? alpha(deckC[0], 1) : lcdA(0.65) }}>
                {playing[0] || playing[1] ? '● IN RIPRODUZIONE' : 'PRONTO · PREMI PLAY'}
              </span>
            </div>

            {/* Dual Real Audio Waveforms */}
            {[0, 1].map((i) => {
              const lp = loops.current[i];
              const dc = deckC[i];
              return (
                <svg key={i} width={ZW} height={26} viewBox={`0 0 ${ZW} 26`} style={{ ...ABS, left: 0, top: 18 + i * 28 }} aria-hidden="true">
                  <rect x={0} y={0} width={ZW} height={26} fill="rgba(255,255,255,.03)" />
                  <g ref={(el) => { zoomRef.current[i] = el; }}>
                    {lp.on && (
                      <rect x={lp.start * PPB} y={0} width={lp.len * PPB} height={26} fill={alpha(accent, 0.25)} stroke={alpha(accent, 0.95)} strokeWidth={0.9} />
                    )}
                    <path d={zooms[loaded[i]]} stroke={alpha(dc, 0.92)} strokeWidth={1.15} transform="translate(0 3)" />
                    {HOT_CUES.map((bar, k) => (
                      <path key={k} d={`M${bar * 4 * PPB} 0 l5 0 l-5 6 z`} fill={alpha(SECTION_RGB[sectionOf(bar)], 1)} />
                    ))}
                  </g>
                  <rect x={ZW / 2 - 0.75} y={0} width={1.5} height={26} fill="rgba(255,255,255,.95)" />
                  <rect x={3} y={3} width={11} height={11} rx={1.5} fill={alpha(dc, 1)} />
                  <text x={8.5} y={11} textAnchor="middle" fontSize={7.5} fontWeight={800} fontFamily={FONT} fill="#07090B">
                    {i === 0 ? 'A' : 'B'}
                  </text>
                </svg>
              );
            })}

            {/* Beat Phase Row */}
            <div style={{ ...ABS, left: 0, top: 76, width: ZW, height: 7 }}>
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
                      height: 6,
                      borderRadius: 1,
                      background: alpha(deckC[i], 1),
                      opacity: 0.24,
                    }}
                  />
                ))
              )}
              <div style={{ ...ABS, left: ZW / 2 - 20, top: 0, width: 40, textAlign: 'center', font: `800 5.5px/6px ${FONT}`, letterSpacing: '0.12em', color: lcdA(0.55) }}>
                BATTUTA
              </div>
            </div>

            {/* Simplified, Generous Deck A / B Cards (No Cramped Listbox) */}
            {[0, 1].map((i) => {
              const tk = lib[loaded[i]];
              const dc = deckC[i];
              const eff = tk.bpm * (1 + pitch[i]);
              const lp = loops.current[i];
              const isDropTarget = hoverDropDeck === i;
              return (
                <div
                  key={i}
                  style={{
                    ...ABS,
                    left: i === 0 ? 4 : ZW / 2 + 2,
                    top: 86,
                    width: ZW / 2 - 6,
                    height: 64,
                    borderRadius: 3,
                    background: isDropTarget ? alpha(dc, 0.22) : 'rgba(255,255,255,.055)',
                    boxShadow: playing[i] || isDropTarget ? `inset 0 0 0 1.5px ${alpha(dc, 0.85)}` : 'inset 0 0 0 1px rgba(255,255,255,.08)', // taste-skill-ignore
                    transition: 'background-color 140ms ease, box-shadow 140ms ease',
                  }}
                >
                  <div style={{ ...ABS, left: 6, right: 6, top: 5, height: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ font: `800 7.5px/11px ${FONT}`, color: '#07090B', background: alpha(dc, 1), borderRadius: 1.5, padding: '0 4px' }}>
                      DECK {i === 0 ? 'A' : 'B'}
                    </span>
                    <span style={{ font: `700 8px/11px ${FONT}`, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: lcdA(0.95) }}>
                      {tk.dateShort}
                    </span>
                    <span style={{ font: `800 6.5px/11px ${FONT}`, color: '#07090B', background: lcdA(0.82), borderRadius: 1.5, padding: '0 3px' }}>
                      {tk.key}
                    </span>
                  </div>

                  <div style={{ ...ABS, left: 6, right: 6, top: 18, height: 12, font: `700 8.5px/12px ${FONT}`, color: lcdA(1), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {tk.songTitle} · {tk.artist}
                  </div>

                  <div style={{ ...ABS, left: 6, right: 6, top: 32, height: 14, display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ font: `700 13px/14px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }}>{eff.toFixed(1)}</span>
                    <span style={{ font: `800 5.5px/14px ${FONT}`, color: lcdA(0.65), letterSpacing: '0.08em' }}>BPM</span>
                    {lp.on && (
                      <span style={{ font: `800 6px/9px ${FONT}`, color: '#07090B', background: alpha(accent, 1), borderRadius: 1.5, padding: '0 3px', alignSelf: 'center' }}>
                        LOOP {lp.len}
                      </span>
                    )}
                    <span style={{ marginLeft: 'auto', font: `700 9.5px/14px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }} ref={(el) => { remainRef.current[i] = el; }}>
                      -00:00
                    </span>
                  </div>

                  <svg width={OVW} height={11} viewBox={`0 0 ${OVW} 11`} style={{ ...ABS, left: 6, top: 49 }} aria-hidden="true">
                    <path d={overviews[loaded[i]]} stroke={alpha(dc, 0.85)} strokeWidth={0.85} />
                    <rect ref={(el) => { ovRef.current[i] = el; }} x={0} y={0} width={0} height={11} fill="rgba(7,9,12,.58)" />
                    <rect ref={(el) => { ovHeadRef.current[i] = el; }} x={0} y={0} width={1.2} height={11} fill="#fff" />
                  </svg>
                  <div style={{ ...ABS, left: OVW + 10, right: 6, top: 47, height: 14, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', font: `700 6.5px/6.5px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', gap: 1 }}>
                    <span ref={(el) => { elapsedRef.current[i] = el; }} style={{ color: lcdA(0.75) }}>00:00</span>
                    <span ref={(el) => { barRef.current[i] = el; }} style={{ color: lcdA(0.55) }}>01.1</span>
                  </div>
                </div>
              );
            })}

            {/* Bottom Drop Status Strip inside LCD */}
            <div
              style={{
                ...ABS,
                left: 4,
                right: 4,
                top: 154,
                height: 14,
                borderRadius: 2,
                background: draggingTrackIdx != null ? alpha(accent, 0.28) : 'rgba(255,255,255,.04)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                font: `700 6.8px/14px ${FONT}`,
                letterSpacing: '0.08em',
                color: draggingTrackIdx != null ? lcdA(1) : lcdA(0.65),
              }}
            >
              {draggingTrackIdx != null
                ? '↓ RILASCIA SU DECK A (SINISTRA) O DECK B (DESTRA)'
                : '↓ TRASCINA UNA TRACCIA DALLA BARRA SOPRA PER MIXARLA QUI'}
            </div>

            {toast && (
              <div
                role="status"
                style={{
                  ...ABS,
                  left: 14,
                  right: 14,
                  top: 136,
                  height: 28,
                  borderRadius: 3,
                  background: 'rgba(7,9,12,.94)',
                  boxShadow: `inset 0 0 0 1px ${alpha(accent, 0.95)}`, // taste-skill-ignore
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  font: `700 7.5px/1.2 ${FONT}`,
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

  const renderDeck = (i: 0 | 1) => {
    const mirror = i === 1;
    const X = (x: number) => (mirror ? W - x : x);
    const dc = deckC[i];
    const d = decks.current[i];
    const lp = loops.current[i];
    const pos = posOf(i);
    const sec = sectionOf(Math.floor(pos / 4));
    const atCue = Math.abs(pos - d.cueBeat) < 0.5;
    const isPlaying = playing[i];
    const isDropTarget = hoverDropDeck === i;
    const isDropping = dropPulseDeck === i;
    const jx = X(166);
    const jy = 260;
    const tempoX = X(30);
    const tX = X(56);
    const rowX0 = mirror ? W - 272 : 64;
    const padX0 = mirror ? W - 271 : 104;
    const letter = i === 0 ? 'A' : 'B';
    const mode = padMode[i];
    const small = { top: rubber, side: rubberSide, blinkName, onInspect: setInspectId } as const;

    return (
      <React.Fragment key={i}>
        <Label x={rowX0 + 18} y={40} text={`DECK ${letter}`} color={alpha(dc, 0.95)} size={9} align="left" w={56} />
        <Label x={rowX0 + 165} y={24} text="SALTA 4 BEAT" color={inkSoft} size={7.5} w={96} />
        <Pad x={rowX0 + 142} y={42} w={42} h={21} {...small} inspectKey={`search${i}`} onPress={() => beatJump(i, -4)} aria={`Salta indietro ${letter}`}>
          {smallText('◀◀ −4', ink, 7)}
        </Pad>
        <Pad x={rowX0 + 188} y={42} w={42} h={21} {...small} inspectKey={`search${i}`} onPress={() => beatJump(i, 4)} aria={`Salta avanti ${letter}`}>
          {smallText('+4 ▶▶', ink, 7)}
        </Pad>

        <Label x={rowX0 + 100} y={76} text="LOOP A CICLO" color={inkSoft} size={7.5} w={96} />
        <Pad x={rowX0 + 36} y={94} w={74} h={22} {...small} inspectKey={`loop${i}`} glow={accent} lit={lp.on ? 1 : 0} blink={false} onPress={() => loopToggle(i)} aria={`Loop ${letter}`} pressedState={lp.on}>
          {smallText(lp.on ? `ESCI LOOP` : `LOOP ${lp.len}`, lp.on ? alpha(accent, 1) : ink, 7)}
        </Pad>
        <Pad x={rowX0 + 108} y={94} w={52} h={22} {...small} inspectKey={`loop${i}`} onPress={() => loopSize(i, 0.5)} aria={`Dimezza loop ${letter}`}>
          {smallText('½×', ink, 8)}
        </Pad>
        <Pad x={rowX0 + 168} y={94} w={52} h={22} {...small} inspectKey={`loop${i}`} onPress={() => loopSize(i, 2)} aria={`Raddoppia loop ${letter}`}>
          {smallText('2×', ink, 8)}
        </Pad>

        {/* Platter Drop Target Outline during Drag */}
        {draggingTrackIdx != null && (
          <div
            style={{
              ...at(jx, jy, JOG_R * 2 + 34, JOG_R * 2 + 34, 16),
              borderRadius: '50%',
              border: `2.5px dashed ${isDropTarget ? alpha(dc, 1) : alpha(dc, 0.45)}`,
              background: isDropTarget ? alpha(dc, 0.14) : 'transparent',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 120ms ease',
            }}
          >
            <span
              style={{
                background: 'rgba(9,9,11,0.92)',
                color: alpha(dc, 1),
                padding: '4px 10px',
                borderRadius: 4,
                font: `800 10px/1.2 ${FONT}`,
                letterSpacing: '0.08em',
              }}
            >
              {isDropTarget ? `RILASCIA SU ${letter}` : `DECK ${letter}`}
            </span>
          </div>
        )}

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
            background: `radial-gradient(circle, rgba(0,0,0,0) ${JOG_R + 3}px, ${alpha(dc, isDropTarget || isDropping ? 1 : 0.95)} ${JOG_R + 4}px ${JOG_R + (isDropping ? 8 : 5.5)}px, rgba(0,0,0,0) ${JOG_R + 9}px)`, // taste-skill-ignore
            filter: `drop-shadow(0 0 ${isDropping ? 12 : 4}px ${alpha(dc, 0.9)})`, // taste-skill-ignore
            opacity: isDropTarget || isDropping ? 1 : 0.28,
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
          aria-label={`Jog wheel ${letter}: scratch e ricerca`}
          aria-valuemin={0}
          aria-valuemax={LEN_BEATS}
          aria-valuenow={Math.round(pos)}
          aria-valuetext={`Battuta ${Math.floor(pos / 4) + 1}`}
          onPointerEnter={() => setInspectId(`jog${i}`)}
          onFocus={() => setInspectId(`jog${i}`)}
          onPointerDown={onJogDown(i)}
          onPointerMove={onJogMove(i)}
          onPointerUp={onJogUp(i)}
          onPointerCancel={onJogUp(i)}
          onKeyDown={onJogKey(i)}
          className={isDropping ? 'dj-platter-snap' : undefined}
          style={{ ...at(jx, jy, JOG_R * 2, JOG_R * 2, 14), borderRadius: '50%', cursor: 'grab', outline: 'none', touchAction: 'manipulation', overflow: 'hidden' }}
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
              left: JOG_R - 38,
              top: JOG_R - 38,
              width: 76,
              height: 76,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 40% 30%, #1d2026, #07080a 70%)', // taste-skill-ignore
              boxShadow: `0 0 0 2px ${mix(metal, BLACK, 0.4)}, 0 0 0 3px rgba(0,0,0,.6)`, // taste-skill-ignore
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
            }}
          >
            <svg width={76} height={76} viewBox="-38 -38 76 76" style={{ ...ABS, inset: 0 }} aria-hidden="true">
              <circle r={30} fill="none" stroke={alpha(WHITE, 0.1)} strokeWidth={3} />
              <circle ref={(el) => { progRef.current[i] = el; }} r={30} fill="none" stroke={alpha(dc, 1)} strokeWidth={3} strokeDasharray="175.9" strokeDashoffset="175.9" transform="rotate(-90)" strokeLinecap="round" />
            </svg>
            <span style={{ font: `800 18px/1 ${FONT}`, color: alpha(lcd, 0.96) }}>{letter}</span>
            <span style={{ font: `800 6.5px/1.2 ${FONT}`, letterSpacing: '0.12em', color: isPlaying ? alpha(dc, 1) : alpha(SECTION_RGB[sec], 0.92) }}>
              {isPlaying ? 'IN PLAY' : 'SCRATCH'}
            </span>
          </div>
        </div>

        <Label x={tempoX} y={138} text="TEMPO" color={ink} size={8} />
        <Label x={tempoX} y={150} text="−8%" color={inkSoft} size={7} />
        <Label x={tempoX} y={378} text="+8%" color={inkSoft} size={7} />
        <Fader
          id={`tempo${i}`}
          x={tempoX}
          y={264}
          length={208}
          value={0.5 - pitch[i] / (PITCH_RANGE * 2)}
          onChange={(v) => setPitchFor(i, (0.5 - v) * PITCH_RANGE * 2)}
          onInspect={setInspectId}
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
        <Pad x={tempoX} y={404} w={44} h={20} {...small} inspectKey={`sync${i}`} glow={dc} lit={synced[i] ? 1 : 0} onPress={() => sync(i)} aria={`Sync BPM ${letter}`} pressedState={synced[i]}>
          {smallText('SYNC', synced[i] ? alpha(dc, 1) : ink, 7.5)}
        </Pad>

        <Pad x={tX} y={456} w={48} h={48} round {...small} inspectKey={`cue${i}`} glow={[245, 190, 60]} lit={isPlaying ? 0.35 : 1} blink={!isPlaying && !atCue} onPress={() => cuePress(i)} aria={`Cue torna all'inizio ${letter}`}>
          {smallText('CUE', 'rgb(255,204,77)', 9.5)}
          {smallText('INIZIO', 'rgba(255,204,77,0.85)', 5.5)}
        </Pad>
        <Pad x={tX} y={516} w={54} h={54} round {...small} inspectKey={`play${i}`} glow={accent} lit={isPlaying ? 1 : 0.9} blink={!isPlaying} onPress={() => togglePlay(i)} aria={isPlaying ? `Pausa Deck ${letter}` : `Play Deck ${letter}`} pressedState={isPlaying}>
          <svg width={20} height={12} viewBox="0 0 20 12" aria-hidden="true">
            <path d="M1 1 L9 6 L1 11 Z" fill={alpha(WHITE, 0.96)} />
            <rect x={12} y={1} width={2.8} height={10} fill={alpha(WHITE, 0.96)} />
            <rect x={16.5} y={1} width={2.8} height={10} fill={alpha(WHITE, 0.96)} />
          </svg>
          {smallText(isPlaying ? 'PAUSA' : 'PLAY', alpha(WHITE, 0.96), 6.5)}
        </Pad>

        {(['cue', 'jump'] as const).map((m, k) => (
          <Pad key={m} x={padX0 + 41 + k * 85} y={422} w={82} h={19} {...small} inspectKey={`pad${i}`} glow={dc} lit={mode === m ? 0.8 : 0} onPress={() => setPadMode((pm) => (i === 0 ? [m, pm[1]] : [pm[0], m]))} aria={`Modalità pad ${m === 'cue' ? 'Punti chiave' : 'Salta tempo'} ${letter}`} pressedState={mode === m}>
            {smallText(m === 'cue' ? 'PUNTI BRANO' : 'SALTA BEAT', mode === m ? alpha(dc, 1) : ink, 6.8)}
          </Pad>
        ))}

        {Array.from({ length: 8 }, (_, k) => {
          const x = padX0 + 19 + (k % 4) * 43;
          const y = 458 + Math.floor(k / 4) * 44;
          if (mode === 'cue') {
            const bar = HOT_CUES[k];
            const c = SECTION_RGB[sectionOf(bar)];
            const active = lastCue[i] === k;
            return (
              <Pad key={`c${k}`} x={x} y={y} w={39} h={38} top={active ? mix(c, WHITE, 0.14) : mix(c, BLACK, 0.6)} side={mix(c, BLACK, 0.8)} glow={c} lit={active ? 0.95 : 0.35} onPress={() => hotCue(i, k)} onInspect={setInspectId} inspectKey={`pad${i}`} aria={`Salta punto ${k + 1} (${SECTION_NAMES[sectionOf(bar)]}) deck ${letter}`} blinkName={blinkName}>
                {smallText(String(k + 1), active ? alpha(BLACK, 0.9) : alpha(WHITE, 0.95), 9.5)}
                {smallText(SECTION_NAMES[sectionOf(bar)], active ? alpha(BLACK, 0.8) : alpha(WHITE, 0.82), 5.6)}
              </Pad>
            );
          }
          const n = JUMPS[k];
          return (
            <Pad key={`j${k}`} x={x} y={y} w={39} h={38} top={mix(dc, BLACK, 0.62)} side={mix(dc, BLACK, 0.82)} glow={dc} lit={0.4} onPress={() => beatJump(i, n)} onInspect={setInspectId} inspectKey={`pad${i}`} aria={`Salta ${n > 0 ? 'avanti' : 'indietro'} ${Math.abs(n)} beat deck ${letter}`} blinkName={blinkName}>
              {smallText(n < 0 ? `◀ ${-n}` : `${n} ▶`, alpha(WHITE, 0.95), 8.5)}
              {smallText('BEAT', alpha(WHITE, 0.78), 5.6)}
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
        <Label x={MIX_C - 85} y={226} text="CANALE A" color={alpha(deckC[0], 0.95)} size={8.5} w={76} />
        <Label x={MIX_C} y={226} text="MIXER" color={inkSoft} size={7.5} w={60} />
        <Label x={MIX_C + 85} y={226} text="CANALE B" color={alpha(deckC[1], 0.95)} size={8.5} w={76} />

        {[0, 1].map((i) => {
          const x = chX[i];
          const e = eq[i];
          const letter = i === 0 ? 'A' : 'B';
          const lblSide = (i === 0 ? 'left' : 'right') as 'left' | 'right';
          return (
            <React.Fragment key={i}>
              <Knob id={`gain${i}`} x={x} y={266} r={13} value={e.gain} def={0.74} onChange={setEqFor(i, 'gain')} label="GAIN" aria={`Trim guadagno ${letter}`} labelAt={lblSide} {...kp} />
              <Knob id={`hi${i}`} x={x} y={306} r={13} value={e.hi} def={0.5} onChange={setEqFor(i, 'hi')} label="ALTI" aria={`Alti EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`mid${i}`} x={x} y={346} r={13} value={e.mid} def={0.5} onChange={setEqFor(i, 'mid')} label="MEDI" aria={`Medi EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`low${i}`} x={x} y={386} r={13} value={e.low} def={0.5} onChange={setEqFor(i, 'low')} label="BASSI" aria={`Bassi EQ ${letter}`} bipolar labelAt={lblSide} {...kp} />
              <Knob id={`color${i}`} x={x} y={428} r={14} value={e.color} def={0.5} onChange={setEqFor(i, 'color')} onInspect={setInspectId} label="FILTRO" aria={`Filtro club ${letter}`} bipolar labelAt={lblSide} ink={ink} cap={mix(deckC[i], BLACK, 0.35)} side={mix(deckC[i], BLACK, 0.65)} mark={alpha(WHITE, 0.95)} wheel={wheelMap} />
              <Fader id={`ch${i}`} x={x} y={506} length={70} value={faders[i]} onChange={(v) => setFaders((f) => (i === 0 ? [v, f[1]] : [f[0], v]))} onInspect={setInspectId} aria={`Volume canale ${letter}`} step={0.05} def={0.88} cap={knobCap} capSide={capSide} line={alpha(WHITE, 0.95)} ink={ink} slot={slot} wheel={wheelMap} capW={28} capD={14} />
              <Label x={x} y={553} text={`VOL ${letter}`} color={inkSoft} size={7} w={48} />
            </React.Fragment>
          );
        })}

        <Label x={MIX_C} y={252} text="LIVELLO" color={inkSoft} size={7} />
        {[0, 1].map((i) => (
          <React.Fragment key={i}>
            {Array.from({ length: 10 }, (_, k) => {
              const c: RGB = k >= 9 ? [217, 25, 40] : k >= 7 ? [255, 176, 32] : [70, 230, 120];
              return (
                <div
                  key={k}
                  ref={(el) => { vuRef.current[i][k] = el; }}
                  style={{
                    ...at(MIX_C - 7 + i * 14, 390 - k * 13, 9, 9, 0.35),
                    borderRadius: 1.5,
                    background: alpha(c, 1),
                    boxShadow: `0 0 5px ${alpha(c, 0.7)}`, // taste-skill-ignore
                    opacity: 0.16,
                    pointerEvents: 'none',
                  }}
                />
              );
            })}
          </React.Fragment>
        ))}
        <Label x={MIX_C - 8} y={405} text="A" color={alpha(deckC[0], 0.95)} size={7} w={12} />
        <Label x={MIX_C + 8} y={405} text="B" color={alpha(deckC[1], 0.95)} size={7} w={12} />

        <Knob id="master" x={MIX_C} y={442} r={13} value={master} def={0.8} onChange={setMaster} onInspect={setInspectId} label="MASTER" aria="Volume generale" ink={ink} cap={mix(accent, BLACK, 0.2)} side={mix(accent, BLACK, 0.55)} mark={alpha(WHITE, 0.95)} wheel={wheelMap} />
        <Label x={MIX_C} y={495} text={brandName.slice(0, 12)} color={alpha(WHITE, 0.95)} size={14} weight={900} spacing="0.03em" w={150} />
        <Label x={MIX_C} y={511} text="CROSSFADER A ↔ B" color={inkSoft} size={7} w={128} />

        <Label x={MIX_C - 78} y={560} text="A" color={alpha(deckC[0], 0.95)} size={8.5} w={14} weight={900} />
        <Label x={MIX_C + 78} y={560} text="B" color={alpha(deckC[1], 0.95)} size={8.5} w={14} weight={900} />
        <Fader id="xfade" x={MIX_C} y={560} length={128} horizontal value={(xfade + 1) / 2} onChange={(v) => setXfade(v * 2 - 1)} onInspect={setInspectId} aria="Crossfader A B" step={0.05} def={0.5} cap={knobCap} capSide={capSide} line={alpha(WHITE, 0.95)} ink={ink} slot={slot} wheel={wheelMap} capW={14} capD={26} ticks={11} />
      </>
    );
  };

  const anyPlaying = playing[0] || playing[1];
  const activeHint = inspectId ? CONTROL_HELP[inspectId] : null;
  const draggingTrack = draggingTrackIdx != null ? lib[draggingTrackIdx] : null;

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
      <style>{`@keyframes ${blinkName}{0%,55%{opacity:1}56%,100%{opacity:.4}}`}</style>

      {/* Custom angled section cuts linking to dedicated SEO pages */}
      <nav className="dj-cuts" aria-label="Pagine del club">
        {quickCuts.map((cut) => (
          <a key={cut.href} href={cut.href} className="dj-cut">
            <span className="dj-cut__notch" aria-hidden="true" />
            <span className="dj-cut__text">
              <strong>{cut.label}</strong>
              {cut.hint && <span className="dj-cut__hint">{cut.hint}</span>}
            </span>
          </a>
        ))}
      </nav>

      {/* Intuitive Track Selector ABOVE Console (Drag down to Deck A/B OR Tap) */}
      <section className="dj-selector-wrap" aria-label="Selettore serate e brani">
        <div className="dj-selector__head">
          <div className="dj-selector__prompt">
            <span className="dj-selector__arrow" aria-hidden="true">↓</span>
            <span>
              <strong>Trascina sui piatti</strong> oppure tocca per caricare su:
            </span>
          </div>

          <div className="dj-selector__controls">
            <div className="dj-target-switch" role="group" aria-label="Deck di destinazione al tocco">
              <button
                type="button"
                className={`dj-target-btn ${targetDeck === 0 ? 'is-a' : ''}`}
                aria-pressed={targetDeck === 0}
                onClick={() => setTargetDeck(0)}
              >
                Deck A
              </button>
              <button
                type="button"
                className={`dj-target-btn ${targetDeck === 1 ? 'is-b' : ''}`}
                aria-pressed={targetDeck === 1}
                onClick={() => setTargetDeck(1)}
              >
                Deck B
              </button>
            </div>

            <div className="dj-crate__arrows">
              <button type="button" className="dj-crate__nav" onClick={() => scrollCrate(-1)} aria-label="Scorri serate indietro">
                ‹
              </button>
              <button type="button" className="dj-crate__nav" onClick={() => scrollCrate(1)} aria-label="Scorri serate avanti">
                ›
              </button>
            </div>
          </div>
        </div>

        <div ref={crateRef} className="dj-crate" role="region" aria-label="Brani delle serate fino a Capodanno">
          {lib.map((tk, idx) => {
            const onA = loaded[0] === idx;
            const onB = loaded[1] === idx;
            const isPlayingThis = (onA && playing[0]) || (onB && playing[1]);
            return (
              <button
                key={tk.id}
                type="button"
                draggable
                className={`dj-disc ${onA ? 'is-deck-a' : ''} ${onB ? 'is-deck-b' : ''} ${tk.featured ? 'is-nye' : ''}`}
                aria-pressed={onA || onB}
                onDragStart={(e) => {
                  e.dataTransfer?.setData('text/plain', String(idx));
                  setDraggingTrackIdx(idx);
                }}
                onDragEnd={() => {
                  setDraggingTrackIdx(null);
                  setHoverDropDeck(null);
                }}
                onPointerDown={(e) => {
                  if (e.pointerType !== 'touch') {
                    dragStartRef.current = { idx, startX: e.clientX, startY: e.clientY, active: false };
                  }
                }}
                onClick={() => loadDeck(targetDeck, idx, true)}
              >
                <span className="dj-disc__top">
                  <span className="dj-disc__day">{tk.dayName} · {tk.dateShort}</span>
                  <span className="dj-disc__badges">
                    {onA && <span className="dj-disc__badge dj-disc__badge--a">IN A</span>}
                    {onB && <span className="dj-disc__badge dj-disc__badge--b">IN B</span>}
                    {!onA && !onB && <span className="dj-disc__grip" aria-hidden="true">⋮⋮</span>}
                  </span>
                </span>
                <span className="dj-disc__title">{tk.title}</span>
                <span className="dj-disc__song">{tk.songTitle} · {tk.artist}</span>
                <span className="dj-disc__meta nums">
                  {isPlayingThis ? 'IN PLAY' : `${tk.bpm} BPM`} · {tk.key}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3D Console Stage (scroll-safe on touch, full drop zone on desktop) */}
      <div
        ref={stageRef}
        className={`dj-stage ${draggingTrackIdx != null ? 'is-dragging-over' : ''}`}
        style={{
          width: px * fit,
          height: px * fit * STAGE_RATIO,
          perspective: `${Math.round(2600 * s)}px`,
          perspectiveOrigin: '50% 25%',
          touchAction: 'pan-y',
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onDragOver={(e) => {
          e.preventDefault();
          const st = stageRef.current?.getBoundingClientRect();
          if (st) {
            setHoverDropDeck(e.clientX < st.left + st.width / 2 ? 0 : 1);
          }
        }}
        onDragLeave={() => setHoverDropDeck(null)}
        onDrop={(e) => {
          e.preventDefault();
          const st = stageRef.current?.getBoundingClientRect();
          const raw = e.dataTransfer?.getData('text/plain');
          const idx = raw ? parseInt(raw, 10) : draggingTrackIdx;
          if (st && idx != null && Number.isFinite(idx) && lib[idx]) {
            const dropDeck: 0 | 1 = e.clientX < st.left + st.width / 2 ? 0 : 1;
            loadDeck(dropDeck, idx, true);
          }
          setDraggingTrackIdx(null);
          setHoverDropDeck(null);
        }}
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
              <div style={{ ...ABS, left: 66, top: FH / 2 - 4, font: `700 7px/1 ${FONT}`, letterSpacing: '0.16em', color: inkSoft }}>CUFFIE</div>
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

      {/* Smartphone Thumb-Friendly Touch Dock (<768px only) */}
      <div className="dj-touch-dock" aria-label="Comandi rapidi touch">
        <button
          type="button"
          className={`dj-touch-btn ${playing[0] ? 'is-active' : ''}`}
          onClick={() => togglePlay(0)}
          aria-pressed={playing[0]}
        >
          {playing[0] ? (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2" y="1.5" width="3" height="9" fill="currentColor" />
              <rect x="7" y="1.5" width="3" height="9" fill="currentColor" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 1.5 L10.5 6 L2.5 10.5 Z" fill="currentColor" />
            </svg>
          )}
          <span>{playing[0] ? 'Pausa Deck A' : 'Play Deck A'}</span>
        </button>
        <button
          type="button"
          className={`dj-touch-btn ${playing[1] ? 'is-b-active' : ''}`}
          onClick={() => togglePlay(1)}
          aria-pressed={playing[1]}
        >
          {playing[1] ? (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2" y="1.5" width="3" height="9" fill="currentColor" />
              <rect x="7" y="1.5" width="3" height="9" fill="currentColor" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 1.5 L10.5 6 L2.5 10.5 Z" fill="currentColor" />
            </svg>
          )}
          <span>{playing[1] ? 'Pausa Deck B' : 'Play Deck B'}</span>
        </button>

        <label className="dj-touch-slider">
          <span className="dj-touch-slider__meta">
            <span>Mix A ↔ B</span>
            <span className="nums">{xfade < -0.2 ? 'Deck A' : xfade > 0.2 ? 'Deck B' : 'Centro'}</span>
          </span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.05}
            value={xfade}
            aria-label="Crossfader A e B"
            onChange={(e) => setXfade(parseFloat(e.target.value))}
          />
        </label>

        <label className="dj-touch-slider">
          <span className="dj-touch-slider__meta">
            <span>Filtro Club A</span>
            <span className="nums">{eq[0].color < 0.45 ? 'Bassi' : eq[0].color > 0.55 ? 'Alti' : 'Neutro'}</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={eq[0].color}
            aria-label="Filtro club Deck A"
            onChange={(e) => setEqFor(0, 'color')(parseFloat(e.target.value))}
          />
        </label>
      </div>

      {/* Quiet Live Control Inspector Strip ("Cosa fa") + Non-Intrusive Legend Toggle */}
      <div className="dj-inspector">
        <p className="dj-inspector__text" aria-live="polite">
          {activeHint ? (
            <>
              <strong>{activeHint.title}:</strong> {activeHint.desc}
            </>
          ) : (
            <>
              <strong>Console interattiva:</strong> tocca un controllo per leggere cosa fa, o premi <strong>PLAY</strong> sui piatti.
            </>
          )}
        </p>
        <div className="dj-inspector__actions">
          <button type="button" className="dj-inspector__btn" onClick={resetMix}>
            Azzera Mix
          </button>
          <button
            type="button"
            className={`dj-inspector__btn ${showGuide ? 'is-on' : ''}`}
            aria-expanded={showGuide}
            onClick={() => setShowGuide((g) => !g)}
          >
            {showGuide ? 'Chiudi guida' : 'Legenda tasti'}
          </button>
        </div>
      </div>

      {showGuide && (
        <div className="dj-legend-grid" role="region" aria-label="Legenda comandi console">
          {QUICK_LEGEND.map((item) => (
            <div key={item.name} className="dj-legend-item">
              <strong>{item.name}</strong>
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Floating Ghost Pill when dragging a track down onto the console */}
      {draggingTrack && dragGhostPos && (
        <div
          className="dj-drag-ghost"
          aria-hidden="true"
          style={{
            transform: `translate3d(${dragGhostPos.x - 95}px, ${dragGhostPos.y - 26}px, 0)`,
          }}
        >
          <span className="dj-drag-ghost__date">{draggingTrack.dateShort}</span>
          <span className="dj-drag-ghost__name">{draggingTrack.songTitle}</span>
        </div>
      )}
    </div>
  );
}

export default DjConsoleHero;
