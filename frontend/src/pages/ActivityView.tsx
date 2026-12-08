import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useAudit, type AuditEntry } from "../api/queries";
import { timeAgo } from "../components/brand";
import { Card, EmptyState, Loading, Select, fmtDateTime, initials } from "../components/ui";

const ACTION_STYLE: Record<string, { label: string; tone: string }> = {
  created: { label: "Added", tone: "info" },
  uploaded: { label: "Added", tone: "info" },
  registered: { label: "Added", tone: "info" },
  deleted: { label: "Deleted", tone: "red" },
  status: { label: "Status changed", tone: "amber" },
  exported: { label: "Exported", tone: "navy" },
  restored: { label: "Restored", tone: "green" },
  reverted: { label: "Reverted", tone: "grey" },
};
const styleOf = (a: AuditEntry) => ACTION_STYLE[a.action] ?? { label: "Updated", tone: "green" };

const ENTITY_LABEL: Record<string, string> = {
  project: "Project", workPackage: "Work package", document: "Document", deviation: "Deviation",
  milestonePlan: "Milestone plan", workpackage: "Work package", deviations: "Deviation tracker",
};
const entityLabel = (e: string) => ENTITY_LABEL[e] ?? e.charAt(0).toUpperCase() + e.slice(1);

export function ActivityView() {
  const { projectId = "" } = useParams();
  const audit = useAudit(projectId);
  const [actor, setActor] = useState("All");
  const [entity, setEntity] = useState("All");
  const rows = audit.data ?? [];
  const actors = useMemo(() => [...new Set(rows.map((a) => a.actor))].sort(), [rows]);
  const entities = useMemo(() => [...new Set(rows.map((a) => a.entity))].sort(), [rows]);
  const visible = rows.filter((a) => (actor === "All" || a.actor === actor) && (entity === "All" || a.entity === entity));
  if (audit.isLoading) return <Loading />;

  return (
    <Card title="Activity" actions={rows.length > 0 && (
      <>
        <Select value={actor} onChange={setActor} options={[{ value: "All", label: "All people" }, ...actors.map((x) => ({ value: x, label: x }))]} style={{ width: 170 }} aria-label="Filter by person" />
        <Select value={entity} onChange={setEntity} options={[{ value: "All", label: "All items" }, ...entities.map((x) => ({ value: x, label: entityLabel(x) }))]} style={{ width: 170 }} aria-label="Filter by item" />
      </>
    )}>
      {!visible.length ? <EmptyState title={rows.length ? "No activity matches these filters." : "No activity yet."} /> : (
        <div className="feed">
          {visible.map((a, i) => {
            const st = styleOf(a);
            return (
              <div className="feed-item" key={i} style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
                <span className="avatar" title={a.actor}>{initials(a.actor || "?")}</span>
                <div className="feed-body">
                  <div>
                    <span className="who">{a.actor}</span> <span className="muted">{a.action === "status" ? "changed the status of" : a.action}</span>{" "}
                    <span className="change-tag">{entityLabel(a.entity)}{a.entityId && a.entityId.length <= 12 ? ` · ${a.entityId}` : ""}</span>
                  </div>
                  {a.details && <div className="details">{a.details}</div>}
                </div>
                <div className="when">
                  <span className={`change-status ${st.tone}`}>{st.label}</span>
                  <span title={fmtDateTime(a.ts)}>{timeAgo(a.ts)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
