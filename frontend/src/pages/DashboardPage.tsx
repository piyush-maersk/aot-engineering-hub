import { useMemo, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useProjects } from "../api/queries";
import { MultiRing, PROJECT_STATUS_TONE, StatusPill } from "../components/brand";
import { Button, Card, EmptyState, Loading, Select } from "../components/ui";
import {
  ALL, AUTOMATION_COLORS, AUTOMATION_GROUPS, automationOf, automationStats, countries, countryOf, EMPTY_FILTERS, filterProjects,
  groupStats, isDelayed, NOT_SET, portfolioKpis, REGION_COLORS, regionOf, REGIONS, regionStats, statusStats, tierOf, TIERS, tierStats,
  type DashboardFilters,
} from "../domain/portfolio";
import { fmtDate } from "../domain/render";
import { PROJECT_STATUSES, type ProjectListItem } from "../domain/types";
import { BarList, DistributionStrip, TierStack } from "../features/dashboard/PortfolioCharts";

const STATUS_COLOR = "#3E6C99";
const KEYS = Object.keys(EMPTY_FILTERS) as (keyof DashboardFilters)[];

export function DashboardPage() {
  const projects = useProjects();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? EMPTY_FILTERS[k]])) as unknown as DashboardFilters;
  const setFilter = (key: keyof DashboardFilters, value: string) => {
    const next = new URLSearchParams(params);
    if (value === EMPTY_FILTERS[key]) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const toggle = (key: keyof DashboardFilters, value: string) => setFilter(key, filters[key] === value ? ALL : value);

  const list = projects.data ?? [];
  const rows = useMemo(() => filterProjects(list, filters), [list, params]);
  // Region bars ignore the region filter so regions can still be compared while one is selected.
  const forRegions = useMemo(() => filterProjects(list, { ...filters, region: ALL }), [list, params]);
  const kpi = portfolioKpis(rows);
  const region = filters.region !== ALL ? filters.region : "";
  const hasFilters = KEYS.some((k) => filters[k] !== EMPTY_FILTERS[k]);

  if (projects.isLoading) return <Loading />;
  if (projects.error) return <div className="banner error">Could not load projects: {(projects.error as Error).message}</div>;

  const regionRows = regionStats(forRegions);
  const automation = automationStats(rows);
  const types = groupStats(rows.filter((p) => automationOf(p) === "Yes"), (p) => p.summary?.profile?.automationType?.trim() || "Type not specified", [])
    .filter((g) => g.count).sort((a, b) => b.count - a.count);

  return (
    <div className="dashboard">
      <div className="dash-head">
        <div>
          <div className="eyebrow">Portfolio</div>
          <h1>{region ? <><i className="region-dot" style={{ background: REGION_COLORS[region] }} />{region} project dashboard</> : "Global project dashboard"}</h1>
          <p className="muted" style={{ margin: 0 }}>All figures are calculated live from the projects in the hub. Click a region, status or tier to drill down.</p>
        </div>
      </div>

      <div className="dash-filters card">
        <Select value={filters.region} onChange={(v) => setFilter("region", v)} aria-label="Region"
          options={[{ value: ALL, label: "Global (all regions)" }, ...REGIONS.map((r) => ({ value: r, label: r })), { value: NOT_SET, label: "Region not set" }]} />
        <Select value={filters.country} onChange={(v) => setFilter("country", v)} aria-label="Country"
          options={[{ value: ALL, label: "All countries" }, ...countries(list).map((c) => ({ value: c, label: c }))]} />
        <Select value={filters.tier} onChange={(v) => setFilter("tier", v)} aria-label="Tier"
          options={[{ value: ALL, label: "All tiers" }, ...[...TIERS, NOT_SET].map((t) => ({ value: t, label: t === NOT_SET ? "Tier not set" : t }))]} />
        <Select value={filters.automation} onChange={(v) => setFilter("automation", v)} aria-label="Automation"
          options={[{ value: ALL, label: "All automation" }, ...AUTOMATION_GROUPS.map((a) => ({ value: a, label: a === NOT_SET ? "Automation not set" : `Automation: ${a}` }))]} />
        <Select value={filters.status} onChange={(v) => setFilter("status", v)} aria-label="Status"
          options={[{ value: ALL, label: "All statuses" }, ...PROJECT_STATUSES.map((s) => ({ value: s, label: s }))]} />
        <input className="search" placeholder="Project name, customer or FbM ID…" value={filters.search} onChange={(e) => setFilter("search", e.target.value)} aria-label="Search projects" />
        {hasFilters && <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Reset filters</Button>}
      </div>

      <div className="dash-kpis">
        <Kpi label="Total projects" value={kpi.total} />
        <Kpi label={region ? `${region} progress` : "Global progress"} value={`${Math.round(kpi.progress)}%`} accent />
        <Kpi label="Active" value={kpi.active} hint="Not cancelled, not in BAU" />
        <Kpi label="Delayed" value={kpi.delayed} hint="Overdue milestone activities" tone={kpi.delayed ? "red" : undefined} />
        <Kpi label="In BAU (MS6)" value={kpi.bau} />
      </div>

      {list.length === 0 ? <Card><EmptyState title="No projects yet">Create projects on the home page to see them here.</EmptyState></Card> : (
        <>
          <div className="dash-grid">
            <Card title="Progress by region">
              <DistributionStrip onSelect={(k) => toggle("region", k)}
                items={regionRows.map((r) => ({ key: r.key, count: r.count, color: REGION_COLORS[r.key] ?? "#999" }))} />
              <BarList selected={region} onSelect={(k) => toggle("region", k)}
                items={regionRows.map((r) => ({ key: r.key, value: r.progress, color: REGION_COLORS[r.key] ?? "#999", meta: `${r.count} project${r.count === 1 ? "" : "s"}`, muted: r.count === 0 }))} />
            </Card>
            <Card title="Projects by status">
              <BarList selected={filters.status} onSelect={(k) => toggle("status", k)}
                items={statusStats(rows).map((s) => ({ key: s.key, value: s.share, color: STATUS_COLOR, meta: `${s.count}`, muted: s.count === 0 }))} />
              <p className="chart-note">Bar = share of projects in each status.</p>
            </Card>
          </div>
          <div className="dash-grid">
            <Card title={region ? `Projects by tier · ${region}` : "Projects by tier per region"}>
              {region ? (
                <BarList selected={filters.tier} onSelect={(k) => toggle("tier", k)}
                  items={tierStats(rows).map((t) => ({ key: t.key, value: t.share, color: t.key === NOT_SET ? "#C9D2D8" : "#3E6C99", meta: `${t.count} · ${Math.round(t.progress)}% done`, muted: t.count === 0 }))} />
              ) : (
                <TierStack onSelect={(k) => toggle("region", k)}
                  rows={regionRows.filter((r) => r.count > 0).map((r) => ({ key: r.key, tiers: tierStats(rows.filter((p) => regionOf(p) === r.key)) }))} />
              )}
            </Card>
            <Card title="Projects by automation">
              <BarList selected={filters.automation} onSelect={(k) => toggle("automation", k)}
                items={automation.map((a) => ({ key: a.key, value: a.share, color: AUTOMATION_COLORS[a.key] ?? "#999", meta: `${a.count}`, muted: a.count === 0 }))} />
              {types.length > 0 && (
                <div className="automation-types">
                  <span className="sub-eyebrow">Automation types (projects with automation)</span>
                  {types.map((t) => <span key={t.key} className="type-chip">{t.key} <b>{t.count}</b></span>)}
                </div>
              )}
            </Card>
          </div>
          <Card title={`Projects${rows.length !== list.length ? ` (${rows.length} of ${list.length})` : ` (${rows.length})`}`}>
            {rows.length === 0 ? <EmptyState title="No projects match these filters." /> : <ProjectRows rows={rows} onOpen={(id) => navigate(`/projects/${id}`)} />}
          </Card>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, accent, tone }: { label: string; value: ReactNode; hint?: string; accent?: boolean; tone?: "red" }) {
  return (
    <div className={`dash-kpi ${accent ? "accent" : ""} ${tone ?? ""}`} title={hint}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function ProjectRows({ rows, onOpen }: { rows: ProjectListItem[]; onOpen: (id: string) => void }) {
  const sorted = [...rows].sort((a, b) => (b.summary?.overall ?? 0) - (a.summary?.overall ?? 0));
  const pct = (v?: number) => `${Math.round(v ?? 0)}%`;
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr><th>Project</th><th>FbM ID</th><th>Region</th><th>Country</th><th>Tier</th><th>Automation</th><th>Status</th><th>Progress</th><th>Next milestone</th></tr>
        </thead>
        <tbody>
          {sorted.map((p) => {
            const s = p.summary;
            return (
              <tr key={p.id} className="clickable" onClick={() => onOpen(p.id)}>
                <td><strong style={{ color: "var(--navy-900)" }}>{p.name}</strong>{p.customerName && <div className="muted" style={{ fontSize: "0.78rem" }}>{p.customerName}</div>}</td>
                <td>{p.fbmId || "—"}</td>
                <td>{regionOf(p) === NOT_SET ? "—" : <span className="region-tag"><i style={{ background: REGION_COLORS[regionOf(p)] }} />{regionOf(p)}</span>}</td>
                <td>{countryOf(p) === NOT_SET ? "—" : countryOf(p)}</td>
                <td>{tierOf(p) === NOT_SET ? "—" : tierOf(p)}</td>
                <td>{automationOf(p) === NOT_SET ? "—" : automationOf(p)}</td>
                <td><StatusPill tone={PROJECT_STATUS_TONE[p.status]}>{p.status}</StatusPill></td>
                <td>
                  <div className="row" style={{ flexWrap: "nowrap", gap: "0.5rem" }}>
                    <MultiRing overall={s?.overall ?? 0} size={46} segments={[
                      { label: "Milestone", value: s?.milestonePlan.progress ?? 0, color: "#003B5C" },
                      { label: "Work Package", value: s?.workPackages.count ? s.workPackages.progress : null, color: "#008C95" },
                      { label: "Checklist", value: null, color: "#E87722" },
                    ]} />
                    <span className="muted" style={{ fontSize: "0.75rem", lineHeight: 1.3 }}>
                      MS {pct(s?.milestonePlan.progress)}<br />WP {s?.workPackages.count ? pct(s.workPackages.progress) : "—"}<br />CL —
                    </span>
                  </div>
                </td>
                <td>
                  {s?.nextMilestone ? `${s.nextMilestone.key} · ${fmtDate(s.nextMilestone.date)}` : "—"}
                  {isDelayed(p) && <div><StatusPill tone="red">{s.milestonePlan.overdue} overdue</StatusPill></div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
