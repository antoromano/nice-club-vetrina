import * as React from 'react';
import type { SerataTrack } from '../data/site';
import { NiceFlowerSvg, NiceWordmarkSvg } from './NiceBrandMark';
import {
  djEngine,
  BARS,
  LEN_BEATS,
  PITCH_RANGE,
  PLATTER_DPS,
  HOT_CUES,
  clamp,
  nowS,
  trimOf,
  xfOf,
  type Eq,
  type EngineSnapshot,
} from '../scripts/djAudioEngine';

export interface DjConsoleHeroProps {
  tracks: SerataTrack[];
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

function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; // taste-skill-ignore
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

type WheelMap = React.MutableRefObject<Record<string, (dir: number) => void>>;

function Label({
  x,
  y,
  text,
  color,
  size = 9,
  w = 88,
  align = 'center',
  weight = 800,
  spacing = '0.09em',
}: {
  x: number;
  y: number;
  text: string;
  color: string;
  size?: number;
  w?: number;
  align?: 'center' | 'left' | 'right';
  weight?: number;
  spacing?: string;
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

function KnobBody({
  x,
  y,
  r,
  side,
  ink,
  bipolar,
  ticks = true,
}: {
  x: number;
  y: number;
  r: number;
  side: string;
  ink: string;
  bipolar?: boolean;
  ticks?: boolean;
}) {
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
          background:
            'radial-gradient(circle, rgba(0,0,0,.7) 60%, rgba(0,0,0,.25) 72%, rgba(255,255,255,.06) 76%, rgba(0,0,0,0) 80%)', // taste-skill-ignore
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
            return (
              <line
                key={i}
                x1={Math.cos(rad) * r1}
                y1={Math.sin(rad) * r1}
                x2={Math.cos(rad) * r2}
                y2={Math.sin(rad) * r2}
                stroke={ink}
                strokeWidth={1.0}
                opacity={0.65}
              />
            );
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

function Knob({
  id,
  x,
  y,
  r,
  value,
  def,
  onChange,
  label,
  aria,
  ink,
  cap,
  side,
  mark,
  bipolar,
  wheel,
  labelAt = 'below',
}: {
  id: string;
  x: number;
  y: number;
  r: number;
  value: number;
  def: number;
  onChange: (v: number) => void;
  label: string;
  aria: string;
  ink: string;
  cap: string;
  side: string;
  mark: string;
  bipolar?: boolean;
  wheel: WheelMap;
  labelAt?: 'below' | 'left' | 'right';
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
          const s =
            e.key === 'ArrowUp' || e.key === 'ArrowRight'
              ? 1
              : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
                ? -1
                : 0;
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
        <Label x={x} y={y + r + 14} text={label} color={ink} size={10} w={68} spacing="0.06em" />
      ) : (
        <Label
          x={labelAt === 'left' ? x - r - 11 : x + r + 11}
          y={y}
          text={label}
          color={ink}
          size={10}
          w={64}
          align={labelAt === 'left' ? 'right' : 'left'}
          spacing="0.06em"
        />
      )}
    </>
  );
}

function Fader({
  id,
  x,
  y,
  length,
  horizontal,
  value,
  onChange,
  aria,
  step,
  def,
  cap,
  capSide,
  line,
  ink,
  slot,
  wheel,
  capW,
  capD,
  ticks = 9,
}: {
  id: string;
  x: number;
  y: number;
  length: number;
  horizontal?: boolean;
  value: number;
  onChange: (v: number) => void;
  aria: string;
  step: number;
  def: number;
  cap: string;
  capSide: string;
  line: string;
  ink: string;
  slot: string;
  wheel: WheelMap;
  capW: number;
  capD: number;
  ticks?: number;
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
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          const p = fromPointer(e);
          drag.current = Math.abs(p - value) < 0.14 ? value - p : 0;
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
          const s =
            e.key === 'ArrowUp' || e.key === 'ArrowRight'
              ? 1
              : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
                ? -1
                : 0;
          if (s) {
            e.preventDefault();
            onChange(clamp(value + s * step, 0, 1));
          } else if (e.key === 'Home') onChange(def);
        }}
        style={{
          ...at(x, y, horizontal ? length + capW + 10 : capW + 12, horizontal ? capD + 12 : length + capW + 10, 0.4),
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

function Pad({
  x,
  y,
  w,
  h,
  round,
  top,
  side,
  glow,
  lit,
  blink,
  onPress,
  aria,
  pressedState,
  children,
  blinkName,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  round?: boolean;
  top: string;
  side: string;
  glow?: RGB;
  lit?: number;
  blink?: boolean;
  onPress: () => void;
  aria: string;
  pressedState?: boolean;
  children?: React.ReactNode;
  blinkName: string;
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
            background:
              k === 2
                ? side
                : `linear-gradient(rgba(0,0,0,${k === 0 ? 0.3 : 0.15}), rgba(0,0,0,${k === 0 ? 0.3 : 0.15})), ${side}`, // taste-skill-ignore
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
          touchAction: 'manipulation',
          background: `radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.12), rgba(255,255,255,0) 70%), ${MATTE}, ${top}`, // taste-skill-ignore
          boxShadow:
            glow && l > 0 // taste-skill-ignore
              ? `inset 0 0 0 1.5px ${alpha(glow, 0.55 + 0.45 * l)}, inset 0 0 ${8 * l}px ${alpha(glow, 0.6 * l)}, 0 0 ${14 * l}px ${alpha(glow, 0.55 * l)}, inset 0 1px 0 rgba(255,255,255,.18)`
              : 'inset 0 0 0 1px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.12), inset 0 -1.5px 2px rgba(0,0,0,.3)',
          animation: blink ? `${blinkName} 0.9s steps(1, end) infinite` : undefined,
          transition: 'transform 80ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 120ms ease',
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
  bodyColor = '#09090B',
  panelColor = '#141418',
  accentColor = '#D91928',
  deckAColor = '#F43F5E',
  deckBColor = '#FBBF24',
  displayColor = '#FFFFFF',
  knobColor = '#2E2F37',
  platterColor = '#D1D5DB',
  brandName = 'NICE',
  modelName = 'UNUSUAL CLUB',
  size = 940,
  tilt = true,
}: DjConsoleHeroProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const blinkName = `djblink${uid}`;

  const body = parseColor(bodyColor, [9, 9, 11]);
  const panel = parseColor(panelColor, [20, 20, 24]);
  const accent = parseColor(accentColor, [217, 25, 40]);
  const deckC: [RGB, RGB] = [parseColor(deckAColor, [244, 63, 94]), parseColor(deckBColor, [251, 191, 36])];
  const lcd = parseColor(displayColor, [255, 255, 255]);
  const knob = parseColor(knobColor, [46, 47, 55]);
  const metal = parseColor(platterColor, [209, 213, 219]);
  const lightPanel = luma(panel) > 140;

  const ink = lightPanel ? alpha([12, 12, 16], 0.96) : alpha(WHITE, 0.96);
  const inkSoft = lightPanel ? alpha([12, 12, 16], 0.84) : alpha(WHITE, 0.86);
  const lightKnob = luma(knob) > 150;
  const knobMark = lightKnob ? '#1b1b1e' : '#FFFFFF';
  const px = clamp(size, 300, 1700);

  const [snap, setSnap] = React.useState<EngineSnapshot>(() => djEngine.getDefaultSnapshot());
  const lib = snap.tracks.length ? snap.tracks : tracks;
  const { loaded, targetDeck, playing, muted, pitch, synced, faders, xfade, eq, master, padMode, lastCue } = snap;

  // Drag-and-drop down into the console state + direct 1:1 GPU ghost ref
  const [draggingTrackIdx, setDraggingTrackIdx] = React.useState<number | null>(null);
  const [hoverDropDeck, setHoverDropDeck] = React.useState<0 | 1 | null>(null);
  const [dropPulseDeck, setDropPulseDeck] = React.useState<0 | 1 | null>(null);

  const [fit, setFit] = React.useState(1);
  const [reduced, setReduced] = React.useState(false);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const stageRowRef = React.useRef<HTMLDivElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const sceneRef = React.useRef<HTMLDivElement>(null);
  const crateRef = React.useRef<HTMLDivElement>(null);
  const ghostRef = React.useRef<HTMLDivElement>(null);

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
  const lastRafTs = React.useRef<number>(nowS());
  const dropTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = React.useRef(true);
  const wheelMap = React.useRef<Record<string, (dir: number) => void>>({});
  const sectionRef = React.useRef([-1, -1]);

  // Angular flick inertia (degrees per second on release when stopped)
  const jogInertia = React.useRef<[number, number]>([0, 0]);
  const jogVelSample = React.useRef<{ ang: number; t: number; v: number }>({ ang: 0, t: 0, v: 0 });

  useIsoLayoutEffect(() => {
    setSnap(djEngine.getSnapshot());
    return djEngine.subscribe((next) => setSnap(next));
  }, []);

  const paint = React.useCallback((t: number) => {
    const a = djEngine.audio;
    for (let idx = 0; idx < 2; idx++) {
      const i = idx as 0 | 1;
      const pos = djEngine.posOf(i, t);
      const b = djEngine.tracks[djEngine.loaded[i]].bpm;
      const dur = djEngine.trackDuration(i);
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
      if (oh) oh.setAttribute('x', (OVW * frac).toFixed(2));
      const pr = progRef.current[i];
      if (pr) pr.setAttribute('strokeDashoffset', (175.9 * (1 - frac)).toFixed(1));
      const rSec = Math.max(0, dur - trackSec);
      const rm = remainRef.current[i];
      const rtxt = `-${fmtTime(rSec)}`;
      if (rm && rm.textContent !== rtxt) rm.textContent = rtxt;
      const el = elapsedRef.current[i];
      const etxt = fmtTime(trackSec);
      if (el && el.textContent !== etxt) el.textContent = etxt;
      const bar = Math.floor(pos / 4);
      const btxt = `${String(Math.min(BARS, bar + 1)).padStart(2, '0')}.${Math.floor(pos % 4) + 1}`; // taste-skill-ignore
      const bt = barRef.current[i];
      if (bt && bt.textContent !== btxt) bt.textContent = btxt;

      const d = djEngine.decks[i];
      const beatIdx = Math.floor((trackSec * b) / 60) % 4;
      phaseRef.current[i].forEach((box, k) => {
        if (box) box.style.opacity = k === beatIdx ? '1' : '0.24';
      });

      let lvl = 0;
      if (d.playing && !d.holding) {
        let rms = peakAt(djEngine.tracks[djEngine.loaded[i]], frac);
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
        const e = djEngine.eq[i];
        lvl = rms * trimOf(e.gain) * Math.pow(djEngine.faders[i], 1.3) * xfOf(i, djEngine.xfade) * 1.4;
      }
      djEngine.vuLevel[i] += (lvl - djEngine.vuLevel[i]) * (lvl > djEngine.vuLevel[i] ? 0.55 : 0.14);
      const lit = Math.round(clamp(djEngine.vuLevel[i], 0, 1) * 10);
      vuRef.current[i].forEach((led, k) => {
        if (led) led.style.opacity = k < lit ? '1' : '0.16';
      });
      const ring = ringRef.current[i];
      if (ring) ring.style.opacity = d.playing ? (0.55 + 0.45 * Math.exp(-(pos % 1) * 3.5)).toFixed(3) : '0.32';

      const sec = sectionOf(bar);
      if (sec !== sectionRef.current[i]) {
        sectionRef.current[i] = sec;
      }
    }
  }, []);

  const tick = React.useCallback(() => {
    const t = nowS();
    const dt = Math.min(0.05, Math.max(0.001, t - lastRafTs.current));
    lastRafTs.current = t;
    let busy = false;
    for (let idx = 0; idx < 2; idx++) {
      const i = idx as 0 | 1;
      const d = djEngine.decks[i];
      const lp = djEngine.loops[i];
      if (!d.playing && !d.holding && Math.abs(jogInertia.current[i]) > 6) {
        const deltaDeg = jogInertia.current[i] * dt;
        const deltaBeats = ((deltaDeg / PLATTER_DPS) * djEngine.tracks[djEngine.loaded[i]].bpm) / 60;
        djEngine.seekBeat(i, clamp(djEngine.posOf(i, t) + deltaBeats, 0, LEN_BEATS));
        jogInertia.current[i] *= Math.exp(-dt / 0.16);
        busy = true;
      } else if (!d.playing && !d.holding) {
        jogInertia.current[i] = 0;
      }
      if (d.playing && !d.holding && lp.on) {
        const p = djEngine.posOf(i, t);
        const end = lp.start + lp.len;
        if (p >= end) djEngine.seekBeat(i, lp.start + ((p - lp.start) % lp.len));
      }
      if (d.playing || d.holding) busy = true;
    }
    if (visibleRef.current) paint(t);
    const meters = djEngine.vuLevel[0] > 0.01 || djEngine.vuLevel[1] > 0.01;
    if (busy || meters) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = null;
    }
  }, [paint]);

  const ensureLoop = React.useCallback(() => {
    if (rafRef.current == null && typeof window !== 'undefined') {
      lastRafTs.current = nowS();
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  useIsoLayoutEffect(() => {
    paint(nowS());
    if (playing[0] || playing[1]) ensureLoop();
  });

  const triggerDropAnim = (i: 0 | 1) => {
    setDropPulseDeck(i);
    if (dropTimer.current) clearTimeout(dropTimer.current);
    dropTimer.current = setTimeout(() => setDropPulseDeck(null), 480);
  };

  const loadDeck = (i: 0 | 1, trackIdx: number, autoStart = true) => {
    djEngine.loadDeck(i, trackIdx, autoStart);
    triggerDropAnim(i);
    ensureLoop();
  };

  // Unified Mouse + Touch 1:1 Pointer Drag from Top Scroller onto Deck Platters
  const dragStartRef = React.useRef<{
    idx: number;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const hoverDeckRef = React.useRef<0 | 1 | null>(null);

  React.useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds || e.pointerId !== ds.pointerId) return;
      const dy = e.clientY - ds.startY;
      const dx = Math.abs(e.clientX - ds.startX);

      // Hysteresis: let horizontal carousel swipe win; downward drag pulls card onto platters
      if (!ds.active && dy > 14 && dy > dx * 1.15) {
        ds.active = true;
        setDraggingTrackIdx(ds.idx);
      }
      if (!ds.active) return;

      // Drive 1:1 ghost via direct GPU transform (no React re-render per frame)
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${e.clientX - 68}px, ${e.clientY - 26}px, 0)`;
      }

      const st = stageRef.current?.getBoundingClientRect();
      let nextHover: 0 | 1 | null = null;
      if (st && e.clientX >= st.left - 28 && e.clientX <= st.right + 28 && e.clientY >= st.top - 28 && e.clientY <= st.bottom + 28) {
        nextHover = e.clientX < st.left + st.width / 2 ? 0 : 1;
      }
      if (hoverDeckRef.current !== nextHover) {
        hoverDeckRef.current = nextHover;
        setHoverDropDeck(nextHover);
      }
    };

    const onWinUp = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds || e.pointerId !== ds.pointerId) return;
      dragStartRef.current = null;

      if (ds.active) {
        const st = stageRef.current?.getBoundingClientRect();
        if (st && e.clientX >= st.left - 28 && e.clientX <= st.right + 28 && e.clientY >= st.top - 28 && e.clientY <= st.bottom + 28) {
          const dropDeck: 0 | 1 = e.clientX < st.left + st.width / 2 ? 0 : 1;
          loadDeck(dropDeck, ds.idx, true);
        }
        hoverDeckRef.current = null;
        setDraggingTrackIdx(null);
        setHoverDropDeck(null);
      }
    };

    window.addEventListener('pointermove', onWinMove, { passive: true });
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  });

  const angleAt = (i: 0 | 1, e: React.PointerEvent) => {
    const r = jogRef.current[i]?.getBoundingClientRect();
    if (!r) return 0;
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    return (Math.atan2(ny, nx) * 180) / Math.PI;
  };

  const onJogDown = (i: 0 | 1) => (e: React.PointerEvent<HTMLDivElement>) => {
    djEngine.ensureAudio();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const d = djEngine.decks[i];
    jogInertia.current[i] = 0;
    d.beat0 = djEngine.posOf(i);
    d.holding = true;
    const a0 = angleAt(i, e);
    d.grab = a0;
    jogVelSample.current = { ang: a0, t: nowS(), v: 0 };
    if (djEngine.audio?.els[i] && d.playing) {
      djEngine.audio.els[i].pause();
    }
    ensureLoop();
  };

  const onJogMove = (i: 0 | 1) => (e: React.PointerEvent<HTMLDivElement>) => {
    const d = djEngine.decks[i];
    if (d.grab == null) return;
    const a = angleAt(i, e);
    let delta = a - d.grab;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.grab = a;

    const now = nowS();
    const dt = Math.max(0.004, now - jogVelSample.current.t);
    const instV = delta / dt;
    jogVelSample.current = { ang: a, t: now, v: jogVelSample.current.v * 0.45 + instV * 0.55 };

    const nextBeat = clamp(d.beat0 + ((delta / PLATTER_DPS) * djEngine.tracks[djEngine.loaded[i]].bpm) / 60, 0, LEN_BEATS);
    djEngine.seekBeat(i, nextBeat);
    if (!d.playing) paint(now);
  };

  const onJogUp = (i: 0 | 1) => () => {
    const d = djEngine.decks[i];
    if (d.grab == null) return;
    d.grab = null;
    d.holding = false;
    djEngine.seekBeat(i, d.beat0);
    if (d.playing && djEngine.audio?.els[i]) {
      void djEngine.audio.els[i].play().catch(() => {});
    } else if (!reduced && Math.abs(jogVelSample.current.v) > 45) {
      jogInertia.current[i] = clamp(jogVelSample.current.v, -900, 900);
    }
    ensureLoop();
  };

  const onJogKey = (i: 0 | 1) => (e: React.KeyboardEvent) => {
    const s =
      e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!s) return;
    e.preventDefault();
    djEngine.seekBeat(i, djEngine.posOf(i) + s * 1.5);
    paint(nowS());
  };

  // NOTE: Do NOT tear down djAudioEngine on unmount / page navigation so music continues cleanly across pages!
  React.useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    setReduced(!!mq?.matches);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (dropTimer.current) clearTimeout(dropTimer.current);
    };
  }, []);

  useIsoLayoutEffect(() => {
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

    const recalcFit = () => {
      const rowEl = stageRowRef.current;
      const wAvail = rowEl ? rowEl.clientWidth : el.clientWidth;
      const vh = window.innerHeight || 800;
      const isPhone = window.innerWidth <= 767;
      const rowTop = rowEl ? rowEl.getBoundingClientRect().top : 200;
      const bottomEdgeReserve = isPhone ? 76 : 24;
      const hFromViewport = Math.max(96, vh - rowTop - bottomEdgeReserve - (isPhone ? 58 : 0));
      const hFromRow = rowEl && rowEl.clientHeight > 60 ? rowEl.clientHeight - (isPhone ? 60 : 8) : hFromViewport;
      const hAvail = Math.max(96, Math.min(hFromViewport, hFromRow));
      const sideBtnReserve = isPhone ? 10 : 188;
      const fitW = wAvail > 0 ? (wAvail - sideBtnReserve) / px : 1;
      const fitH = hAvail / (px * STAGE_RATIO);
      setFit(clamp(Math.min(1, fitW, fitH), 0.24, 1));
    };

    recalcFit();
    void document.fonts?.ready?.then(recalcFit);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(recalcFit);
      ro.observe(el);
      if (stageRowRef.current) ro.observe(stageRowRef.current);
    }
    window.addEventListener('resize', recalcFit);
    return () => {
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', recalcFit);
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
    `translate3d(0, ${(OFFSET_Y * s).toFixed(1)}px, 0) scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, ${s.toFixed(4)}) rotateX(${(TILT_X - ty * 3.5).toFixed(2)}deg) rotateZ(${(tx * 2.2).toFixed(2)}deg)`;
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
  const mixerTop = mix(panel, BLACK, 0.24);
  const front = mix(body, BLACK, 0.05);
  const side = mix(body, BLACK, 0.35);
  const slot = '#070708';
  const knobSide = mix(knob, BLACK, 0.45);
  const knobCap = mix(knob, WHITE, lightKnob ? 0 : 0.06);
  const capSide = mix(knob, BLACK, 0.35);
  const rubber = mix(panel, BLACK, 0.44);
  const rubberSide = mix(panel, BLACK, 0.65);
  const kp = { ink, cap: knobCap, side: knobSide, mark: knobMark, wheel: wheelMap } as const;

  const setEqFor = (i: 0 | 1, k: keyof Eq) => (v: number) => djEngine.setEqValue(i, k, v);

  const zooms = React.useMemo(() => lib.map((tk) => zoomPath(tk, 20)), [lib]);
  const overviews = React.useMemo(() => lib.map((tk) => overviewPath(tk, 11)), [lib]);

  const smallText = (txt: string, color: string, sz = 9.5) => (
    <span style={{ font: `800 ${sz}px/1 ${FONT}`, letterSpacing: '0.06em', color, whiteSpace: 'nowrap' }}>{txt}</span>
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
            boxShadow: `inset 0 1px 0 ${alpha(accent, 0.45)}, inset 0 0 0 1px rgba(0,0,0,.6)`, // taste-skill-ignore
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
              background: 'linear-gradient(180deg, #0b0d12, #06070a)', // taste-skill-ignore
              color: lcdA(0.95),
              fontFamily: FONT,
            }}
          >
            {/* Branded LCD Header Strip */}
            <div
              style={{
                ...ABS,
                left: 6,
                right: 6,
                top: 3,
                height: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                font: `800 7px/12px ${FONT}`,
                letterSpacing: '0.1em',
              }}
            >
              <NiceFlowerSvg size={9} color={alpha(accent, 1)} />
              <span>{brandName} · {modelName}</span>
              <span style={{ marginLeft: 'auto', color: (playing[0] || playing[1]) && !muted ? alpha(accent, 1) : lcdA(0.65) }}>
                {(playing[0] || playing[1]) && !muted ? '● ON AIR' : 'PRONTO · PREMI PLAY'}
              </span>
            </div>

            {/* Dual Real Audio Waveforms */}
            {[0, 1].map((idx) => {
              const i = idx as 0 | 1;
              const lp = djEngine.loops[i];
              const dc = deckC[i];
              return (
                <svg
                  key={i}
                  width={ZW}
                  height={26}
                  viewBox={`0 0 ${ZW} 26`}
                  style={{ ...ABS, left: 0, top: 18 + i * 28 }}
                  aria-hidden="true"
                >
                  <rect x={0} y={0} width={ZW} height={26} fill="rgba(255,255,255,.03)" />
                  <g ref={(el) => { zoomRef.current[i] = el; }}>
                    {lp.on && (
                      <rect
                        x={lp.start * PPB}
                        y={0}
                        width={lp.len * PPB}
                        height={26}
                        fill={alpha(accent, 0.25)}
                        stroke={alpha(accent, 0.95)}
                        strokeWidth={0.9}
                      />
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
              {[0, 1].map((idx) =>
                Array.from({ length: 4 }, (_, k) => (
                  <div
                    key={`${idx}${k}`}
                    ref={(el) => {
                      phaseRef.current[idx][k] = el;
                    }}
                    style={{
                      ...ABS,
                      left: (idx === 0 ? 10 : ZW / 2 + 22) + k * 29,
                      top: 0,
                      width: 26,
                      height: 6,
                      borderRadius: 1,
                      background: alpha(deckC[idx], 1),
                      opacity: 0.24,
                    }}
                  />
                ))
              )}
              <div
                style={{
                  ...ABS,
                  left: ZW / 2 - 20,
                  top: 0,
                  width: 40,
                  textAlign: 'center',
                  font: `800 5.5px/6px ${FONT}`,
                  letterSpacing: '0.12em',
                  color: lcdA(0.55),
                }}
              >
                BATTUTA
              </div>
            </div>

            {/* Deck A / B Summary Cards */}
            {[0, 1].map((idx) => {
              const i = idx as 0 | 1;
              const tk = lib[loaded[i]];
              const dc = deckC[i];
              const eff = tk.bpm * (1 + pitch[i]);
              const lp = djEngine.loops[i];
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
                    boxShadow:
                      playing[i] || isDropTarget
                        ? `inset 0 0 0 1.5px ${alpha(dc, 0.85)}`
                        : 'inset 0 0 0 1px rgba(255,255,255,.08)', // taste-skill-ignore
                    transition: 'background-color 140ms ease, box-shadow 140ms ease',
                  }}
                >
                  <div style={{ ...ABS, left: 6, right: 6, top: 5, height: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span
                      style={{
                        font: `800 7.5px/11px ${FONT}`,
                        color: '#07090B',
                        background: alpha(dc, 1),
                        borderRadius: 1.5,
                        padding: '0 4px',
                      }}
                    >
                      DECK {i === 0 ? 'A' : 'B'}
                    </span>
                    <span
                      style={{
                        font: `800 8.5px/11px ${FONT}`,
                        flex: 1,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: lcdA(0.98),
                      }}
                    >
                      {tk.dateShort}
                    </span>
                    <span style={{ font: `800 6.5px/11px ${FONT}`, color: '#07090B', background: lcdA(0.82), borderRadius: 1.5, padding: '0 3px' }}>
                      {tk.key}
                    </span>
                  </div>

                  <div
                    style={{
                      ...ABS,
                      left: 6,
                      right: 6,
                      top: 18,
                      height: 12,
                      font: `700 8px/12px ${FONT}`,
                      color: lcdA(0.92),
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tk.songTitle} · {tk.artist}
                  </div>

                  <div style={{ ...ABS, left: 6, right: 6, top: 32, height: 14, display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ font: `700 13px/14px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }}>
                      {eff.toFixed(1)}
                    </span>
                    <span style={{ font: `800 5.5px/14px ${FONT}`, color: lcdA(0.65), letterSpacing: '0.08em' }}>BPM</span>
                    {lp.on && (
                      <span
                        style={{
                          font: `800 6px/9px ${FONT}`,
                          color: '#07090B',
                          background: alpha(accent, 1),
                          borderRadius: 1.5,
                          padding: '0 3px',
                          alignSelf: 'center',
                        }}
                      >
                        LOOP {lp.len}
                      </span>
                    )}
                    <span
                      style={{ marginLeft: 'auto', font: `700 9.5px/14px ${NUMFONT}`, fontVariantNumeric: 'tabular-nums', color: lcdA(1) }}
                      ref={(el) => {
                        remainRef.current[i] = el;
                      }}
                    >
                      -00:00
                    </span>
                  </div>

                  <svg width={OVW} height={11} viewBox={`0 0 ${OVW} 11`} style={{ ...ABS, left: 6, top: 49 }} aria-hidden="true">
                    <path d={overviews[loaded[i]]} stroke={alpha(dc, 0.85)} strokeWidth={0.85} />
                    <rect ref={(el) => { ovRef.current[i] = el; }} x={0} y={0} width={0} height={11} fill="rgba(7,9,12,.58)" />
                    <rect ref={(el) => { ovHeadRef.current[i] = el; }} x={0} y={0} width={1.2} height={11} fill="#fff" />
                  </svg>
                  <div
                    style={{
                      ...ABS,
                      left: OVW + 10,
                      right: 6,
                      top: 47,
                      height: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                      font: `700 6.5px/6.5px ${NUMFONT}`,
                      fontVariantNumeric: 'tabular-nums',
                      gap: 1,
                    }}
                  >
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
                background: draggingTrackIdx != null ? alpha(accent, 0.34) : 'rgba(255,255,255,.04)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                font: `700 7px/14px ${FONT}`,
                letterSpacing: '0.06em',
                color: draggingTrackIdx != null ? lcdA(1) : lcdA(0.78),
              }}
            >
              {draggingTrackIdx != null
                ? '↓ RILASCIA SU DECK A (SINISTRA) O DECK B (DESTRA)'
                : '↓ TRASCINA UNA SERATA SUI PIATTI NICE CLUB'}
            </div>

