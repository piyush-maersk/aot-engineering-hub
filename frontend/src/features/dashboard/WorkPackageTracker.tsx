import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { PortfolioWorkPackage } from "../../api/queries";
import { AnimatedNumber, ChevronDown, StatusPill, WP_STATUS_TONE } from "../../components/brand";
import { Card, ProgressBar } from "../../components/ui";
import type { ProjectListItem } from "../../domain/types";

type View = "project" | "title";

/** Home dashboard: which projects have work packages, how many each, and which ones (by title). */
export function WorkPackageTracker({ items, projects }: { items: PortfolioWorkPackage[]; projects: ProjectListItem[] }) {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("project");
  const [open, setOpen] = useState<string | null>(null);

  const byProject = useMemo(() => {
    const map = new Map<string, PortfolioWorkPackage[]>();
    for (const w of items) map.set(w.projectId, [...(map.get(w.projectId) ?? []), w]);
    return projects
      .map((p) => ({ id: p.id, name: p.name, wps: map.get(p.id) ?? [] }))
      .sort((a, b) => b.wps.length - a.wps.length || a.name.localeCompare(b.name));
  }, [items, projects]);

  const byTitle = useMemo(() => {
    const map = new Map<string, PortfolioWorkPackage[]>();
    for (const w of items) {
      const key = w.title || w.templateCodes.join(" + ") || w.id;
      map.set(key, [...(map.get(key) ?? []), w]);
    }
    return [...map.entries()].map(([title, wps]) => ({ title, wps })).sort((a, b) => b.wps.length - a.wps.length || a.title.localeCompare(b.title));
  }, [items]);

  const withWps = byProject.filter((p) => p.wps.length > 0).length;
  const maxTitle = Math.max(1, ...byTitle.map((t) => t.wps.length));
  const openWp = (w: PortfolioWorkPackage) => navigate(`/projects/${w.projectId}/work-packages/${w.id}`);

  return (
    <Card className="wp-tracker" title="Work package tracker" actions={
      <div className="segmented pill-seg" role="radiogroup" aria-label="Group work packages">
        <button className={view === "project" ? "on" : ""} aria-pressed={view === "project"} onClick={() => setView("project")}>Project</button>
        <button className={view === "title" ? "on" : ""} aria-pressed={view === "title"} onClick={() => setView("title")}>Title</button>
      </div>
    }>
      <div className="tracker-stats">
        <div><b><AnimatedNumber value={withWps} /><small>/{projects.length}</small></b><span>projects with WPs</span></div>
        <div><b><AnimatedNumber value={items.length} /></b><span>work packages</span></div>
        <div><b><AnimatedNumber value={withWps ? items.length / withWps : 0} decimals={1} /></b><span>avg per project</span></div>
      </div>
      <ProgressBar value={projects.length ? (withWps / projects.length) * 100 : 0} size="sm" />

      {items.length === 0 ? (
        <p className="serif muted" style={{ margin: "0.9rem 0 0" }}>No work packages yet.</p>
      ) : view === "project" ? (
        <div className="tracker-list" key="project">
          {byProject.map((p) => {
            const isOpen = open === p.id;
            return (
              <div key={p.id} className={`tracker-group ${isOpen ? "open" : ""}`}>
                <button className="tracker-head" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}
                  disabled={!p.wps.length} title={p.wps.length ? (isOpen ? "Hide work packages" : "Show work packages") : "No work packages yet"}>
                  <ChevronDown />
                  <span className="name">{p.name}</span>
                  <span className={`count ${p.wps.length ? "" : "zero"}`}>{p.wps.length} WP{p.wps.length === 1 ? "" : "s"}</span>
                </button>
                {isOpen && (
                  <ul className="tracker-wps">
                    {p.wps.map((w) => (
                      <li key={w.id} onClick={() => openWp(w)} title={`${w.status} · ${Math.round(w.completeness)}% complete`}>
                        <span className="k">{w.id}</span>
                        <span className="t">{w.title || w.templateCodes.join(" + ") || "Untitled"}</span>
                        <StatusPill tone={WP_STATUS_TONE[w.status]}>{Math.round(w.completeness)}%</StatusPill>
                      </li>
                    ))}
                    <li className="open-all" onClick={() => navigate(`/projects/${p.id}/work-packages`)}><span /><span className="t">Open all work packages →</span><span /></li>
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tracker-list" key="title">
          {byTitle.map((t) => (
            <div key={t.title} className={`tracker-group ${open === t.title ? "open" : ""}`}>
              <button className="tracker-head" onClick={() => setOpen(open === t.title ? null : t.title)} aria-expanded={open === t.title}>
                <span className="name">{t.title}</span>
                <span className="count">{t.wps.length}</span>
              </button>
              <div className="progress sm"><span style={{ width: `${(t.wps.length / maxTitle) * 100}%` }} /></div>
              {open === t.title && (
                <ul className="tracker-wps">
                  {t.wps.map((w) => (
                    <li key={`${w.projectId}-${w.id}`} onClick={() => openWp(w)}>
                      <span className="k">{w.id}</span>
                      <span className="t">{w.projectName}</span>
                      <StatusPill tone={WP_STATUS_TONE[w.status]}>{Math.round(w.completeness)}%</StatusPill>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
