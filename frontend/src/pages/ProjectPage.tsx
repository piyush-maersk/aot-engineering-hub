import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { canEdit, useCurrentUser } from "../auth/useCurrentUser";
import { Menu, OrbitRing, PixelMosaic, StatusPill } from "../components/brand";
import { ArrowRightIcon, HistoryIcon, MoreIcon, TrashIcon } from "../components/icons";
import { Card, Loading, ProgressBar, Select, initials } from "../components/ui";
import { MILESTONES, STATUS_PROGRESS } from "../domain/milestones";
import { milestonePlanProgress, milestoneRag, workPackageCompleteness } from "../domain/progress";
import { fmtDate } from "../domain/render";
import { PROJECT_STATUSES } from "../domain/types";
import { usePresence } from "../features/presence/usePresence";
import { VersionsDrawer } from "../features/versions/VersionsDrawer";
import { MODULES } from "../modules/_registry";
import { useProjectStore } from "../store/projectStore";
import { SaveIndicator } from "./SaveIndicator";

export function ProjectPage() {
  const { projectId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const me = useCurrentUser();
  const { doc, load, update, error, saveState, setReadonly } = useProjectStore();
  const inEditor = useMatch("/projects/:projectId/work-packages/:wpId/*");
  const [showVersions, setShowVersions] = useState(false);
  const others = usePresence(projectId, saveState === "dirty" || saveState === "saving" ? "editing" : "viewing");

  useEffect(() => {
    void load(projectId);
    return () => {
      // Flush pending edits; the next load() resets the store, so no async reset here.
      void useProjectStore.getState().saveNow().finally(() => {
        void qc.invalidateQueries({ queryKey: ["projects"] });
        void qc.invalidateQueries({ queryKey: ["reports"] });
      });
    };
  }, [projectId, load, qc]);

  useEffect(() => {
    if (me.data && !canEdit(me.data)) setReadonly(true);
  }, [me.data, setReadonly]);

  const stats = useMemo(() => {
    if (!doc) return null;
    const overview = doc.artefacts.overview;
    const ms = milestonePlanProgress(doc.artefacts.milestonePlan.activities);
    const wps = doc.artefacts.workPackages.map((w) => ({ wp: w, pct: workPackageCompleteness(w, overview) }));
    const wpAvg = wps.length ? wps.reduce((a, b) => a + b.pct, 0) / wps.length : 0;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const upcoming = MILESTONES
      .map((m) => {
        const rows = doc.artefacts.milestonePlan.activities.filter((a) => a.milestone === m.key && STATUS_PROGRESS[a.status] !== null);
        const progress = rows.length ? rows.reduce((sum, a) => sum + (STATUS_PROGRESS[a.status] ?? 0), 0) / rows.length : 0;
        const date = overview.engineeringMilestones[m.key as keyof typeof overview.engineeringMilestones] ?? "";
        return { key: m.key, name: m.name.replace(m.key, "").trim(), date, rag: milestoneRag(date, progress) };
      })
      .filter((m) => m.date && new Date(m.date) >= startOfToday)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3);
    return { ms, wps, wpAvg, wpCount: wps.length, upcoming, overall: wps.length ? (ms.progress + wpAvg) / 2 : ms.progress };
  }, [doc]);

  if (error) return <div className="banner error">{error} – <Link to="/">back to projects</Link></div>;
  if (!doc || !stats) return <Loading text="Opening project…" />;
  const d = doc.artefacts.overview.projectDetails;
  const tabKey = location.pathname.split("/")[3] ?? "info";
  const activeDeviations = (doc.artefacts.deviationRegister ?? []).filter((x) => x.status === "Active").length;

  const remove = async () => {
    if (!confirm(`Delete project "${doc.project.name}"? It can be restored by an Admin.`)) return;
    await api(`/projects/${projectId}`, { method: "DELETE" });
    await qc.invalidateQueries({ queryKey: ["projects"] });
    navigate("/");
  };

  return (
    <>
      <section className="project-hero">
        <PixelMosaic edge="top" seed={projectId.length + 5} rows={2} cell={20} cols={90} density={0.7} />
        <Link to="/" className="crumb">← All projects</Link>
        <div className="row between" style={{ alignItems: "flex-start", marginTop: 6 }}>
          <div style={{ minWidth: 0 }}>
            <div className="row">
              <input
                className="title-input"
                aria-label="Project name"
                value={doc.project.name}
                onChange={(e) => update((x) => { x.project.name = e.target.value; })}
                size={Math.max(18, doc.project.name.length + 1)}
              />
              <Select className="pill-select" value={doc.project.status} onChange={(v) => update((x) => { x.project.status = v; })} options={PROJECT_STATUSES} aria-label="Project status" />
            </div>
            <div className="meta">
              {[d.customerName, d.fbmId && `FbM ID ${d.fbmId}`, d.siteId && `Site ${d.siteId}`, d.location, d.region].filter(Boolean).join(" · ") || "Add project details under Project Information"}
            </div>
          </div>
          <div className="row">
            {others.length > 0 && (
              <div className="row" title={others.map((o) => `${o.name} (${o.mode})`).join(", ")}>
                <div className="avatars">{others.slice(0, 4).map((o) => <span key={o.email} className={`avatar ${o.mode}`}>{initials(o.name)}</span>)}</div>
                <small>{others.some((o) => o.mode === "editing") ? `${others.find((o) => o.mode === "editing")!.name} is editing` : `${others.length} viewing`}</small>
              </div>
            )}
            <SaveIndicator />
            <button className="btn secondary sm" onClick={() => setShowVersions(true)}><HistoryIcon /> Version history</button>
            {canEdit(me.data) && (
              <Menu label="Project actions" trigger={(open) => (
                <button className="icon-btn round" aria-haspopup="menu" aria-expanded={open} aria-label="More actions"><MoreIcon /></button>
              )}>
                {(close) => (
                  <button className="menu-item danger" role="menuitem" onClick={() => { close(); void remove(); }}>
                    <TrashIcon /> Delete project
                  </button>
                )}
              </Menu>
            )}
          </div>
        </div>
      </section>

      {!inEditor && (
        <div className="summary-row stagger">
          <Card className="summary-card">
            <div className="card-title"><h3>Deliverables progress</h3><StatusPill tone="green" live>Live</StatusPill></div>
            <OrbitRing value={stats.overall} size={104} items={[
              { label: "Milestones", value: stats.ms.progress, color: "var(--ring-end)" },
              { label: "Work packages", value: stats.wpCount ? stats.wpAvg : null, color: "var(--ring-start)" },
              { label: "Checklists", value: null, color: "var(--grey)" },
            ]} />
          </Card>
          {MODULES.map((m) => m.key === "milestonePlan" ? (
            <Card key={m.key} className="summary-card" onClick={() => navigate(m.path)}>
              <div className="card-title"><h3>{m.label}</h3><span className="open-link">Open <ArrowRightIcon width={14} height={14} /></span></div>
              <ProgressBar value={stats.ms.progress} label={`${stats.ms.done}/${stats.ms.tasks} activities done`} />
              {stats.upcoming.length ? (
                <ul className="mini-list">
                  {stats.upcoming.map((u) => (
                    <li key={u.key}><span className="k">{u.key}</span><span>{u.name}</span><span className="v row" style={{ gap: 6 }}><span className={`dot ${u.rag}`} />{fmtDate(u.date)}</span></li>
                  ))}
                </ul>
              ) : <small>No upcoming milestone dates – add them under Project Information.</small>}
              {stats.ms.overdue > 0 && <div><StatusPill tone="red">{stats.ms.overdue} overdue</StatusPill></div>}
            </Card>
          ) : m.key === "workPackages" ? (
            <Card key={m.key} className="summary-card" onClick={() => navigate(m.path)}>
              <div className="card-title"><h3>{m.label}</h3><span className="open-link">Open <ArrowRightIcon width={14} height={14} /></span></div>
              <ProgressBar value={stats.wpAvg} label={`${stats.wpCount} work package${stats.wpCount === 1 ? "" : "s"} · avg. ${Math.round(stats.wpAvg)}%`} />
              {stats.wps.length ? (
                <ul className="mini-list">
                  {stats.wps.slice(0, 3).map(({ wp, pct }) => (
                    <li key={wp.id} className="clickable" onClick={(e) => { e.stopPropagation(); navigate(`work-packages/${wp.id}`); }}>
                      <span className="k">{wp.id}</span><span>{wp.templateCodes.join(" · ") || wp.mode}</span><span className="v"><strong style={{ color: "var(--navy-900)" }}>{Math.round(pct)}%</strong></span>
                    </li>
                  ))}
                  {stats.wps.length > 3 && <li><span /><small>+{stats.wps.length - 3} more</small><span /></li>}
                </ul>
              ) : <small>No work packages yet – create one from the templates.</small>}
            </Card>
          ) : (
            <Card key={m.key} className="summary-card soon-card">
              <PixelMosaic edge="bottom" seed={9} rows={2} cell={14} cols={30} density={0.55} tone="sky" />
              <div className="card-title"><h3>{m.label}</h3><StatusPill tone="grey">Coming soon</StatusPill></div>
              <p className="serif">Checklist structure will be defined later.</p>
            </Card>
          ))}
        </div>
      )}

      <nav className="tabs">
        <NavLink to="info">Project Information</NavLink>
        {MODULES.map((m) => <NavLink key={m.key} to={m.path}>{m.label}</NavLink>)}
        <NavLink to="activity">Activity</NavLink>
        <NavLink to="deviations">Deviations{activeDeviations > 0 && <span className="tab-count">{activeDeviations}</span>}</NavLink>
      </nav>
      <ConflictBanner />
      <div className="tab-panel" key={tabKey}>
        <Outlet />
      </div>
      {showVersions && <VersionsDrawer projectId={projectId} onClose={() => setShowVersions(false)} />}
    </>
  );
}

function ConflictBanner() {
  const { saveState, conflict, reloadFromServer, overwriteServer, recovered } = useProjectStore();
  if (saveState === "conflict" && conflict) {
    return (
      <div className="banner warn mb">
        <span><strong>{conflict.updatedBy}</strong> saved a newer version (rev. {conflict.revision}). Your latest edits are not saved.</span>
        <div className="row">
          <button className="btn secondary sm" onClick={() => void reloadFromServer()}>Discard mine and reload</button>
          <button className="btn sm" onClick={() => void overwriteServer()}>Keep mine (overwrite)</button>
        </div>
      </div>
    );
  }
  if (saveState === "deleted") return <div className="banner error mb">This project was deleted by another user. Changes can no longer be saved.</div>;
  if (saveState === "readonly") return <div className="banner mb">You have the Viewer role – this project is read-only.</div>;
  if (recovered) return <div className="banner mb">Unsaved changes from your previous session were recovered and are being saved.</div>;
  return null;
}
