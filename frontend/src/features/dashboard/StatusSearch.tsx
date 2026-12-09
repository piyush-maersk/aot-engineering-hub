import { useEffect, useRef, useState } from "react";
import { PROJECT_STATUSES } from "../../domain/types";

/** Status filter: a search box that opens a compact list of every status (no scrolling); typing narrows it. */
export function StatusSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const q = value.trim().toLowerCase();
  const options = PROJECT_STATUSES.filter((s) => !q || s.toLowerCase().includes(q));

  return (
    <div className="status-search" ref={box}>
      <input className="search" placeholder="Search or pick a status…" value={value} aria-label="Search by status"
        onChange={(e) => { onChange(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
      {open && options.length > 0 && (
        <ul className="status-menu" role="listbox">
          {options.map((s) => (
            <li key={s} role="option" aria-selected={s === value} className={s === value ? "on" : ""}
              onMouseDown={(e) => { e.preventDefault(); onChange(s); setOpen(false); }}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
