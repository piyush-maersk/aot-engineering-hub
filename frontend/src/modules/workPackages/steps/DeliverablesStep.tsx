import { Link, useParams } from "react-router-dom";
import { useCurrentUser } from "../../../auth/useCurrentUser";
import { Badge, Card, Checkbox, Field, TextArea, TextInput } from "../../../components/ui";
import { deliverableChanged, deliverableItems, finalizeEdits, fmtDate } from "../../../domain/render";
import type { DeliverableRow } from "../../../domain/types";
import { ItemRow } from "../../../features/deviations/ItemRow";
import { useWorkPackage } from "../useWorkPackage";

/** Page 3: rows start from the fixed template (B10); every row can be edited or deleted with a reason. */
export function DeliverablesStep({ wpId }: { wpId: string }) {
  const { projectId = "" } = useParams();
  const { wp, doc, updateWp, readOnly } = useWorkPackage(wpId);
  const me = useCurrentUser();
  if (!wp || !doc) return null;
  const user = me.data?.name ?? "";
  const em = doc.artefacts.overview.engineeringMilestones;
  const pending = wp.deliverables.filter((d) => d.status !== "template" && !d.reason.trim());

  const patch = (key: string) => (changes: Partial<DeliverableRow>) => updateWp((w) => {
    const d = w.deliverables.find((x) => x.key === key);
    if (d) Object.assign(d, changes);
    w.deliverablesReviewed = false;
  });

  return (
    <Card title="3. Deliverables" actions={<Badge tone="grey">Pencil = edit · Trash = delete · every change needs a reason</Badge>}>
      <p className="muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>
        Deadlines come from the engineering milestone dates in{" "}
        <Link to={`/projects/${projectId}/work-packages/${wpId}/timelines`}>Project timelines</Link> unless a row overrides them.
      </p>
      <div className="item-list">
        {wp.deliverables.map((d) => {
          const deadline = d.deadlineOverride || em[d.milestoneKey] || "";
          return (
            <ItemRow key={d.key} item={d} user={user} readOnly={readOnly}
              idLabel={<><strong>{d.milestone}</strong><small className="muted">{fmtDate(deadline)}{d.deadlineOverride ? " (override)" : ""}</small></>}
              view={
                <div>
                  <div style={{ fontWeight: 600, color: "var(--navy)" }}>{d.phase}</div>
                  {deliverableItems(d.text).map((i) => <div key={i}>• {i}</div>)}
                </div>
              }
              editor={
                <div className="stack" style={{ gap: 8 }}>
                  <Field label="Phase"><TextInput value={d.phase} onChange={(v) => patch(d.key)({ phase: v })} /></Field>
                  <Field label="Task / Deliverables" hint="One deliverable per line">
                    <TextArea rows={Math.max(4, deliverableItems(d.text).length + 1)} value={d.text} onChange={(v) => patch(d.key)({ text: v })} />
                  </Field>
                  <Field label="Deadline override" hint={`Leave empty to use the ${d.milestoneKey} date (${fmtDate(em[d.milestoneKey])})`}>
                    <input type="date" value={d.deadlineOverride} onChange={(e) => patch(d.key)({ deadlineOverride: e.target.value })} style={{ maxWidth: 220 }} />
                  </Field>
                </div>
              }
              changed={(i) => deliverableChanged(i as DeliverableRow)}
              resetFields={{ text: d.templateText, phase: d.templatePhase, deadlineOverride: "" }}
              actions={{ patch: patch(d.key) }} />
          );
        })}
      </div>
      {pending.length > 0 && <div className="banner warn mt">{pending.length} change(s) still need a reason before this section can be marked as done.</div>}
      <div className="mt done-bar">
        <Checkbox checked={wp.deliverablesReviewed} disabled={readOnly || pending.length > 0} label="Done – deliverables reviewed"
          onChange={(on) => updateWp((w) => {
            if (on) finalizeEdits(w.deliverables, (i) => deliverableChanged(i), (i) => ({ text: i.templateText, phase: i.templatePhase, deadlineOverride: "" }));
            w.deliverablesReviewed = on;
          })} />
      </div>
    </Card>
  );
}
