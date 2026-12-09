import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { usePortfolioSummary, useProjects } from "../api/queries";
import { useAuth } from "../auth/AuthProvider";
import { canEdit, useCurrentUser } from "../auth/useCurrentUser";
import {
  AnimatedNumber, FloatingChip, MultiRing, OrbitRing, PixelMosaic, PROJECT_STATUS_TONE, Sparkline, StatusPill, greeting, timeAgo,
} from "../components/brand";
import { CalendarIcon, FolderIcon, GridIcon, LayersIcon, ListIcon, PlusIcon } from "../components/icons";
import { Button, Card, EmptyState, Loading, ProgressBar, Select, fmtDateTime } from "../components/ui";
import { fmtDate } from "../domain/render";
import type { ProjectListItem } from "../domain/types";
import { NewProjectModal } from "../features/dashboard/NewProjectModal";
import { WorkPackageTracker } from "../features/dashboard/WorkPackageTracker";
import { FeedbackModal } from "../features/feedback/FeedbackModal";
import { StatusSearch } from "../features/dashboard/StatusSearch";
import { REGIONS } from "../modules/overview/fields";

type ViewMode = "cards" | "table";
const VIEW_KEY = "aot.home.view";
const DAY = 86_400_000;
const FILTER_REGIONS = REGIONS.filter((r) => r !== "GLOBAL");

