import { useNavigate } from "react-router-dom";
import type { PortfolioSummary } from "../../api/queries";
import { Button, ProgressRing } from "../../components/ui";
import { portfolioKpis } from "../../domain/portfolio";
import type { ProjectListItem } from "../../domain/types";

/** Home page card: global completion ring; opens the detailed dashboard. */
export function GlobalProgressCard({ list, summary }: { list: ProjectListItem[]; summary?: PortfolioSummary }) {
  const navigate = useNavigate();
  const kpi = portfolioKpis(list);
  const open = () => navigate("/dashboard");
  const pct = (v?: number | null) => (v === null || v === undefined ? "—" : `${Math.round(v)}%`);
  return (
    <div className="hero-ring-card glass global-card">
      <span className="eyebrow">Global project progress</span>
      <div className="global-top clickable" role="button" tabIndex={0} onClick={() => open()} onKeyDown={(e) => e.key === "Enter" && open()}
        title="Open the detailed dashboard">
        <ProgressRing value={kpi.progress} size={112} label="global" />
        <div className="global-meta">
          <div><strong>{kpi.total}</strong> project{kpi.total === 1 ? "" : "s"}</div>
          <ul className="ring-legend">
            <li><i style={{ background: "#003B5C" }} />Milestones <b>{pct(summary?.milestonePlan.avgProgress)}</b></li>
            <li><i style={{ background: "#008C95" }} />Work packages <b>{pct(summary?.workPackages.avgCompleteness)}</b></li>
            <li><i style={{ background: "#E87722" }} />Checklists <b>—</b></li>
          </ul>
        </div>
      </div>
      <Button size="sm" className="global-open" onClick={() => open()}>View detailed dashboard →</Button>
    </div>
  );
}
