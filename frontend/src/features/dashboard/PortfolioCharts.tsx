import type { ReactNode } from "react";
import { NOT_SET, TIER_COLORS, TIERS, type GroupStat } from "../../domain/portfolio";

export interface BarItem { key: string; label?: ReactNode; value: number; color: string; meta?: ReactNode; muted?: boolean }

const pct = (v: number) => `${Math.round(v)}%`;

/** Horizontal bars: label · bar · percentage · optional meta (e.g. project count). Rows are clickable when onSelect is given. */
export function BarList({ items, onSelect, selected, compact }: { items: BarItem[]; onSelect?: (key: string) => void; selected?: string; compact?: boolean }) {
  return (
    <ul className={`bar-list ${compact ? "compact" : ""}`}>
      {items.map((i) => (
        <li key={i.key} className={`${onSelect ? "clickable" : ""} ${selected === i.key ? "on" : ""} ${i.muted ? "muted" : ""}`}
          onClick={onSelect ? () => onSelect(i.key) : undefined} role={onSelect ? "button" : undefined} tabIndex={onSelect ? 0 : undefined}
          onKeyDown={onSelect ? (e) => e.key === "Enter" && onSelect(i.key) : undefined}>
          <span className="bar-label"><i style={{ background: i.color }} />{i.label ?? i.key}</span>
          <span className="bar-track"><span className="bar-fill" style={{ width: `${Math.max(0, Math.min(100, i.value))}%`, background: i.color }} /></span>
          <b>{pct(i.value)}</b>
          {i.meta !== undefined && <small>{i.meta}</small>}
        </li>
      ))}
    </ul>
  );
}

/** One row per region, segmented by tier (share of that region's projects). */
export function TierStack({ rows, onSelect }: { rows: { key: string; tiers: GroupStat[] }[]; onSelect?: (region: string) => void }) {
  const keys = [...TIERS, NOT_SET];
  return (
    <>
      <ul className="stack-list">
        {rows.map((r) => {
          const total = r.tiers.reduce((a, t) => a + t.count, 0);
          return (
            <li key={r.key} className={onSelect ? "clickable" : ""} onClick={onSelect ? () => onSelect(r.key) : undefined}>
              <span className="bar-label">{r.key}</span>
              <span className="stack-bar" title={r.tiers.filter((t) => t.count).map((t) => `${t.key}: ${t.count}`).join(" · ") || "No projects"}>
                {total === 0 ? <span className="stack-empty" /> : r.tiers.filter((t) => t.count).map((t) => (
                  <span key={t.key} style={{ width: `${(100 * t.count) / total}%`, background: TIER_COLORS[t.key] }}>{t.count}</span>
                ))}
              </span>
              <small>{total}</small>
            </li>
          );
        })}
      </ul>
      <div className="chart-legend">{keys.map((k) => <span key={k}><i style={{ background: TIER_COLORS[k] }} />{k}</span>)}</div>
    </>
  );
}

/** Treemap-style strip: each region's box is sized by its number of projects. */
export function DistributionStrip({ items, onSelect }: { items: { key: string; count: number; color: string }[]; onSelect?: (key: string) => void }) {
  const shown = items.filter((i) => i.count > 0);
  if (!shown.length) return null;
  return (
    <div className="dist-strip" role="list">
      {shown.map((i) => (
        <button key={i.key} type="button" role="listitem" style={{ flexGrow: i.count, background: i.color }} onClick={onSelect ? () => onSelect(i.key) : undefined}
          title={`${i.key}: ${i.count} project${i.count === 1 ? "" : "s"}`}>
          <strong>{i.key}</strong><span>{i.count}</span>
        </button>
      ))}
    </div>
  );
}