export function HomePage() {
  const { user } = useAuth();
  const me = useCurrentUser();
  const projects = useProjects();
  const summary = usePortfolioSummary();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("");
  const [region, setRegion] = useState<string>("All");
  const [creator, setCreator] = useState<string>("All");
  const [view, setView] = useState<ViewMode>(() => (localStorage.getItem(VIEW_KEY) === "table" ? "table" : "cards"));
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState(false);

  const list = projects.data ?? [];
  const creators = useMemo(() => [...new Set(list.map((p) => p.createdByEmail).filter(Boolean))].sort(), [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const st = status.trim().toLowerCase();
    const rows = list.filter((p) =>
      (!st || p.status.toLowerCase().includes(st)) && (region === "All" || p.region === region) &&
      (creator === "All" || p.createdByEmail === creator) &&
      (!q || [p.name, p.customerName, p.fbmId, p.location, p.region, p.createdByEmail].some((v) => v?.toLowerCase().includes(q))));
    return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [list, search, status, region, creator]);

  const insights = useMemo(() => {
    const now = Date.now();
    const upcoming = list
      .filter((p) => p.summary?.nextMilestone?.date)
      .map((p) => ({ p, ms: p.summary.nextMilestone!, t: new Date(p.summary.nextMilestone!.date).getTime() }))
      .filter((x) => x.t >= now - DAY)
      .sort((a, b) => a.t - b.t);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i), 1);
      return `${d.getFullYear()}-${d.getMonth()}`;
    });
    const created = months.map((key) => list.filter((p) => {
      const d = new Date(p.createdAt);
      return `${d.getFullYear()}-${d.getMonth()}` === key;
    }).length);
    const overall = list.length ? list.reduce((a, p) => a + (p.summary?.overall ?? 0), 0) / list.length : 0;
    return { dueSoon: upcoming.filter((x) => x.t - now <= 14 * DAY).length, next: upcoming[0], created, overall };
  }, [list]);

  const firstName = (me.data?.name ?? user?.name ?? "").split(" ")[0];
  const s = summary.data;
  const changeView = (v: ViewMode) => { setView(v); localStorage.setItem(VIEW_KEY, v); };
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <section className="hero-band">
        <PixelMosaic edge="top" seed={3} rows={3} cell={30} density={0.75} />
        <div className="hero-content">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">Portfolio overview · {today}</div>
            <h1>{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
            <p className="serif">Here’s where your deliverables stand today.</p>
            <div className="hero-actions">
              {canEdit(me.data) && <Button size="lg" onClick={() => setCreating(true)}><PlusIcon /> New project</Button>}
              <Button size="lg" variant="on-hero" onClick={() => setFeedback(true)}>Feedback</Button>
              {insights.next && (
                <FloatingChip tone="amber" style={{ animationDelay: "0.5s, 1s" }}>
                  {insights.next.ms.key} due {fmtDate(insights.next.ms.date)} · {insights.next.p.name}
                </FloatingChip>
              )}
              {!!s?.milestonePlan.overdue && (
                <FloatingChip tone="red" style={{ animationDelay: "0.65s, 2s" }}>
                  {s.milestonePlan.overdue} overdue activit{s.milestonePlan.overdue === 1 ? "y" : "ies"}
                </FloatingChip>
              )}
            </div>
          </div>
          <div className="hero-ring-card glass">
            <span className="eyebrow">Portfolio progress</span>
            <OrbitRing value={insights.overall} size={132} label="overall" glassy items={[
              { label: "Milestones", value: s ? s.milestonePlan.avgProgress : null, color: "var(--ring-end)" },
              { label: "Work packages", value: s ? s.workPackages.avgCompleteness : null, color: "var(--ring-start)" },
              { label: "Checklists", value: null, color: "var(--grey)" },
            ]} />
          </div>
        </div>
      </section>

      <div className="kpi-row stagger">
        <KpiTile icon={<FolderIcon />} label="Active projects" value={s?.projects ?? list.length}
          sub={`${s?.byStatus?.Execution ?? 0} in execution`} extra={<Sparkline data={insights.created} />} />
        <KpiTile icon={<CalendarIcon />} label="Milestones due · 14 days" value={insights.dueSoon}
          sub={s?.milestonePlan.overdue ? <><span className="dot red" /> {s.milestonePlan.overdue} overdue activities</> : <><span className="dot green" /> Nothing overdue</>} />
        <KpiTile icon={<LayersIcon />} label="Work packages due" value={(s?.workPackages.byStatus?.Draft ?? 0) + (s?.workPackages.byStatus?.["In Review"] ?? 0)}
          sub={`${s?.workPackages.byStatus?.Draft ?? 0} in draft · ${s?.workPackages.byStatus?.["In Review"] ?? 0} in review · ${s?.workPackages.count ?? 0} total`} />
      </div>

      <div className="home-layout">
        <section>
          <div className="section-head">
            <h2>Projects<span className="count">{filtered.length}{filtered.length !== list.length ? ` of ${list.length}` : ""}</span></h2>
            <div className="toolbar">
              <input className="search" placeholder="Search name, customer, FbM ID, location, creator…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 270 }} aria-label="Search projects" />
              <StatusSearch value={status} onChange={setStatus} />
              <Select value={region} onChange={setRegion} options={[{ value: "All", label: "All regions" }, ...FILTER_REGIONS.map((x) => ({ value: x, label: x }))]} style={{ width: 130 }} aria-label="Region" />
              <Select value={creator} onChange={setCreator} options={[{ value: "All", label: "Created by: all" }, ...creators.map((x) => ({ value: x, label: x }))]} style={{ width: 200 }} aria-label="Created by" />
              <div className="segmented pill-seg" role="radiogroup" aria-label="View">
                <button className={view === "cards" ? "on" : ""} onClick={() => changeView("cards")} aria-pressed={view === "cards"} title="Cards"><GridIcon /></button>
                <button className={view === "table" ? "on" : ""} onClick={() => changeView("table")} aria-pressed={view === "table"} title="Table"><ListIcon /></button>
              </div>
            </div>
          </div>
          {projects.isLoading ? <Loading /> : projects.error ? (
            <div className="banner error">Could not load projects: {(projects.error as Error).message}</div>
          ) : filtered.length === 0 ? (
            <Card>
              <EmptyState title={list.length ? "No projects match your filters." : "No projects yet — start your first playbook."}
                action={!list.length && canEdit(me.data) ? <Button onClick={() => setCreating(true)}><PlusIcon /> Create the first project</Button> : undefined}>
                {list.length ? "Try a different search, status or region." : "Create a project to start building its Milestone Plan and Work Packages."}
              </EmptyState>
            </Card>
          ) : view === "cards" ? (
            <div className="proj-grid stagger" key={`${status}-${region}-${creator}`}>
              {filtered.map((p, i) => <ProjectCard key={p.id} p={p} seed={i + 11} onOpen={() => navigate(`/projects/${p.id}`)} />)}
            </div>
          ) : (
            <ProjectTable rows={filtered} onOpen={(id) => navigate(`/projects/${id}`)} />
          )}
        </section>
        <aside className="stack stagger" style={{ gap: "1rem" }}>
          <Card title="Recently updated">
            {list.length === 0 ? <p className="muted serif" style={{ margin: 0 }}>Activity will appear here.</p> : (
              <div className="change-list">
                {[...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6).map((p) => {
                  const isNew = Math.abs(new Date(p.updatedAt).getTime() - new Date(p.createdAt).getTime()) < 60_000;
                  return (
                    <div key={p.id} className="change-row clickable" onClick={() => navigate(`/projects/${p.id}`)} title={fmtDateTime(p.updatedAt)}>
                      <span className="change-tag">{p.fbmId ? `FbM ${p.fbmId}` : p.status}</span>
                      <span className="change-text"><strong>{p.name}</strong><small>{p.updatedBy} · {timeAgo(p.updatedAt)}</small></span>
                      <span className={`change-status ${isNew ? "info" : "green"}`}>{isNew ? "Added" : "Updated"}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <WorkPackageTracker items={s?.workPackages.items ?? []} projects={list} />
        </aside>
      </div>
      {creating && <NewProjectModal onClose={() => setCreating(false)} onCreated={(id) => navigate(`/projects/${id}`)} />}
      {feedback && <FeedbackModal onClose={() => setFeedback(false)} />}
    </>
  );
}

function KpiTile({ icon, label, value, suffix, sub, extra }: { icon: ReactNode; label: string; value: number; suffix?: string; sub?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="kpi-tile">
      <div className="kpi-head"><span>{label}</span><span className="kpi-icon">{icon}</span></div>
      <div className="kpi-value"><AnimatedNumber value={value} suffix={suffix} /></div>
      <div className="kpi-sub">{sub}</div>
      {extra}
    </div>
  );
}

function ProjectCard({ p, seed, onOpen }: { p: ProjectListItem; seed: number; onOpen: () => void }) {
  const s = p.summary;
  const pct = (v?: number) => `${Math.round(v ?? 0)}%`;
  return (
    <article className="proj-card" role="link" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === "Enter" && onOpen()} aria-label={`Open ${p.name}`}>
      <div className="proj-top">
        <div className="row between">
          <span className="eyebrow">{p.fbmId ? `FbM ID ${p.fbmId}` : "FbM ID —"}</span>
          <StatusPill tone={PROJECT_STATUS_TONE[p.status]}>{p.status}</StatusPill>
        </div>
        <h3>{p.name}</h3>
        <div className="proj-meta">{[p.customerName, p.location, p.region].filter(Boolean).join(" · ") || "Project details not filled yet"}</div>
      </div>
      <div className="proj-bottom">
        <PixelMosaic edge="top" seed={seed} rows={2} cell={14} cols={40} density={0.7} />
        <div className="proj-stats">
          <MultiRing overall={s?.overall ?? 0} size={104} segments={[
            { label: "Milestone plan", value: s?.milestonePlan.progress ?? 0, color: "var(--blue-700)" },
            { label: "Work packages", value: s?.workPackages.count ? s.workPackages.progress : null, color: "var(--blue-600)" },
            { label: "Checklists", value: null, color: "var(--ring-start)" },
          ]} />
          <ul className="ring-legend">
            <li><i style={{ background: "var(--blue-700)" }} />Milestone plan <b>{pct(s?.milestonePlan.progress)}</b></li>
            <li><i style={{ background: "var(--blue-600)" }} />Work packages <b>{s?.workPackages.count ? pct(s.workPackages.progress) : "—"}</b></li>
            <li><i style={{ background: "var(--ring-start)" }} />Checklists <b>—</b></li>
          </ul>
        </div>
        <div className="proj-foot">
          <span className="row" style={{ gap: "0.35rem" }}>
            {s?.nextMilestone ? <StatusPill tone="amber">{s.nextMilestone.key} · {fmtDate(s.nextMilestone.date)}</StatusPill> : <span>No upcoming milestone</span>}
            {s?.milestonePlan.overdue > 0 && <StatusPill tone="red">{s.milestonePlan.overdue} overdue</StatusPill>}
          </span>
          <span title={fmtDateTime(p.updatedAt)}>Upd. {timeAgo(p.updatedAt)} · {p.updatedBy.split(" ")[0]}</span>
        </div>
      </div>
    </article>
  );
}

function ProjectTable({ rows, onOpen }: { rows: ProjectListItem[]; onOpen: (id: string) => void }) {
  return (
    <div className="table-wrap" style={{ animation: "fadeUp .4s var(--ease) backwards" }}>
      <table className="data">
        <thead>
          <tr><th>Project</th><th>Customer</th><th>FbM ID</th><th>Location</th><th>Region</th><th>Status</th><th style={{ minWidth: 140 }}>Overall</th><th>Next milestone</th><th>Updated</th></tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="clickable" onClick={() => onOpen(p.id)}>
              <td><strong style={{ color: "var(--navy-900)" }}>{p.name}</strong></td>
              <td>{p.customerName || "—"}</td>
              <td>{p.fbmId || "—"}</td>
              <td>{p.location || "—"}</td>
              <td>{p.region || "—"}</td>
              <td><StatusPill tone={PROJECT_STATUS_TONE[p.status]}>{p.status}</StatusPill></td>
              <td><div className="row" style={{ flexWrap: "nowrap" }}><div style={{ flex: 1 }}><ProgressBar value={p.summary?.overall ?? 0} size="sm" /></div><strong style={{ fontSize: "0.8rem" }}>{Math.round(p.summary?.overall ?? 0)}%</strong></div></td>
              <td>{p.summary?.nextMilestone ? `${p.summary.nextMilestone.key} · ${fmtDate(p.summary.nextMilestone.date)}` : "—"}</td>
              <td title={fmtDateTime(p.updatedAt)}>{timeAgo(p.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