            <div
              aria-hidden="true"
              style={{
                ...ABS,
                inset: 0,
                pointerEvents: 'none',
                backgroundImage:
                  'linear-gradient(115deg, rgba(255,255,255,0) 35%, rgba(255,255,255,.07) 47%, rgba(255,255,255,.02) 55%, rgba(255,255,255,0) 62%)', // taste-skill-ignore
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
    const d = djEngine.decks[i];
    const lp = djEngine.loops[i];
    const pos = djEngine.posOf(i);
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
    const small = { top: rubber, side: rubberSide, blinkName } as const;

    return (
      <React.Fragment key={i}>
        <Label x={rowX0 + 18} y={39} text={`DECK ${letter}`} color={alpha(dc, 0.98)} size={11} align="left" w={72} />
        <Label x={rowX0 + 165} y={22} text="SALTA" color={ink} size={9.5} w={96} />
        <Pad x={rowX0 + 142} y={42} w={44} h={24} {...small} onPress={() => djEngine.beatJump(i, -4)} aria={`Salta indietro ${letter}`}>
          {smallText('−4', ink, 11)}
        </Pad>
        <Pad x={rowX0 + 188} y={42} w={44} h={24} {...small} onPress={() => djEngine.beatJump(i, 4)} aria={`Salta avanti ${letter}`}>
          {smallText('+4', ink, 11)}
        </Pad>

        <Label x={rowX0 + 100} y={74} text="LOOP" color={ink} size={9.5} w={96} />
        <Pad
          x={rowX0 + 36}
          y={95}
          w={76}
          h={25}
          {...small}
          glow={accent}
          lit={lp.on ? 1 : 0}
          blink={false}
          onPress={() => djEngine.loopToggle(i)}
          aria={`Loop ${letter}`}
          pressedState={lp.on}
        >
          {smallText(lp.on ? 'ESCI' : `LOOP ${lp.len}`, lp.on ? alpha(accent, 1) : ink, 9.5)}
        </Pad>
        <Pad x={rowX0 + 108} y={95} w={52} h={25} {...small} onPress={() => djEngine.loopSize(i, 0.5)} aria={`Dimezza loop ${letter}`}>
          {smallText('½×', ink, 11)}
        </Pad>
        <Pad x={rowX0 + 168} y={95} w={52} h={25} {...small} onPress={() => djEngine.loopSize(i, 2)} aria={`Raddoppia loop ${letter}`}>
          {smallText('2×', ink, 11)}
        </Pad>

        {/* Platter Drop Target Outline during Drag */}
        {draggingTrackIdx != null && (
          <div
            style={{
              ...at(jx, jy, JOG_R * 2 + 34, JOG_R * 2 + 34, 16),
              borderRadius: '50%',
              border: `2.5px dashed ${isDropTarget ? alpha(dc, 1) : alpha(dc, 0.52)}`,
              background: isDropTarget ? alpha(dc, 0.16) : 'transparent',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background-color 140ms ease, border-color 140ms ease',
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
          ref={(el) => {
            ringRef.current[i] = el;
          }}
          style={{
            ...at(jx, jy, JOG_R * 2 + 14, JOG_R * 2 + 14, 0.3),
            borderRadius: '50%',
            background: `radial-gradient(circle, rgba(0,0,0,0) ${JOG_R + 3}px, ${alpha(dc, isDropTarget || isDropping ? 1 : 0.95)} ${JOG_R + 4}px ${JOG_R + (isDropping ? 8 : 5.5)}px, rgba(0,0,0,0) ${JOG_R + 9}px)`, // taste-skill-ignore
            filter: `drop-shadow(0 0 ${isDropping ? 12 : 4}px ${alpha(dc, 0.9)})`, // taste-skill-ignore
            opacity: isDropTarget || isDropping ? 1 : 0.32,
            pointerEvents: 'none',
          }}
        />
        {Array.from({ length: 8 }, (_, k) => (
          <div
            key={k}
            style={{
              ...at(jx, jy, JOG_R * 2, JOG_R * 2, 1 + k * 1.6),
              borderRadius: '50%',
              background: k === 7 ? mix(metal, BLACK, 0.22) : mix(metal, BLACK, 0.66 - k * 0.05),
              pointerEvents: 'none',
            }}
          />
        ))}
        <div
          ref={(el) => {
            jogRef.current[i] = el;
          }}
          role="slider"
          tabIndex={0}
          aria-label={`Jog wheel ${letter}: scratch e ricerca`}
          aria-valuemin={0}
          aria-valuemax={LEN_BEATS}
          aria-valuenow={Math.round(pos)}
          aria-valuetext={`Battuta ${Math.floor(pos / 4) + 1}`}
          onPointerDown={onJogDown(i)}
          onPointerMove={onJogMove(i)}
          onPointerUp={onJogUp(i)}
          onPointerCancel={onJogUp(i)}
          onKeyDown={onJogKey(i)}
          className={isDropping ? 'dj-platter-snap' : undefined}
          style={{
            ...at(jx, jy, JOG_R * 2, JOG_R * 2, 14),
            borderRadius: '50%',
            cursor: 'grab',
            outline: 'none',
            touchAction: 'none',
            overflow: 'hidden',
          }}
        >
          <div
            ref={(el) => {
              platterRef.current[i] = el;
            }}
            style={{
              ...ABS,
              inset: 0,
              borderRadius: '50%',
              background: `conic-gradient(from 10deg, ${mix(metal, WHITE, 0.2)}, ${mix(metal, BLACK, 0.3)} 12%, ${mix(metal, WHITE, 0.3)} 25%, ${mix(metal, BLACK, 0.25)} 38%, ${mix(metal, WHITE, 0.2)} 50%, ${mix(metal, BLACK, 0.32)} 63%, ${mix(metal, WHITE, 0.28)} 75%, ${mix(metal, BLACK, 0.25)} 88%, ${mix(metal, WHITE, 0.2)})`, // taste-skill-ignore
            }}
          >
            <div
              style={{
                ...ABS,
                inset: 13,
                borderRadius: '50%',
                background: 'repeating-radial-gradient(circle, #121216 0 1.1px, #1b1b20 1.1px 2.3px)', // taste-skill-ignore
                boxShadow: '0 0 0 1.5px rgba(0,0,0,.6)', // taste-skill-ignore
              }}
            />
            <svg width={JOG_R * 2} height={JOG_R * 2} viewBox={`${-JOG_R} ${-JOG_R} ${JOG_R * 2} ${JOG_R * 2}`} style={{ ...ABS, inset: 0 }} aria-hidden="true">
              {Array.from({ length: 48 }, (_, k) => {
                const a = (k / 48) * Math.PI * 2;
                return <circle key={k} cx={Math.cos(a) * (JOG_R - 21)} cy={Math.sin(a) * (JOG_R - 21)} r={1.5} fill={alpha(WHITE, 0.32)} />;
              })}
              <rect x={-2} y={-JOG_R + 2} width={4} height={11} rx={1.5} fill={alpha(accent, 1)} />
              <rect x={-1.2} y={-JOG_R + 15} width={2.4} height={16} rx={1} fill={alpha(dc, 0.92)} />
            </svg>
          </div>
          <div
            style={{
              ...ABS,
              inset: 0,
              borderRadius: '50%',
              background:
                'linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,0) 38%, rgba(0,0,0,0) 62%, rgba(0,0,0,.25))', // taste-skill-ignore
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.35), inset 0 2px 2px rgba(255,255,255,.35), inset 0 -3px 4px rgba(0,0,0,.4)', // taste-skill-ignore
              pointerEvents: 'none',
            }}
          />
          {/* NICE Club Signature Center Hub Emblem */}
          <div
            style={{
              ...ABS,
              left: JOG_R - 39,
              top: JOG_R - 39,
              width: 78,
              height: 78,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 40% 30%, #19191f, #070709 72%)', // taste-skill-ignore
              boxShadow: `0 0 0 2px ${mix(metal, BLACK, 0.4)}, 0 0 0 3px rgba(0,0,0,.65)`, // taste-skill-ignore
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <svg width={78} height={78} viewBox="-39 -39 78 78" style={{ ...ABS, inset: 0 }} aria-hidden="true">
              <circle r={31} fill="none" stroke={alpha(WHITE, 0.12)} strokeWidth={3} />
              <circle
                ref={(el) => {
                  progRef.current[i] = el;
                }}
                r={31}
                fill="none"
                stroke={alpha(dc, 1)}
                strokeWidth={3}
                strokeDasharray="175.9"
                strokeDashoffset="175.9"
                transform="rotate(-90)"
                strokeLinecap="round"
              />
            </svg>
            <NiceFlowerSvg size={18} color={i === 0 ? alpha(accent, 1) : alpha(WHITE, 0.94)} />
            <span style={{ font: `800 10px/1 ${FONT}`, letterSpacing: '0.08em', color: alpha(lcd, 0.98) }}>
              DECK {letter}
            </span>
            <span style={{ font: `800 6px/1 ${FONT}`, letterSpacing: '0.1em', color: isPlaying ? alpha(dc, 1) : alpha(SECTION_RGB[sec], 0.92) }}>
              {isPlaying ? 'ON AIR' : 'SCRATCH'}
            </span>
          </div>
        </div>

        <Label x={tempoX} y={134} text="TEMPO" color={ink} size={10} w={60} />
        <Label x={tempoX} y={148} text="−8%" color={inkSoft} size={9} />
        <Label x={tempoX} y={378} text="+8%" color={inkSoft} size={9} />
        <Fader
          id={`tempo${i}`}
          x={tempoX}
          y={264}
          length={208}
          value={0.5 - pitch[i] / (PITCH_RANGE * 2)}
          onChange={(v) => djEngine.setPitchFor(i, (0.5 - v) * PITCH_RANGE * 2)}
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
        <Pad
          x={tempoX}
          y={405}
          w={48}
          h={24}
          {...small}
          glow={dc}
          lit={synced[i] ? 1 : 0}
          onPress={() => djEngine.sync(i)}
          aria={`Sync BPM ${letter}`}
          pressedState={synced[i]}
        >
          {smallText('SYNC', synced[i] ? alpha(dc, 1) : ink, 9.5)}
        </Pad>

        <Pad
          x={tX}
          y={456}
          w={50}
          h={50}
          round
          {...small}
          glow={[245, 190, 60]}
          lit={isPlaying ? 0.35 : 1}
          blink={!isPlaying && !atCue}
          onPress={() => djEngine.cuePress(i)}
          aria={`Cue torna all'inizio ${letter}`}
        >
          {smallText('CUE', 'rgb(255,212,92)', 12.5)}
        </Pad>
        <Pad
          x={tX}
          y={518}
          w={56}
          h={56}
          round
          {...small}
          glow={accent}
          lit={isPlaying ? 1 : 0.9}
          blink={!isPlaying}
          onPress={() => {
            djEngine.togglePlay(i);
            ensureLoop();
          }}
          aria={isPlaying ? `Pausa Deck ${letter}` : `Play Deck ${letter}`}
          pressedState={isPlaying}
        >
          <svg width={20} height={12} viewBox="0 0 20 12" aria-hidden="true">
            <path d="M1 1 L9 6 L1 11 Z" fill={alpha(WHITE, 0.98)} />
            <rect x={12} y={1} width={2.8} height={10} fill={alpha(WHITE, 0.98)} />
            <rect x={16.5} y={1} width={2.8} height={10} fill={alpha(WHITE, 0.98)} />
          </svg>
          {smallText(isPlaying ? 'PAUSA' : 'PLAY', alpha(WHITE, 0.98), 9)}
        </Pad>

        {(['cue', 'jump'] as const).map((m, k) => (
          <Pad
            key={m}
            x={padX0 + 41 + k * 85}
            y={422}
            w={82}
            h={22}
            {...small}
            glow={dc}
            lit={mode === m ? 0.8 : 0}
            onPress={() => djEngine.setPadMode(i, m)}
            aria={`Modalità pad ${m === 'cue' ? 'Punti chiave' : 'Salta tempo'} ${letter}`}
            pressedState={mode === m}
          >
            {smallText(m === 'cue' ? 'HOT CUE' : 'SALTA', mode === m ? alpha(dc, 1) : ink, 9.5)}
          </Pad>
        ))}

        {Array.from({ length: 8 }, (_, k) => {
          const x = padX0 + 19 + (k % 4) * 43;
          const y = 459 + Math.floor(k / 4) * 45;
          if (mode === 'cue') {
            const bar = HOT_CUES[k];
            const c = SECTION_RGB[sectionOf(bar)];
            const active = lastCue[i] === k;
            return (
              <Pad
                key={`c${k}`}
                x={x}
                y={y}
                w={40}
                h={40}
                top={active ? mix(c, WHITE, 0.14) : mix(c, BLACK, 0.6)}
                side={mix(c, BLACK, 0.8)}
                glow={c}
                lit={active ? 0.95 : 0.38}
                onPress={() => {
                  djEngine.hotCue(i, k);
                  ensureLoop();
                }}
                aria={`Salta punto ${k + 1} (${SECTION_NAMES[sectionOf(bar)]}) deck ${letter}`}
                blinkName={blinkName}
              >
                {smallText(String(k + 1), active ? alpha(BLACK, 0.95) : alpha(WHITE, 0.98), 12.5)}
                {smallText(SECTION_NAMES[sectionOf(bar)], active ? alpha(BLACK, 0.85) : alpha(WHITE, 0.92), 7.2)}
              </Pad>
            );
          }
          const n = JUMPS[k];
          return (
            <Pad
              key={`j${k}`}
              x={x}
              y={y}
              w={40}
              h={40}
              top={mix(dc, BLACK, 0.62)}
              side={mix(dc, BLACK, 0.82)}
              glow={dc}
              lit={0.4}
              onPress={() => djEngine.beatJump(i, n)}
              aria={`Salta ${n > 0 ? 'avanti' : 'indietro'} ${Math.abs(n)} beat deck ${letter}`}
              blinkName={blinkName}
            >
              {smallText(n < 0 ? `◀ ${-n}` : `${n} ▶`, alpha(WHITE, 0.98), 10.5)}
              {smallText('BEAT', alpha(WHITE, 0.88), 7.5)}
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
            boxShadow: `inset 0 2px 0 ${alpha(accent, 0.9)}, inset 0 0 0 1px rgba(0,0,0,.55), 0 1px 0 rgba(255,255,255,.05)`, // taste-skill-ignore
            pointerEvents: 'none',
          }}
        />
        <Label x={MIX_C - 85} y={226} text="CH A" color={alpha(deckC[0], 0.98)} size={10.5} w={76} />
        <Label x={MIX_C} y={226} text="MIXER" color={ink} size={9.5} w={68} />
        <Label x={MIX_C + 85} y={226} text="CH B" color={alpha(deckC[1], 0.98)} size={10.5} w={76} />

        {[0, 1].map((idx) => {
          const i = idx as 0 | 1;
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
              <Knob
                id={`color${i}`}
                x={x}
                y={428}
                r={14}
                value={e.color}
                def={0.5}
                onChange={setEqFor(i, 'color')}
                label="FILTRO"
                aria={`Filtro club ${letter}`}
                bipolar
                labelAt={lblSide}
                ink={ink}
                cap={mix(deckC[i], BLACK, 0.35)}
                side={mix(deckC[i], BLACK, 0.65)}
                mark={alpha(WHITE, 0.95)}
                wheel={wheelMap}
              />
              <Fader
                id={`ch${i}`}
                x={x}
                y={506}
                length={70}
                value={faders[i]}
                onChange={(v) => djEngine.setFader(i, v)}
                aria={`Volume canale ${letter}`}
                step={0.05}
                def={0.88}
                cap={knobCap}
                capSide={capSide}
                line={alpha(WHITE, 0.95)}
                ink={ink}
                slot={slot}
                wheel={wheelMap}
                capW={28}
                capD={14}
              />
              <Label x={x} y={554} text={`VOL ${letter}`} color={ink} size={9.5} w={56} />
            </React.Fragment>
          );
        })}

        <Label x={MIX_C} y={252} text="LIVELLO" color={ink} size={8.5} w={68} />
        {[0, 1].map((i) => (
          <React.Fragment key={i}>
            {Array.from({ length: 10 }, (_, k) => {
              const c: RGB = k >= 9 ? [217, 25, 40] : k >= 7 ? [255, 176, 32] : [70, 230, 120];
              return (
                <div
                  key={k}
                  ref={(el) => {
                    vuRef.current[i][k] = el;
                  }}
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
        <Label x={MIX_C - 8} y={405} text="A" color={alpha(deckC[0], 0.98)} size={9} w={14} />
        <Label x={MIX_C + 8} y={405} text="B" color={alpha(deckC[1], 0.98)} size={9} w={14} />

        <Knob
          id="master"
          x={MIX_C}
          y={442}
          r={13}
          value={master}
          def={0.8}
          onChange={(v) => djEngine.setMaster(v)}
          label="MASTER"
          aria="Volume generale"
          ink={ink}
          cap={mix(accent, BLACK, 0.2)}
          side={mix(accent, BLACK, 0.55)}
          mark={alpha(WHITE, 0.95)}
          wheel={wheelMap}
        />

        {/* Branded Center NICE Club Emblem */}
        <div
          aria-hidden="true"
          style={{
            ...ABS,
            left: MIX_C - 56,
            top: 478,
            width: 112,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 2,
            transform: 'translateZ(0.45px)',
            pointerEvents: 'none',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <NiceFlowerSvg size={13} color={alpha(accent, 1)} />
            <NiceWordmarkSvg width={46} color={alpha(WHITE, 0.96)} />
          </div>
          <span style={{ font: `800 5.5px/1 ${FONT}`, letterSpacing: '0.2em', color: alpha(WHITE, 0.72) }}>
            AN UNUSUAL CLUB
          </span>
        </div>

        <Label x={MIX_C} y={518} text="CROSSFADER" color={ink} size={9} w={128} />
        <Label x={MIX_C - 82} y={560} text="A" color={alpha(deckC[0], 0.98)} size={11} w={18} weight={900} />
        <Label x={MIX_C + 82} y={560} text="B" color={alpha(deckC[1], 0.98)} size={11} w={18} weight={900} />
        <Fader
          id="xfade"
          x={MIX_C}
          y={560}
          length={128}
          horizontal
          value={(xfade + 1) / 2}
          onChange={(v) => djEngine.setXfade(v * 2 - 1)}
          aria="Crossfader A B"
          step={0.05}
          def={0.5}
          cap={knobCap}
          capSide={capSide}
          line={alpha(WHITE, 0.95)}
          ink={ink}
          slot={slot}
          wheel={wheelMap}
          capW={14}
          capD={26}
          ticks={11}
        />
      </>
    );
  };

  const anyPlaying = (playing[0] || playing[1]) && !muted;
  const draggingTrack = draggingTrackIdx != null ? lib[draggingTrackIdx] : null;

  const scrollCrate = (dir: number) => {
    crateRef.current?.scrollBy({ left: dir * 210, behavior: 'smooth' });
  };

  return (
    <div
      ref={rootRef}
      data-ui="dj-console"
      data-playing-a={playing[0] ? 'true' : 'false'}
      data-playing-b={playing[1] ? 'true' : 'false'}
      onPointerDownCapture={() => {
        if (anyPlaying) djEngine.ensureAudio();
      }}
      className="dj-console-shell"
    >
      <style>{`@keyframes ${blinkName}{0%,55%{opacity:1}56%,100%{opacity:.4}}`}</style>

      {/* Top Branded Event Selector Strip */}
      <section className="dj-selector-wrap" aria-label="Selettore serate NICE Club">
        <div className="dj-selector__head">
          <div className="dj-selector__prompt">
            <span className="dj-selector__arrow" aria-hidden="true">
              <NiceFlowerSvg size={13} color="#ffffff" />
            </span>
            <span>
              <strong>Trascina sui piatti</strong> e scopri l’esperienza <strong>NICE Club</strong>
            </span>
          </div>

          <div className="dj-selector__controls">
            <div className="dj-target-switch" role="group" aria-label="Deck di destinazione al tocco">
              <button
                type="button"
                className={`dj-target-btn ${targetDeck === 0 ? 'is-a' : ''}`}
                aria-pressed={targetDeck === 0}
                onClick={() => djEngine.setTargetDeck(0)}
              >
                Deck A
              </button>
              <button
                type="button"
                className={`dj-target-btn ${targetDeck === 1 ? 'is-b' : ''}`}
                aria-pressed={targetDeck === 1}
                onClick={() => djEngine.setTargetDeck(1)}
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

        <div ref={crateRef} className="dj-crate" role="region" aria-label="Date delle serate fino a Capodanno">
          {lib.map((tk, idx) => {
            const onA = loaded[0] === idx;
            const onB = loaded[1] === idx;
            const isPlayingThis = ((onA && playing[0]) || (onB && playing[1])) && !muted;
            return (
              <button
                key={tk.id}
                type="button"
                className={`dj-disc ${onA ? 'is-deck-a' : ''} ${onB ? 'is-deck-b' : ''} ${tk.featured ? 'is-nye' : ''}`}
                aria-pressed={onA || onB}
                onPointerDown={(e) => {
                  if (e.button > 0) return;
                  dragStartRef.current = {
                    idx,
                    pointerId: e.pointerId,
                    startX: e.clientX,
                    startY: e.clientY,
                    active: false,
                  };
                  if (ghostRef.current) {
                    ghostRef.current.style.transform = `translate3d(${e.clientX - 68}px, ${e.clientY - 26}px, 0)`;
                  }
                }}
                onClick={() => loadDeck(targetDeck, idx, true)}
              >
                <span className="dj-disc__top">
                  <span className="dj-disc__day">{tk.dayName}</span>
                  <span className="dj-disc__badges">
                    {onA && <span className="dj-disc__badge dj-disc__badge--a">A</span>}
                    {onB && <span className="dj-disc__badge dj-disc__badge--b">B</span>}
                    {!onA && !onB && <span className="dj-disc__grip" aria-hidden="true">⋮⋮</span>}
                  </span>
                </span>
                <span className="dj-disc__date nums">{tk.dateShort}</span>
                <span className="dj-disc__song">{tk.songTitle}</span>
                <span className="dj-disc__meta nums">
                  {isPlayingThis ? 'ON AIR' : `${tk.bpm} BPM`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Console + Red "Azzera Mix" Button Beside It (Fixed Non-Scrolling Console Screen) */}
      <div ref={stageRowRef} className="dj-console-stage-row">
        <div
          ref={stageRef}
          className={`dj-stage ${draggingTrackIdx != null ? 'is-dragging-over' : ''}`}
          style={{
            width: px * fit,
            height: px * fit * STAGE_RATIO,
            perspective: `${Math.round(2600 * s)}px`,
            perspectiveOrigin: '50% 25%',
            touchAction: 'none',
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
              transition: 'transform 520ms cubic-bezier(0.23, 1, 0.32, 1)',
            }}
          >
            <div
              aria-hidden="true"
              style={{
                ...at(W / 2, D / 2 + 20, W + 220, D + 200, -1),
                borderRadius: '50%',
                background: 'radial-gradient(ellipse at 50% 50%, rgba(217,25,40,0.24), rgba(217,25,40,0.06) 44%, transparent 70%)', // taste-skill-ignore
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
            <div
              aria-hidden="true"
              style={{ ...at(W / 2, D / 2 + 5, W + 12, D + 12, -0.2), borderRadius: 16, background: 'rgba(0,0,0,.5)', filter: 'blur(5px)', pointerEvents: 'none' }}
            />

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
              {/* Branded Front Bezel */}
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
                <div
                  style={{
                    ...ABS,
                    left: 26,
                    top: FH / 2 - 8,
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, #050505 0 3px, #9da1a6 3.5px 5px, #2a2b2e 5.5px 8px)', // taste-skill-ignore
                    boxShadow: '0 1px 0 rgba(255,255,255,.08)', // taste-skill-ignore
                  }}
                />
                <div
                  style={{
                    ...ABS,
                    left: 48,
                    top: FH / 2 - 6,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, #050505 0 2px, #9da1a6 2.5px 3.5px, #2a2b2e 4px 6px)', // taste-skill-ignore
                    boxShadow: '0 1px 0 rgba(255,255,255,.08)', // taste-skill-ignore
                  }}
                />
                <div style={{ ...ABS, left: 66, top: FH / 2 - 4, font: `700 7px/1 ${FONT}`, letterSpacing: '0.16em', color: inkSoft }}>CUFFIE</div>
                <div style={{ ...ABS, right: 22, top: FH / 2 - 7, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <NiceFlowerSvg size={11} color={alpha(accent, 1)} />
                  <NiceWordmarkSvg width={34} color={alpha(WHITE, 0.96)} />
                </div>
                <div
                  style={{
                    ...ABS,
                    left: W / 2 - 46,
                    top: FH / 2 - 1.5,
                    width: 92,
                    height: 3,
                    borderRadius: 2,
                    background: anyPlaying ? alpha(accent, 0.98) : alpha(BLACK, 0.55),
                    boxShadow: anyPlaying ? `0 0 12px ${alpha(accent, 0.85)}` : 'inset 0 1px 1px rgba(0,0,0,.6)', // taste-skill-ignore
                    transition: 'background-color 240ms ease, box-shadow 240ms ease',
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
                    background: `linear-gradient(180deg, rgba(255,255,255,.05), rgba(0,0,0,.12)), ${MATTE}, ${top}`, // taste-skill-ignore
                    boxShadow: `inset 0 2px 0 ${alpha(accent, 0.72)}, inset 0 0 0 1px rgba(0,0,0,.35)`, // taste-skill-ignore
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
                  <div
                    key={k}
                    style={{
                      ...at(sx, sy, 8, 8, 0.2),
                      borderRadius: '50%',
                      background: 'radial-gradient(circle at 38% 32%, #9a9da3, #4a4c52 55%, #1c1d20 100%)', // taste-skill-ignore
                      boxShadow: '0 1px 1.5px rgba(0,0,0,.8), 0 0 0 1px rgba(0,0,0,.45)', // taste-skill-ignore
                      pointerEvents: 'none',
                    }}
                  >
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

        <button type="button" className="button dj-reset-btn" onClick={() => djEngine.resetMix()}>
          Azzera Mix
        </button>
      </div>

      {/* Floating 1:1 GPU-Tracked Ghost Pill during Pointer/Touch Drag */}
      <div
        ref={ghostRef}
        className="dj-drag-ghost"
        aria-hidden="true"
        style={{
          display: draggingTrack ? 'flex' : 'none',
        }}
      >
        {draggingTrack && (
          <>
            <span className="dj-drag-ghost__date">{draggingTrack.dateShort}</span>
            <span className="dj-drag-ghost__name">{draggingTrack.songTitle}</span>
          </>
        )}
      </div>
    </div>
  );
}

export default DjConsoleHero;
