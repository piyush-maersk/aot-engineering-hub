import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ProgressRing, useCountUp } from "./ui";

export function AnimatedNumber({ value, suffix = "", decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const v = useCountUp(value);
  return <>{v.toFixed(decimals)}{suffix}</>;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Signature pixel-mosaic band: squares densest at the given edge, fading toward the centre.
 * Deterministic per `seed` so it does not reshuffle on re-render.
 */
export function PixelMosaic({ edge = "top", seed = 1, cell = 34, rows = 4, cols = 64, density = 0.62, tone = "white", className = "" }: {
  edge?: "top" | "bottom"; seed?: number; cell?: number; rows?: number; cols?: number; density?: number; tone?: "white" | "sky"; className?: string;
}) {
  const squares = useMemo(() => {
    const rnd = mulberry32(seed * 9973);
    const out: { x: number; y: number; o: number; d: number; tw: boolean; t: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const falloff = Math.pow(1 - r / rows, 1.6);
      for (let c = 0; c < cols; c++) {
        if (rnd() > density * falloff) continue;
        out.push({
          x: c * cell, y: r * cell, o: 0.45 + 0.55 * falloff * (0.5 + rnd() / 2),
          d: (r * 0.12 + rnd() * 0.9) + (c % 16) * 0.04, tw: rnd() < 0.18, t: 2 + rnd() * 6,
        });
      }
    }
    return out;
  }, [seed, cell, rows, cols, density]);
  return (
    <div className={`pixel-mosaic ${edge} ${tone === "sky" ? "sky" : ""} ${className}`} aria-hidden="true"
      style={{ "--h": `${rows * cell}px`, "--c": `${cell}px` } as CSSProperties}>
      {squares.map((s, i) => (
        <i key={i} className={s.tw ? "tw" : undefined}
          style={{ left: s.x, [edge]: s.y, opacity: s.o, "--d": `${s.d.toFixed(2)}s`, "--t": `${(s.d + s.t).toFixed(2)}s` } as CSSProperties} />
      ))}
    </div>
  );
}

export function FloatingChip({ children, tone, className = "", style }: { children: ReactNode; tone?: "red" | "green" | "amber"; className?: string; style?: CSSProperties }) {
  return <span className={`float-chip ${className}`} style={style}><span className={`dot ${tone ?? ""}`} />{children}</span>;
}

export type PillTone = "green" | "amber" | "red" | "grey" | "navy" | "blue";
export function StatusPill({ children, tone = "blue", live }: { children: ReactNode; tone?: PillTone; live?: boolean }) {
  return <span className={`pill ${tone === "blue" ? "" : tone} ${live ? "live" : ""}`}>{children}</span>;
}

export const PROJECT_STATUS_TONE: Record<string, PillTone> = {
  "Block/ Hold": "grey", "Not started": "grey",
  "MS1.1 - PROV OF REQ": "blue", "MS1.2 - PROV OF SUP": "blue", "MS2 - FAT": "blue",
  "MS3 - Commissioning & UT": "blue", "MS4 - SIT & UAT": "blue", "MS5 - Hypercare": "blue",
  Cancel: "green", "MS6 - BAU": "green",
};
export const WP_STATUS_TONE: Record<string, PillTone> = { Draft: "grey", "In Review": "amber", Approved: "green", Issued: "navy" };

export interface RingSegment { label: string; value: number | null; color: string }

/** One donut divided into equal sections, one per metric; each section fills with its own colour as that metric progresses. */
export function MultiRing({ overall, segments, size = 104 }: { overall: number; segments: RingSegment[]; size?: number }) {
  const sw = 14;
  const gapDeg = 5;
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 360 / segments.length - gapDeg;
  const segLen = (c * sweep) / 360;
  const shown = Math.round(overall);
  return (
    <div className="ring" style={{ width: size, height: size }} role="img"
      aria-label={`${shown}% overall; ${segments.map((s) => `${s.label} ${s.value === null ? "n/a" : `${Math.round(s.value)}%`}`).join(", ")}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {segments.map((s, i) => {
          const v = Math.max(0, Math.min(100, s.value ?? 0));
          const rotate = -90 + i * (360 / segments.length) + gapDeg / 2;
          const common = { cx: size / 2, cy: size / 2, r, fill: "none", strokeWidth: sw, transform: `rotate(${rotate} ${size / 2} ${size / 2})` };
          return (
            <g key={s.label}>
              <circle {...common} stroke={s.color} strokeOpacity={0.18} strokeDasharray={`${segLen} ${c - segLen}`} />
              {v > 0 && <circle className="ring-arc" {...common} stroke={s.color} strokeDasharray={`${(segLen * v) / 100} ${c}`} />}
            </g>
          );
        })}
      </svg>
      <div className="ring-center">
        <span className="ring-value" style={{ fontSize: size / 5 }}>{shown}<small>%</small></span>
      </div>
    </div>
  );
}

export interface OrbitItem { label: string; value: number | null; color?: string }

/** Progress ring with labelled chips "orbiting" on the right, connected by hairlines. */
export function OrbitRing({ value, items, size = 128, label = "overall", glassy }: { value: number; items: OrbitItem[]; size?: number; label?: string; glassy?: boolean }) {
  return (
    <div className={`orbit ${glassy ? "glassy" : ""}`}>
      <ProgressRing value={value} size={size} label={label} />
      <div className="orbit-chips">
        {items.map((it) => (
          <div key={it.label} className="orbit-chip">
            <i style={it.color ? ({ "--c": it.color } as CSSProperties) : undefined} />
            {it.label}
            <b>{it.value === null ? "—" : `${Math.round(it.value)}%`}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiffTiles({ plus, plusLabel, minus, minusLabel }: { plus: number; plusLabel: string; minus: number; minusLabel: string }) {
  return (
    <div className="diff-tiles">
      <span className={`diff-tile ${plus ? "plus" : "zero"}`}><b>+{plus}</b>{plusLabel}</span>
      <span className={`diff-tile ${minus ? "minus" : "zero"}`}><b>{minus}</b>{minusLabel}</span>
    </div>
  );
}

export function Sparkline({ data, width = 92, height = 30 }: { data: number[]; width?: number; height?: number }) {
  if (data.length < 2) return null;
  const max = Math.max(1, ...data);
  const step = width / (data.length - 1);
  const pts = data.map((v, i) => [i * step, height - 3 - (v / max) * (height - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#42b0d5" stopOpacity="0.28" /><stop offset="1" stopColor="#42b0d5" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${width},${height} L0,${height} Z`} fill="url(#spark-fill)" />
      <path className="line" d={line} fill="none" stroke="#1f8fb8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Small dropdown menu: closes on outside click and Escape. */
export function Menu({ trigger, children, label }: { trigger: (open: boolean) => ReactNode; children: (close: () => void) => ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <span onClick={() => setOpen((o) => !o)}>{trigger(open)}</span>
      {open && <div className="menu" role="menu" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

export const ChevronDown = () => (
  <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);

export function timeAgo(iso: string, now = Date.now()) {
  if (!iso) return "";
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
